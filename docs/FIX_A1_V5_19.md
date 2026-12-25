# v5.19 — Fix list A1: recorded voice/caption mismatch

Removed keyword and prefix-based recording lookup, including its truncated-text cache. A recording now requires an explicit per-line `voiceFile` AND an audited full-caption/speaker entry in `VERIFIED_LINES`. Exact text and speaker must match; an unaudited, missing, changed or unknown reference falls back to synthesis. TTS and the story engine pass the explicit reference through both playback paths.

All 550 static story lines currently have `voiceFile: null`. **No existing clip has been certified by listening during this change.** The legacy catalog summaries are not transcripts and are not used to authorize playback. Consequently story lines currently use full-caption TTS, including when the real-voices preference is enabled. Existing audio assets and preferences remain; verified recordings can be restored line by line after human listening/transcript review. Do not replace null references with keyword-derived guesses.

This is an intentional safe fallback, not a claim that new matching human recordings were created. The 31 distinct scenes named in A1 (including c4_marina first) were checked for full text/speaker routing to TTS in real Chromium. Acoustic intelligibility, speaker quality and a human headphones retest remain pending.

Verification:
- 44,386 Node assertions: previous 43,272 plus 1,114 explicit recording/caption-safety checks.
- 64 targeted browser checks per normal/standalone build, covering the 31 affected scenes and zero incorrect recorded requests.
- 423 existing browser regression checks per build, 166 scene renders and scripted 78-choice story route, no uncaught/HTTP errors.
- Four browser audio graph/media checks.
- Standalone realvoices/tts/game sources and chapters data synchronized. Story dialogue, choices and effects unchanged after removing the new voiceFile fields. No city map, city source or city data edits.

Scope: A1 only. A2–A6, B, C and story decisions in D are not addressed here. Voice-off pacing and other separately listed speech issues are not claimed fixed. No blind-player, NVDA or acoustic listening certification.
