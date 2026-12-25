# v5.25 — B7: spoken damage, remaining health and low-health warning

Every story choice that actually reduces health now produces a Smart Glasses report: `You took X damage, health Y of Z.` When the post-hit health is strictly below 35, it adds `Warning: low health.` Exactly 35 does not trigger the warning. Values come from the actual before/after health delta, so a 20-point hit against 5 remaining health reports 5 lost and zero remaining, not a fictitious negative health value. Healing, neutral actions and already-receipted actions that apply no new damage produce no damage report. Both direct effects and failed chance effects use the same helper.

Feedback is a transient prelude in the destination node's existing narration runner, with caption/feed text and explicit TTS-only routing. The runner awaits the report before the destination dialogue. This reuses existing skip, cancellation and A4 pause/resume behavior rather than starting an unawaited competing utterance. A completed choice transition clears its picking lock as the new scene starts, allowing A4 prompts to pause its narration; otherwise the old lock incorrectly blocked prompts until choices appeared.

For a knockout, the zero-health report is captured before recovery; hospital healing, cost, chapter-return receipt and canonical hospital save happen immediately. The report then precedes hospital dialogue. Refreshing while that speech is pending therefore cannot strand the player in a newly introduced zero-health waiting state or replay the fee. The old fixed 500-CC hospital wording remains a separate C issue; it is not corrected or certified here. The old knockout announcement is now sequenced in the runner rather than fired and immediately interrupted.

No damage amounts, combat odds, prices, choices, chapter data, audio assets or open-world source/data changed. Feedback is session-only, not a new saved reward/event queue. Continue does not replay a saved hit announcement. Backtracking does not replay an old report unless new damage really occurs. Built-in narration off remains silent through the existing TTS preference; the separately reported voice-off line-pacing issue is not claimed fixed.

Verification:
- 50 new real-engine Node checks across direct/failure paths: ordinary hit, exact-35 and below-35 thresholds, clamped lethal loss, no damage/healing, once-only replay, report ordering and unchanged hospital economics/chapter return.
- Node total: 44,698 assertions.
- 24 targeted real Chromium checks per normal/standalone build: awaited damage speech before dialogue, TTS-only profile, feed, A4 journal pause/resume without reapplying damage or duplicating the log, lethal report vs already-saved recovery, reload during report and stale-completion isolation after menu exit.
- Existing per-build browser regression 423, A2 hospital 52, persistence 22, A4 pause 27 and A1 mapping 64; four browser audio graph/media checks pass.
- JavaScript syntax and standalone game-source parity checked.

Speech-completion promises are controlled in targeted browser tests, not acoustically judged. Human listening/NVDA/physical-device review remains pending. Next separate checkpoint: B8 successful Block it outcome in fight round one.
