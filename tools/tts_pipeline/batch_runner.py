"""Reusable runner for A/B testing, cast auditioning, and 270-article batch synthesis."""

from __future__ import annotations

import hashlib
import json
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from tempfile import TemporaryDirectory

from .audio_post import normalize_to_mp3
from .config import (
    AB_SAMPLES,
    AB_TEST_DIR,
    AB_VOICES,
    AUDITION_IDS,
    DEFAULT_ALIGN_MODEL,
    DEFAULT_TTS_MODEL,
    MANUSCRIPTS_ROOT,
    resolve_article_casting,
)
from .forced_align import force_align_audio
from .gemini_tts import synthesize_gemini_tts


def _sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def process_one(
    article_id: str,
    manuscript_path: Path,
    out_dir: Path,
    stem: str,
    voice_name: str,
    style_prompt: str,
    tts_model: str = DEFAULT_TTS_MODEL,
    align_model: str = DEFAULT_ALIGN_MODEL,
    metadata: dict | None = None,
    force: bool = False,
) -> dict:
    """Synthesize, normalize (-16 LUFS, 192k MP3), and force-align one article."""
    out_dir.mkdir(parents=True, exist_ok=True)
    mp3_path = out_dir / f"{stem}.mp3"
    srt_path = out_dir / f"{stem}.srt"
    timeline_path = out_dir / f"{stem}.timeline.json"

    text = manuscript_path.read_text(encoding="utf-8").strip()
    text_hash = _sha256(text)

    if (
        not force
        and mp3_path.exists()
        and srt_path.exists()
        and timeline_path.exists()
    ):
        existing = json.loads(timeline_path.read_text(encoding="utf-8"))
        if existing.get("text_sha256") == text_hash and existing.get("voice_name") == voice_name:
            return {"status": "skipped", "article_id": article_id, "stem": stem}

    with TemporaryDirectory(prefix=f".tts-{stem}-", dir=out_dir) as tmp:
        raw_wav = Path(tmp) / f"{stem}.raw.wav"
        tts_info = synthesize_gemini_tts(
            text=text,
            voice_name=voice_name,
            style_prompt=style_prompt,
            output_wav=raw_wav,
            model=tts_model,
        )
        audio_info = normalize_to_mp3(raw_wav, mp3_path)

    meta = {
        "article_id": article_id,
        "voice_name": voice_name,
        "tts_model": tts_info["model"],
        "text_sha256": text_hash,
        **audio_info,
        **(metadata or {}),
    }
    timeline = force_align_audio(
        audio_path=mp3_path,
        manuscript_text=text,
        srt_path=srt_path,
        timeline_path=timeline_path,
        metadata=meta,
        align_model=align_model,
    )
    return {
        "status": "ok",
        "article_id": article_id,
        "stem": stem,
        "duration_ms": timeline["duration_ms"],
        "sentences": timeline["sentence_count"],
    }


