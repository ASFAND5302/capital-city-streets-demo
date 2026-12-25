# v5.26 — B8: successful first-round Block it now advances

The `Block it` choice in `fight_r1` previously sent both success and failure to the same round-one scene. Success now goes to `fight_r2` and first narrates: “You block the high hook and counter into his ribs. The first defender drops. Round two.” This makes the defensive success and the next round's existing first-defender-down line coherent.

The existing chance rule is unchanged: 0.5 failure probability, 15 health lost on failure, and retry in `fight_r1`. B7 damage feedback still announces failed-block damage. Repeated failures remain retryable, and a lethal failure retains the chapter-one hospital recovery path. The original Slip left and counter route and other combat choices are untouched. Successful blocking adds no credits, health, item or clue.

An optional string `successText` on the authored choice is passed through the existing awaited TTS-only scene prelude on the success branch. Failed chance outcomes never read it. Its caption/feed and pause/resume behavior reuse B7/A4; it is not guessed against a recording. Existing receipt logic still prevents duplicate effects and preserves progress on reload.

Verification:
- 13 new real-engine Node checks: success/failure destinations, unchanged odds/damage, no invented economic effects, one confirmation before round-two dialogue, reload, repeated failures, subsequent success and lethal failure.
- All Node suites: 44,711 assertions pass.
- 17 targeted Chromium checks per normal/standalone build: actual Block it button, deterministic success/failure, confirmation awaited before destination dialogue, TTS-only routing, feed, A4 journal pause/resume, real reload into round two, repeated failure, success after failure, knockout recovery and original counter route.
- Existing per-build browser suites: general regression 423; B7 damage 24; A2 hospital 52; A4 pause 27; A1 voice mapping 64. Four browser audio graph/media checks pass.
- Syntax, standalone game/story embeds and unchanged non-target story data verified. Only the Block it success destination and successText field changed in chapter data. No new scenes or choices, no audio assets and no open-world source/data edits.

Automated speech uses controlled/muted playback; human listening and NVDA retest remain pending. No later fix-list item or section-D story decision is included. Next checkpoint: B9 explicit wrong-answer feedback for puzzles.
