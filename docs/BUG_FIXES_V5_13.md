# v5.13 — Bug-hunt release

I reviewed the current save/load, story/backtracking, city and audio regression coverage. The concrete defects fixed in this release are in the recorded-audio mixer; the story data and game rules were not changed.

## Fixes

1. Changing ambience/SFX volume now updates the active ambient loop immediately, including mute and narration ducking. Previously it only saved the new value.
2. Changing music volume no longer overwrites ambience gain with the music-volume value.
3. An old ambience fade callback cannot pause a replacement loop or a loop restarted during the fade. Generation guards invalidate stale callbacks.
4. Requesting a paused ambience again now restarts it instead of returning early solely because the location name matches.
5. Without a Web Audio gain node, music and ambience starts now apply their current HTML media volume, including narration ducking. Music switches therefore preserve fight-versus-background levels rather than inheriting the preceding element volume.

## Verification

- 7,636 Node checks passed, including 14 new mixer checks exercising the actual implementation with simulated AudioParams/media and deterministic timers.
- The new test suite fails against the previous mixer on the immediate ambience-mute assertion.
- Chromium smoke tests: 221 checks per build, normal and standalone; all 166 scenes render, 78 original-story choices exercised, no uncaught errors or HTTP failures.
- Four additional real-Chromium audio graph/media checks passed: ambient mute, ducked gain, replacement-loop survival and same-loop restart during fading. These load the mixer without story playback stubs.
- JavaScript syntax and standalone module parity checked.
- No new story scenes, asset downloads, economy changes or save-format changes.

The browser story sweep suppresses playback. Audio regression results are deterministic mixer-code tests, not subjective listening or blind-player/screen-reader certification. Passing this audit does not mean the entire game is bug-free.
