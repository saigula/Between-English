# Project rules for subsequent development

This is an offline, deterministic English-learning prototype, not an AI chatbot.

## Non-negotiable boundaries

- Do not add runtime LLM calls, online TTS, speech recognition, microphone access, analytics, external fonts, CDN assets, account registration, or uploads without a new explicit user decision.
- Keep authored content, assessment rules, visuals, and UI state separate.
- Never convert fixed-choice or phrase-bank performance into a CEFR claim, pronunciation score, free-speaking score, or proof of learning effectiveness.
- Keep first attempts, hints, transcripts, replays, demonstrations, and repeat exposure in the evidence record. Successful repair must never erase initial attempts.
- Preview sessions are not formal assessments. Preview exposure must still be remembered.
- A completed playback is required before an unaided listening response. Text fallback is assistance, not listening evidence.
- Respect review due dates. Do not ship a fake-clock button or inflate progress with demo records.
- Show a confirmation before replacing an active task, importing a record, or resetting progress.
- Keep foreign/invalid imported records from silently overwriting valid local state.

## Content maintenance

Edit `data/content.json`, then sync and build. `tools/make_content.py` rebuilds the initial corpus and can overwrite later edits; do not rerun it casually.

Current missions have exactly three steps and four supported interaction types. New types require engine and test work. Use stable mission IDs. Meaning-changing content edits require a version/migration decision.

Accepted alternatives must be explicitly authored; do not use keyword matching to pretend to understand unrestricted language.

## Visual system

Preserve the warm paper, charcoal/sage, and terracotta palette; reusable vector items; readable English text; consistent scene framing; desktop sidebar and mobile bottom navigation. Check at 390 and 320 px widths.

## Verify before handing off

Run `node tests/test_engine.cjs`, build the single HTML, then exercise main task, wrong answer, hint, order, phrase building, audio, pause/restore, preview, review gates, import/export, and reset.

Document what was actually tested. Do not present a mocked storage test as native browser persistence or viewport emulation as actual iOS/WeChat device testing.
