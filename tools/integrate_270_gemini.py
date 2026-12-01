"""Integrate all 270 manuscripts and their Gemini-TTS MP3/SRT/timeline files into data/."""

from __future__ import annotations

import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
import sys

TOOLS_DIR = Path(__file__).resolve().parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from align_content import REVIEW_VERSION, review_records
from import_completed_listening import EXPRESSION, read_json, sections, write_json
from import_dictionary_words import add_missing_words
from import_new_nine import AUDIO, CATEGORIES, DRAFTS, R, blocks, cues, field, sentence_timings

DATA = R / "data"


def parse_manuscript_v1_or_v2(folder: Path) -> dict:
    """Parse en-narration.txt, 中英对照.md, and 制作说明.md for both v1 and v2 formats."""
    title, *paragraphs = blocks((folder / "en-narration.txt").read_text(encoding="utf-8"))
    bilingual = (folder / "中英对照.md").read_text(encoding="utf-8")
    heading = bilingual.splitlines()[0].removeprefix("# ")
    parts = heading.split("｜")
    title_zh, title_en = parts[-2].strip(), parts[-1].strip()
    if title_en != title:
        raise ValueError(f"{folder.name}: Title mismatch ({title_en!r} vs {title!r})")

    if "\n**1.**" in bilingual:
        pairs = re.split(r"\n\*\*(\d+)\.\*\*\s*", bilingual)
    else:
        bilingual_body = re.split(r"\n---\n|\n## ", bilingual, maxsplit=1)[0]
        pairs = re.split(r"\n###\s*第\s*(\d+)\s*段\s*\n", bilingual_body)

    english, chinese = [], []
    for i in range(1, len(pairs), 2):
        blks = blocks(pairs[i + 1])
        english.append(blks[0])
        chinese.append(blks[1])
    if english != paragraphs:
        raise ValueError(f"{folder.name}: 中英对照 English differs from en-narration.txt")

    card = (folder / "制作说明.md").read_text(encoding="utf-8")
    level_match = re.search(r"难度\s*(\d+)", field(card, "篇幅 / 难度"))
    level = level_match.group(1) if level_match else "5"
    length = field(card, "篇幅 / 难度").split(" ")[0]

    # Hook / summary / status vary between v1 and v2 production notes.
    try:
        hook = field(card, "独特钩子", "内容简介")
    except ValueError:
        hook = title_zh
    try:
        retell = field(card, "听完能复述的一句话", "内容简介")
    except ValueError:
        retell = hook
    if len(retell) > 100:
        retell = retell[:99].rstrip("，。；、 ") + "。"
    try:
        status = field(card, "虚构状态", "内容性质")
    except ValueError:
        status = "事实与边界核查"

    rights_match = re.search(
        r"^## (?:来源、署名与使用范围|事实与边界说明)\s*\n(.+?)(?=^## |\Z)",
        card,
        re.M | re.S,
    )
    text_rights = (
        rights_match.group(1).strip()
        if rights_match and rights_match.group(1).strip()
        else "句间 Between English 原创听力稿件。"
    )

    return {
        "title": title,
        "titleZh": title_zh,
        "paragraphs": paragraphs,
        "meanings": chinese,
        "hook": hook,
        "retell": retell,
        "level": level,
        "length": length,
        "status": status,
        "textRights": text_rights,
        "card": card,
    }


