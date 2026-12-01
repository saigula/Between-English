"""Forced alignment of exact en-narration.txt text onto synthesized audio via stable-ts."""

from __future__ import annotations

import json
import re
import threading
from pathlib import Path

from .config import DEFAULT_ALIGN_MODEL

_ABBREVIATIONS = (
    "Mr.", "Mrs.", "Ms.", "Dr.", "Prof.", "Sr.", "Jr.", "St.", "U.S.", "U.K.",
    "e.g.", "i.e.", "etc.", "vs.", "a.m.", "p.m.",
)


def parse_manuscript(text: str) -> list[dict]:
    """Split en-narration.txt into paragraphs and natural sentences."""
    paragraphs = [line.strip() for line in text.splitlines() if line.strip()]
    sentences: list[dict] = []
    for p_idx, para in enumerate(paragraphs):
        if p_idx == 0:
            sentences.append({"index": len(sentences), "paragraph": 0, "text": para})
            continue
        protected = para
        for abbr in _ABBREVIATIONS:
            protected = protected.replace(abbr, abbr.replace(".", "\x00"))
        # Protect decimal numbers like 2.29
        protected = re.sub(r"(\d)\.(\d)", "\\1\x00\\2", protected)
        # Split on sentence-ending punctuation (+ optional closing quote/paren) + space
        raw_parts = re.split(
            r'(?:(?<=[.!?]["”’\')\]])|(?<=[.!?]))\s+(?=[A-Z0-9"“‘\'(\[])',
            protected,
        )
        for part in raw_parts:
            restored = part.replace("\x00", ".").strip()
            if restored:
                sentences.append(
                    {
                        "index": len(sentences),
                        "paragraph": p_idx,
                        "text": restored,
                    }
                )
    return sentences


def _norm_token(token: str) -> str:
    return re.sub(r"[^a-z0-9]", "", token.lower())


def _format_srt_ts(ms: int) -> str:
    ms = max(0, int(ms))
    hours, rem = divmod(ms, 3_600_000)
    minutes, rem = divmod(rem, 60_000)
    seconds, millis = divmod(rem, 1000)
    return f"{hours:02d}:{minutes:02d}:{seconds:02d},{millis:03d}"


def write_srt(sentences: list[dict], srt_path: Path) -> None:
    """Write sentence-level SRT using exact original sentences."""
    blocks = []
    for idx, sent in enumerate(sentences, start=1):
        start_ts = _format_srt_ts(sent["start_ms"])
        end_ts = _format_srt_ts(sent["end_ms"])
        blocks.append(f"{idx}\n{start_ts} --> {end_ts}\n{sent['text']}")
    srt_path.write_text("\n\n".join(blocks) + "\n", encoding="utf-8")


_MODEL_CACHE: dict[str, object] = {}
_ALIGN_LOCK = threading.Lock()


def _get_aligner(model_name: str):
    if model_name not in _MODEL_CACHE:
        try:
            import stable_whisper
        except ImportError as exc:
            raise RuntimeError(
                "Missing stable-ts. Install with: uv pip install stable-ts"
            ) from exc
        _MODEL_CACHE[model_name] = stable_whisper.load_model(model_name)
    return _MODEL_CACHE[model_name]


def force_align_audio(
    audio_path: Path,
    manuscript_text: str,
    srt_path: Path,
    timeline_path: Path,
    metadata: dict,
    align_model: str = DEFAULT_ALIGN_MODEL,
) -> dict:
    """Force-align exact manuscript text onto audio_path and write .srt + .timeline.json."""
    sentences = parse_manuscript(manuscript_text)
    if not sentences:
        raise ValueError("Manuscript contains no sentences to align.")

    full_text = "\n".join(s["text"] for s in sentences)
    with _ALIGN_LOCK:
        model = _get_aligner(align_model)
        result = model.align(str(audio_path), full_text, language="en")

    aligned_words = [
        {
            "raw": w.word.strip(),
            "norm": _norm_token(w.word),
            "start_ms": int(round(w.start * 1000)),
            "end_ms": int(round(w.end * 1000)),
        }
        for w in result.all_words()
        if w.word.strip()
    ]

    # Map aligned word timestamps back onto exact original sentences and words.
    cursor = 0
    total_aligned = len(aligned_words)
    aligned_sentences: list[dict] = []

    for sent in sentences:
        orig_words = sent["text"].split()
        sent_words: list[dict] = []

        for orig in orig_words:
            orig_norm = _norm_token(orig)
            if not orig_norm:
                continue

            matched = None
            # Look ahead slightly in case of punctuation/hyphen splits
            for lookahead in range(min(4, total_aligned - cursor)):
                cand = aligned_words[cursor + lookahead]
                if cand["norm"] == orig_norm or (
                    orig_norm and cand["norm"] and (
                        cand["norm"].startswith(orig_norm) or orig_norm.startswith(cand["norm"])
                    )
                ):
                    matched = cand
                    cursor = cursor + lookahead + 1
                    break

            if matched is None and cursor < total_aligned:
                matched = aligned_words[cursor]
                cursor += 1

            if matched is not None:
                sent_words.append(
                    {
                        "word": orig,
                        "start_ms": matched["start_ms"],
                        "end_ms": max(matched["start_ms"] + 20, matched["end_ms"]),
                    }
                )

        if sent_words:
            start_ms = sent_words[0]["start_ms"]
            end_ms = max(start_ms + 50, sent_words[-1]["end_ms"])
        elif aligned_sentences:
            start_ms = aligned_sentences[-1]["end_ms"]
            end_ms = start_ms + 200
        else:
            start_ms, end_ms = 0, 200

        aligned_sentences.append(
            {
                "index": sent["index"],
                "paragraph": sent["paragraph"],
                "text": sent["text"],
                "start_ms": start_ms,
                "end_ms": end_ms,
                "words": sent_words,
            }
        )

    srt_path.parent.mkdir(parents=True, exist_ok=True)
    write_srt(aligned_sentences, srt_path)

    timeline = {
        **metadata,
        "align_model": align_model,
        "sentence_count": len(aligned_sentences),
        "sentences": aligned_sentences,
    }
    timeline_path.write_text(
        json.dumps(timeline, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return timeline
