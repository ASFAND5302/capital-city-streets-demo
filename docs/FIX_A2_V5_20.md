# v5.20 — A2: chapter-correct hospital recovery

Before either existing knockout path enters hospital, the engine captures the current scene's chapter opening in `hospitalReturn`. Hospital now offers one explicit return-to-current-chapter-opening choice. The engine resolves that choice using the saved receipt; its static `intro` destination is only a structural fallback, not the normal runtime target.

Openings: Chapter 1 intro; Chapter 2 ch2_drive; Chapter 3 c3_open; Chapter 4 c4_open; Chapter 5 c5_open. The shared save defaults/normalizes the receipt to these five IDs and new-case reset clears it. Old hospital saves without a receipt use their latest valid chapter in saved history, then progression level/ch2_started. If an old save has no reliable chapter evidence, its original chapter cannot be reconstructed with certainty.

Chapter Select now seeds `ch2_started` for Chapter Two. Other chapter presets are unchanged, including the separately reported A14 clue issue. Hospital healing, fee and existing wording are unchanged; the inaccurate fixed-fee narration is a separate fix-list C item, not claimed resolved here. No story decisions from section D, map or free-roam code/data changes.

Verification:
- 36 new real-engine Node recovery checks: all five chapters, saved return receipt, balance/healing, no second charge, malformed receipts, old-save fallback, reset and chapter-two preset.
- All Node suites pass: 44,421 assertions. Story-content count drops by one because two old conditional hospital choices became one recovery choice.
- 52 targeted Chromium checks in each normal and standalone build. Both direct-damage and chance-failure knockout paths are exercised in every chapter (10 knockouts per build), followed by full page reload, Continue and hospital return. Chapter Select Chapter Two flag checked. Test damage is a temporary in-page fixture, not changed production combat.
- Existing general browser regression: 423 checks per build, 166 scene renders, scripted 78-choice path, no uncaught errors or HTTP failures.
- Syntax and standalone game/economy/mainmenu/story-data parity checked. Prior A1 safety tests remain passing; their one-time Git-parent comparison was replaced by a stable marina fallback assertion so later intentional gameplay fixes do not invalidate the suite.

These are automated tests, not a human blind playthrough or NVDA certification. Next issue: A3 accidental save overwrite/menu confirmation.