def _write_ab_bundle(manifest_articles: list[dict], timelines_bundle: dict) -> dict:
    manifest = {"articles": manifest_articles}
    (AB_TEST_DIR / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    (AB_TEST_DIR / "data.js").write_text(
        "window.__AB_MANIFEST__ = "
        + json.dumps(manifest, ensure_ascii=False)
        + ";\nwindow.__AB_TIMELINES__ = "
        + json.dumps(timelines_bundle, ensure_ascii=False)
        + ";\n",
        encoding="utf-8",
    )
    return manifest


def run_ab_test(
    tts_model: str = DEFAULT_TTS_MODEL,
    align_model: str = DEFAULT_ALIGN_MODEL,
    force: bool = False,
) -> dict:
    """Run the 3-article x 2-voice A/B listening test and write manifest + data.js."""
    AB_TEST_DIR.mkdir(parents=True, exist_ok=True)
    audio_dir = AB_TEST_DIR / "samples"
    manifest_articles = []
    timelines_bundle = {}

    for sample in AB_SAMPLES:
        manuscript = MANUSCRIPTS_ROOT / sample.rel_path
        if not manuscript.exists():
            raise FileNotFoundError(f"Missing sample manuscript: {manuscript}")

        variants = []
        for voice in AB_VOICES:
            stem = f"{sample.article_id}_{voice.key}_{voice.voice_name}"
            combined_style = f"{voice.persona_prompt} {sample.style_prompt}"
            res = process_one(
                article_id=sample.article_id,
                manuscript_path=manuscript,
                out_dir=audio_dir,
                stem=stem,
                voice_name=voice.voice_name,
                style_prompt=combined_style,
                tts_model=tts_model,
                align_model=align_model,
                metadata={
                    "voice_key": voice.key,
                    "voice_label": voice.label_zh,
                    "tier_label": sample.tier_label,
                    "title_zh": sample.title_zh,
                },
                force=force,
            )
            print(f"[{res['status']}] {stem}", flush=True)
            tl_path = audio_dir / f"{stem}.timeline.json"
            timelines_bundle[stem] = json.loads(tl_path.read_text(encoding="utf-8"))
            variants.append(
                {
                    "voice_key": voice.key,
                    "voice_name": voice.voice_name,
                    "label": voice.label_zh,
                    "mp3": f"samples/{stem}.mp3",
                    "srt": f"samples/{stem}.srt",
                    "timeline": f"samples/{stem}.timeline.json",
                    "stem": stem,
                }
            )

        manifest_articles.append(
            {
                "article_id": sample.article_id,
                "title_zh": sample.title_zh,
                "tier_label": sample.tier_label,
                "style_prompt": sample.style_prompt,
                "variants": variants,
            }
        )

    return _write_ab_bundle(manifest_articles, timelines_bundle)


def run_audition(
    article_ids: tuple[str, ...] = AUDITION_IDS,
    tts_model: str = DEFAULT_TTS_MODEL,
    align_model: str = DEFAULT_ALIGN_MODEL,
    force: bool = False,
) -> dict:
    """Synthesize representative new-cast samples and merge into tts_ab_test/index.html."""
    AB_TEST_DIR.mkdir(parents=True, exist_ok=True)
    audio_dir = AB_TEST_DIR / "samples"
    manifest_path = AB_TEST_DIR / "manifest.json"
    existing_manifest = (
        json.loads(manifest_path.read_text(encoding="utf-8"))
        if manifest_path.exists()
        else {"articles": []}
    )

    by_id = {a["article_id"]: a for a in existing_manifest["articles"]}
    timelines_bundle: dict = {}
    for a in existing_manifest["articles"]:
        for v in a["variants"]:
            tl = AB_TEST_DIR / v["timeline"]
            if tl.exists():
                timelines_bundle[v["stem"]] = json.loads(tl.read_text(encoding="utf-8"))

    all_manuscripts = {
        p.parent.name[:6].upper(): p
        for p in sorted(MANUSCRIPTS_ROOT.glob("C0[1-9]-*/C0[1-9]-*/en-narration.txt"))
    }

    for raw_id in article_ids:
        aid = raw_id.upper()
        manuscript = all_manuscripts.get(aid)
        if not manuscript:
            raise FileNotFoundError(f"Missing manuscript for {aid}")

        casting = resolve_article_casting(aid, manuscript.parent)
        title_zh = manuscript.parent.name[7:]
        stem = f"{aid}_cast_{casting['voice_name']}"
        res = process_one(
            article_id=aid,
            manuscript_path=manuscript,
            out_dir=audio_dir,
            stem=stem,
            voice_name=casting["voice_name"],
            style_prompt=casting["style_prompt"],
            tts_model=tts_model,
            align_model=align_model,
            metadata={
                "voice_key": "CAST",
                "voice_label": f"15人阵容 · {casting['voice_name']}",
                "tier_label": f"{casting['category']} · D{casting['difficulty']} 新音色试听",
                "title_zh": title_zh,
            },
            force=force,
        )
        print(f"[{res['status']}] {stem}", flush=True)
        tl_path = audio_dir / f"{stem}.timeline.json"
        timelines_bundle[stem] = json.loads(tl_path.read_text(encoding="utf-8"))

        by_id[aid] = {
            "article_id": aid,
            "title_zh": title_zh,
            "tier_label": f"{casting['category']} · D{casting['difficulty']} 新音色试听",
            "style_prompt": casting["style_prompt"],
            "variants": [
                {
                    "voice_key": "CAST",
                    "voice_name": casting["voice_name"],
                    "label": f"新阵容试听 · {casting['voice_name']}",
                    "mp3": f"samples/{stem}.mp3",
                    "srt": f"samples/{stem}.srt",
                    "timeline": f"samples/{stem}.timeline.json",
                    "stem": stem,
                }
            ],
        }

    return _write_ab_bundle(list(by_id.values()), timelines_bundle)


def run_batch(
    out_dir: Path,
    voice_name: str = "auto",
    tts_model: str = DEFAULT_TTS_MODEL,
    align_model: str = DEFAULT_ALIGN_MODEL,
    workers: int = 2,
    article_ids: list[str] | None = None,
    categories: list[str] | None = None,
    force: bool = False,
) -> dict:
    """Batch-synthesize all 270 manuscripts using 15-voice category casting + resume."""
    manuscripts = sorted(MANUSCRIPTS_ROOT.glob("C0[1-9]-*/C0[1-9]-*/en-narration.txt"))
    filter_set = {a.upper() for a in article_ids} if article_ids else None
    cat_set = {c.upper() for c in categories} if categories else None

    jobs = []
    for path in manuscripts:
        aid = path.parent.name[:6].upper()
        if filter_set and aid not in filter_set:
            continue
        if cat_set and aid[:3] not in cat_set:
            continue
        casting = resolve_article_casting(aid, path.parent, override_voice=voice_name)
        jobs.append((aid, path, casting))

    results = {"ok": 0, "skipped": 0, "failed": []}
    if workers <= 1:
        consecutive_failures = 0
        for aid, path, casting in jobs:
            vname = casting["voice_name"]
            try:
                res = process_one(
                    aid,
                    path,
                    out_dir,
                    aid.lower(),
                    vname,
                    casting["style_prompt"],
                    tts_model,
                    align_model,
                    {"category": casting["category"], "difficulty": casting["difficulty"]},
                    force,
                )
                results[res["status"]] += 1
                if res["status"] == "ok":
                    consecutive_failures = 0
                print(f"[{res['status']}] {aid} ({vname})", flush=True)
            except Exception as exc:  # noqa: BLE001
                results["failed"].append({"article_id": aid, "voice": vname, "error": str(exc)})
                print(f"[failed] {aid} ({vname}): {exc}", flush=True)
                consecutive_failures += 1
                if consecutive_failures >= 3:
                    print("[stopped] 3 consecutive failures (likely daily RPD quota reached).", flush=True)
                    break
    else:
        with ThreadPoolExecutor(max_workers=workers) as pool:
            futures = {
                pool.submit(
                    process_one,
                    aid,
                    path,
                    out_dir,
                    aid.lower(),
                    casting["voice_name"],
                    casting["style_prompt"],
                    tts_model,
                    align_model,
                    {"category": casting["category"], "difficulty": casting["difficulty"]},
                    force,
                ): (aid, casting["voice_name"])
                for aid, path, casting in jobs
            }
            for fut in as_completed(futures):
                aid, vname = futures[fut]
                try:
                    res = fut.result()
                    results[res["status"]] += 1
                    print(f"[{res['status']}] {aid} ({vname})", flush=True)
                except Exception as exc:  # noqa: BLE001
                    results["failed"].append({"article_id": aid, "voice": vname, "error": str(exc)})
                    print(f"[failed] {aid} ({vname}): {exc}", flush=True)

    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "batch_report.json").write_text(
        json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    return results
