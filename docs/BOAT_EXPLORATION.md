# v5.12 — Speedboat exploration

The Chapter Three crossing now offers nine optional story-menu scenes: the water-route hub, marina channel, yacht observations, Marlow’s account of the mayor’s waterfront lifestyle, a supervised helm session, a short fast run, easy cruising, an evening rest and the radio menu. There are 166 scenes in total.

## Scope and continuity

The original quiet landing and fog challenge remain available and unchanged. Every optional stop can rejoin the island route. Go back uses the existing history system. Fast driving is limited to clear open water, under Marlow’s supervision and with Bonnie on the radio; private berths and no-wake areas are not race routes. The short run is capped at 40 knots and does not award the fog challenge flag. The rest stop fits the established evening crossing. The mayor account is attributed to Marlow, not presented as verified yacht ownership or financial evidence.

Eight discoveries receive journal names. These scenes do not change money, health, heat, rewards or free-roam position. This is story-menu exploration, not a new boat simulator or open-world navigation step.

## Radio

Coastal, upbeat drive and late-night city presets select distinct existing recorded tracks; the upbeat preset also has a dedicated 92 BPM synthesizer profile. These are reused assets, not new recordings. The selected preset and boost preference are saved. Radio choices are repeatable even when an action has already been visited.

The temporary 1.4x gain applies only to boat-cruising scenes, preserves narration ducking and cannot override zero master music volume. Landing, leaving for the map, the menu and stopping music restore normal gain. Lowering the radio preserves the selected preset. Master-volume settings are not rewritten by boat controls. Muting during narration also immediately updates the recorded-music gain.

## Verification

- 7,622 automated Node checks passed: audio 23, city 5,552, economy/save 17, story/back 335 and content 1,695.
- Chromium: 221 checks in each build (normal and standalone), all 166 scenes rendered, 78 original-story choices exercised, no uncaught errors or HTTP failures.
- Source syntax and embedded standalone parity checked.
- Previous chapter data compared: only the speedboat attachment scene changed; original choices were preserved, and nine scenes were added.
- Audio regression tests exercise actual mixer code with simulated audio parameters: distinct track files, boosted and ducked gain, mute, reset and preserved master settings. Browser story sweeps intentionally stub playback. These are not subjective listening, screen-reader or blind-player usability tests.

Hands-on audio balance, speech timing and assistive-technology review remain outstanding.
