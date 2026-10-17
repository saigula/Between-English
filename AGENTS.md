# Between Listening project rules

- Product: curated long-audio English learning. One story, listen → study → listen again → recall. Do not rebuild method catalogs, assessments, recommendation engines, streaks or scores.
- Architecture: app composes routing and features; domain is pure; infrastructure owns browser audio/storage and content imports; shared contains presentation helpers only. Feature modules never import siblings or app.
- Keep the literary Playful identity: ivory/ink base with named traditional colours (see docs/UI-SYSTEM.md), vermilion seal mark in place of the old portal illustration, light and dark themes, serif English prose, quiet focused practice surfaces. No external fonts or CDN dependencies.
- No runtime AI, ASR, TTS, tracking or network API requests. Audio and text are curated and bundled. The user requested recitation recording: microphone access is permitted only after clicking record; personal recordings stay on-device with no upload or automatic scoring.
- Keep playback alive across routes. One primary progression action per practice screen. Secondary information belongs in disclosures.
- Record actual actions only. Never infer ability from self-report, writing, playback progress or a historical certificate. Preserve the first saved recall attempt and help events.
- Current storage: between_listening_v2. Read validated between_listening_v1 for migration; never modify historic keys. Corrupt/unavailable/conflicting storage must fail without overwriting. Validate backups and require explicit UI confirmation before replacing records.
- Content needs source, license statement, attribution and region caveat. Do not invent transcripts, timestamps, readers or learning outcomes.
- Run npm run verify for release. Tests must cover every chapter and learning stage, native persistence, import protection and responsive routes. Keep docs/TESTING.md evidence-bounded.
- Ship no fake users, personal notes, streaks or prefilled progress. Test data belongs only in isolated browser contexts.
