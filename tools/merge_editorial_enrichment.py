"""Validate and merge editorial enrichments (contexts & dialogues) into data/learning-editorial.json.

Usage:
  python3 tools/merge_editorial_enrichment.py path/to/batch.json [--dry-run]

Expected batch JSON schema:
{
  "c01-01": {
    "contexts": [
      {
        "id": "c01-01-ctx-1",
        "paragraph": 0,
        "word": "retired",
        "quote": "retired in honour of Yao Ming",
        "partOfSpeech": "v.",
        "meaning": "（球衣号码）退役以示致敬",
        "inlineMeaning": "球衣退役"
      }
    ],
    "dialogue": {
      "title": "聊篮球 · 为什么球馆上方会挂退役球衣？",
      "turns": [
        { "speaker": "Friend", "avatar": "A", "en": "...", "zh": "..." },
        { "speaker": "You", "avatar": "我", "isUser": true, "intent": "...", "en": "...", "zh": "..." }
      ]
    }
  }
}
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORD_RE = re.compile(r"[A-Za-z]+(?:[’'][A-Za-z]+)?")


def validate_context(cid: str, ctx: dict, paragraphs: list[str], seen_ids: set[str]) -> list[str]:
    errs: list[str] = []
    ctx_id = ctx.get("id", "")
    if not isinstance(ctx_id, str) or not re.fullmatch(r"[a-z0-9-]+", ctx_id) or ctx_id in seen_ids:
        errs.append(f"{cid}: invalid or duplicate context id {ctx_id!r}")
    seen_ids.add(ctx_id)

    p = ctx.get("paragraph")
    if not isinstance(p, int) or isinstance(p, bool) or not (0 <= p < len(paragraphs)):
        errs.append(f"{cid}/{ctx_id}: invalid paragraph index {p!r}")
        return errs

    for k in ("word", "quote", "partOfSpeech", "meaning", "inlineMeaning"):
        if not isinstance(ctx.get(k), str) or not ctx[k].strip():
            errs.append(f"{cid}/{ctx_id}: missing field {k}")
    if errs:
        return errs

    if len(ctx["inlineMeaning"]) > 12:
        errs.append(f"{cid}/{ctx_id}: inlineMeaning exceeds 12 chars ({ctx['inlineMeaning']!r})")
    if not re.fullmatch(r"[a-z]+(?:'[a-z]+)?", ctx["word"]):
        errs.append(f"{cid}/{ctx_id}: word must be lowercase a-z ({ctx['word']!r})")
    if ctx["quote"] not in paragraphs[p]:
        errs.append(f"{cid}/{ctx_id}: quote not found verbatim in paragraph {p}: {ctx['quote']!r}")
    else:
        words_in_quote = [w.lower().replace("’", "'") for w in WORD_RE.findall(ctx["quote"])]
        if ctx["word"] not in words_in_quote:
            errs.append(f"{cid}/{ctx_id}: word {ctx['word']!r} not in quote {ctx['quote']!r}")
    return errs


def validate_dialogue(cid: str, dlg: dict) -> list[str]:
    errs: list[str] = []
    if not isinstance(dlg, dict):
        return [f"{cid}: dialogue must be an object"]
    if not isinstance(dlg.get("title"), str) or not dlg["title"].strip():
        errs.append(f"{cid}: dialogue missing title")
    turns = dlg.get("turns")
    if not isinstance(turns, list) or len(turns) < 4:
        errs.append(f"{cid}: dialogue must have at least 4 turns")
        return errs
    for i, t in enumerate(turns):
        if not isinstance(t, dict):
            errs.append(f"{cid}: turn[{i}] must be object")
            continue
        for k in ("speaker", "avatar", "en", "zh"):
            if not isinstance(t.get(k), str) or not t[k].strip():
                errs.append(f"{cid}: turn[{i}] missing {k}")
        if t.get("isUser") and (not isinstance(t.get("intent"), str) or not t["intent"].strip()):
            errs.append(f"{cid}: user turn[{i}] missing intent")
    return errs


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("batch_file", type=Path)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    chapters = {c["id"]: c for c in json.loads((ROOT / "data/chapters.json").read_text(encoding="utf-8"))}
    ed_path = ROOT / "data/learning-editorial.json"
    editorial = json.loads(ed_path.read_text(encoding="utf-8"))
    batch = json.loads(args.batch_file.read_text(encoding="utf-8"))

    all_errors: list[str] = []
    updated_contexts = 0
    updated_dialogues = 0

    for cid, payload in batch.items():
        if cid not in chapters or cid not in editorial:
            all_errors.append(f"Unknown chapter id: {cid}")
            continue
        paragraphs = chapters[cid]["paragraphs"]
        if "contexts" in payload:
            seen: set[str] = set()
            for ctx in payload["contexts"]:
                all_errors.extend(validate_context(cid, ctx, paragraphs, seen))
        if "dialogue" in payload:
            all_errors.extend(validate_dialogue(cid, payload["dialogue"]))

    if all_errors:
        print(f"Validation FAILED with {len(all_errors)} errors:", file=sys.stderr)
        for e in all_errors[:40]:
            print(f"  - {e}", file=sys.stderr)
        return 1

    for cid, payload in batch.items():
        if "contexts" in payload:
            editorial[cid]["contexts"] = payload["contexts"]
            updated_contexts += 1
        if "dialogue" in payload:
            editorial[cid]["dialogue"] = payload["dialogue"]
            updated_dialogues += 1

    if args.dry_run:
        print(f"[DRY-RUN] Validated cleanly: {updated_contexts} contexts, {updated_dialogues} dialogues.")
        return 0

    ed_path.write_text(json.dumps(editorial, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Merged cleanly into data/learning-editorial.json: {updated_contexts} contexts, {updated_dialogues} dialogues.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