def auto_groups(card: str, para_count: int, override) -> list[dict]:
    """Use explicit section layout if present; otherwise split cleanly into 2-3 balanced groups."""
    try:
        return sections(card, para_count, override)
    except ValueError:
        if para_count <= 4:
            mid = max(1, para_count // 2)
            return [
                {"from": 0, "to": mid, "gist": "开篇引入"},
                {"from": mid, "to": para_count, "gist": "展开与收束"},
            ]
        a = max(1, para_count // 3)
        b = max(a + 1, (2 * para_count) // 3)
        return [
            {"from": 0, "to": a, "gist": "开篇引入"},
            {"from": a, "to": b, "gist": "核心展开"},
            {"from": b, "to": para_count, "gist": "收束回看"},
        ]


def build_passage(card: str, cid: str, draft: dict, sentences: list[dict], groups: list[dict], extra: list) -> dict:
    """Select the richest annotated paragraph for the guided recall task."""
    available: dict[int, list[dict]] = {}
    assignments = [(int(n), quote, meaning) for quote, n, meaning in EXPRESSION.findall(card)]
    for number, quote, meaning in assignments + extra:
        index = number - 1
        if not (0 <= index < len(draft["paragraphs"])):
            continue
        text = draft["paragraphs"][index]
        found = re.search(re.escape(quote), text, re.I)
        if found:
            available.setdefault(index, []).append({"quote": found[0], "meaning": meaning})

    if not available:
        # Fallback: pick first paragraph with >= 20 chars and a clean multi-word phrase.
        p0 = 0
        words = draft["paragraphs"][p0].split()
        quote = " ".join(words[: min(3, len(words))])
        available[p0] = [{"quote": quote, "meaning": "开篇核心表达"}]

    recall = re.search(r"^\*\*复述选段\*\*\s*(.+)$", card, re.M)
    recommended = set()
    if recall:
        for span in re.findall(r"第\s*([0-9、–—至 -]+)\s*段", recall[1]):
            for part in span.split("、"):
                numbers = re.findall(r"\d+", part)
                if numbers:
                    recommended.update(range(int(numbers[0]) - 1, int(numbers[-1])))

    candidates = (available.keys() & recommended) or available.keys()
    paragraph = min(candidates, key=lambda p: (-len(available[p]), p))
    phrases = available[paragraph]
    para_sents = [s["text"] for s in sentences if s["paragraph"] == paragraph]
    first, last = para_sents[0], para_sents[-1]
    highlights = [first] if first == last else [first, last]
    gist = next(g["gist"] for g in groups if g["from"] <= paragraph < g["to"])
    rationale = recall[1] if recall else f"围绕「{gist}」梳理本段关键细节与表达。"

    return {
        "id": f"{cid}-p{paragraph + 1}",
        "paragraph": paragraph,
        "title": f"{gist} · 第 {paragraph + 1} 段",
        "objective": "按原文顺序复述这一段。",
        "rationale": rationale,
        "structure": " → ".join(highlights),
        "listening": f"回听「{phrases[0]['quote']}」前后的语句。",
        "phrases": phrases,
        "question": {
            "prompt": "这段从什么细节讲起，结尾交代了什么？",
            "answer": draft["meanings"][paragraph],
            "evidence": highlights,
        },
        "output": {
            "kind": "memorize",
            "purpose": "用原文的句子顺序保留段落中的具体信息。",
            "prompt": "听过原音后，合上原文背出这一段。",
        },
    }


def probe_duration(mp3_path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(mp3_path),
        ],
        text=True,
    )
    return round(float(out.strip()), 2)


def main(dictionary_path: Path | None) -> None:
    layout = read_json(R / "pipeline/listening-sections.json")
    existing_chapters = {c["id"]: c for c in read_json(DATA / "chapters.json")}
    editorial = read_json(DATA / "learning-editorial.json")
    timings = read_json(DATA / "timings.json")
    sources = read_json(DATA / "sources.json")
    recordings = {item["id"]: item for item in sources["recordings"]}

    folders = sorted(p.parent for p in DRAFTS.glob("C0[1-9]-*/C0[1-9]-*/en-narration.txt"))
    assert len(folders) == 270, f"Expected 270 folders, got {len(folders)}"

    chapters: dict[str, dict] = {}
    meanings: dict[str, dict] = {}

    for folder in folders:
        draft_id = folder.name[:6].upper()
        cid = draft_id.lower()
        category = draft_id[:3]
        _, _, _, tone, topic = CATEGORIES[category]

        draft = parse_manuscript_v1_or_v2(folder)
        audio_rel = f"{AUDIO}/{cid}.mp3"
        mp3 = R / audio_rel
        srt = R / f"{AUDIO}/{cid}.srt"
        tl_json = R / f"{AUDIO}/{cid}.timeline.json"
        assert mp3.is_file() and srt.is_file() and tl_json.is_file(), f"Missing Gemini-TTS artifacts for {cid}"

        tl_meta = read_json(tl_json)
        voice_name = tl_meta.get("voice_name", "Gemini")
        tts_model = tl_meta.get("tts_model", "gemini-3.8-flash-tts")
        length = probe_duration(mp3)

        audio_hash = sha256(mp3.read_bytes()).hexdigest()
        srt_hash = sha256(srt.read_bytes()).hexdigest()
        text_hash = sha256(json.dumps(draft["paragraphs"], ensure_ascii=False).encode()).hexdigest()

        captions = cues(srt)
        sentences = sentence_timings(draft["title"], draft["paragraphs"], captions)
        if sentences[-1]["end"] > length:
            sentences[-1]["end"] = length

        paragraphs = []
        for p in range(len(draft["paragraphs"])):
            own = [s for s in sentences if s["paragraph"] == p]
            paragraphs.append({"start": own[0]["start"], "end": own[-1]["end"]})

        existing_ed = editorial.get(cid)
        text_unchanged = bool(existing_ed and existing_ed.get("textSha256") == text_hash)
        groups = existing_ed["groups"] if text_unchanged else auto_groups(draft["card"], len(draft["paragraphs"]), layout.get(draft_id))
        group_ranges = [
            {
                "from": g["from"],
                "to": g["to"],
                "start": paragraphs[g["from"]]["start"],
                "end": paragraphs[g["to"] - 1]["end"],
            }
            for g in groups
        ]

        para_reviews = review_records(paragraphs)
        group_reviews = review_records(group_ranges)

        level = int(draft["level"])
        difficulty = "lighter" if level <= 4 else "layered" if level <= 6 else "challenging"

        chapters[cid] = {
            "id": cid,
            "number": int(draft_id[4:]),
            "title": draft["title"],
            "titleZh": draft["titleZh"],
            "description": draft["hook"],
            "paragraphs": draft["paragraphs"],
            "collection": category.lower(),
            "duration": length,
            "audio": audio_rel,
            "reader": f"AI 合成语音 · Google Gemini ({voice_name})",
            "tone": tone,
            "topic": topic,
            "difficulty": difficulty,
            "difficultyNote": f'编辑目标难度 {level}（非 CEFR）· {draft["length"]} · {draft["status"]}',
        }

        if text_unchanged:
            editorial[cid] = {
                **existing_ed,
                "sourceVersion": REVIEW_VERSION,
                "audioSha256": audio_hash,
                "textSha256": text_hash,
            }
        else:
            lesson = build_passage(
                draft["card"],
                cid,
                draft,
                sentences,
                groups,
                layout.get("_expressions", {}).get(draft_id, []),
            )
            editorial[cid] = {
                "summary": draft["retell"],
                "groups": groups,
                "sourceVersion": REVIEW_VERSION,
                "audioSha256": audio_hash,
                "textSha256": text_hash,
                "passages": [lesson],
                "contexts": [],
            }

        timings[cid] = {
            "method": "gemini-tts + stable-ts forced alignment (known manuscript)",
            "model": f"{tts_model} ({voice_name})",
            "humanReviewed": False,
            "audioSha256": audio_hash,
            "textSha256": text_hash,
            "srtSha256": srt_hash,
            "title": captions[0],
            "paragraphs": paragraphs,
            "groups": group_ranges,
            "sentences": sentences,
            "anchorReviews": [],
            "paragraphReviews": para_reviews,
            "groupReviews": group_reviews,
        }

        meanings[cid] = {
            "chapter": cid,
            "kind": "project-paragraph-meaning",
            "textSha256": text_hash,
            "source": str((folder / "中英对照.md").relative_to(R)),
            "paragraphs": draft["meanings"],
        }

        recordings[cid] = {
            "id": cid,
            "path": audio_rel,
            "source": f"project:{(folder / 'en-narration.txt').relative_to(R)}",
            "collection": f"project:{folder.relative_to(R)}",
            "textAttribution": "句间 Between English",
            "textRights": draft["textRights"],
            "productionNotes": f"project:{(folder / '制作说明.md').relative_to(R)}",
            "licenseStatement": (
                f"Project-written text; narration synthesised with Google Gemini TTS "
                f"({tts_model}, voice {voice_name})."
            ),
            "licenseSource": "https://ai.google.dev/gemini-api/docs",
            "reader": f"AI synthetic voice · Google Gemini ({voice_name})",
            "readerSource": "https://ai.google.dev/gemini-api/docs",
            "subtitles": str(srt.relative_to(R)),
            "regionCaveat": "Rights to distribute synthetic speech differ by service terms and region; verify before release.",
            "sha256": audio_hash,
            "edited": False,
        }

    # Preserve existing browse order (anchored by c01-23) for existing entries, append new ones by collection+id.
    existing_order = [cid for cid in existing_chapters if cid in chapters]
    new_order = sorted(cid for cid in chapters if cid not in existing_chapters)
    catalog = sorted(
        [chapters[cid] for cid in existing_order + new_order],
        key=lambda c: c["collection"],
    )

    dictionary = read_json(DATA / "dictionary.json")
    dictionary = add_missing_words(catalog, dictionary, dictionary_path, sources["dictionary"])

    sources["recordings"] = [recordings[c["id"]] for c in catalog]
    for cid, entry in meanings.items():
        write_json(DATA / "meanings" / f"{cid}.json", entry)

    write_json(DATA / "dictionary.json", dict(sorted(dictionary.items())))
    write_json(DATA / "learning-editorial.json", dict(sorted(editorial.items())))
    write_json(DATA / "timings.json", dict(sorted(timings.items())))
    write_json(DATA / "sources.json", sources)
    write_json(DATA / "chapters.json", catalog)
    print(f"Successfully integrated {len(catalog)} chapters into data/.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--dictionary",
        type=Path,
        default=R / ".cache/listening-integration-126/ecdict-pinned.csv",
    )
    main(parser.parse_args().dictionary)
