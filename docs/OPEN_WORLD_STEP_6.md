# Open-world Step 6 — Optional quests (v5.18)

## Delivered

A reusable, data-driven optional quest journal and the first complete job, **The Evening Rounds**. Priest Malachai offers it at St. Verity Church. Explicitly accept, check the public approach to Salena's Apartment, check the Chapel Crypt approach, then return to Malachai to turn in the report for **120 CC once**. This does not enter the apartment, search the crypt cache, grant evidence or gate the main story. Earlier visits, conversations and searches do not count.

## Controls

- **Q** opens the quest journal; **J** includes spoken quest progress.
- At a relevant location, Enter opens its menu and **4** opens location quests. Existing inspect/service/Talk actions remain separate.
- Numbered buttons accept, record the next ordered check, turn in, or track the destination. Up/Down, W/S, Tab/Shift+Tab select; Enter/Space confirm. Unavailable actions remain focusable and explain why.
- **0, Q or Escape** closes the quest panel, returning focus to the location quest button or the street. Movement, go-to, hidden services and delayed reminders cannot run through the panel. Held keys and stale action buttons cannot repeat a transition.
- Tracking changes the normal destination marker, not quest progress. Close the panel and use **N** for route directions. Select Track again after an objective to update the marker to the next destination; tracking is not automatic route retargeting.

## Persistence and reuse

Optional `quests` definitions live in `data/city.json`. The shared save stores root `quests` records with active/completed status, ordered objective IDs and a `rewardPaid` receipt, plus `trackedQuest`. The existing world snapshot persists the destination marker. Old saves/maps without quests remain valid. New case resets quest records. Unknown objective IDs are ignored; only the valid sequential prefix counts. Paid/completed receipts conservatively remain completed rather than reopening a payout.

Turn-in installs the receipt before applying CC and commits both together in the authoritative shared save. Storage failure is visibly/spokenly reported as session-only; repeated actions cannot repay within that session. A later successful save persists receipt and balance together. If the page is closed before recovery, only the last successful save can be recovered; this is not a server-backed anti-cheat system or cross-tab transaction lock.

No new audio assets, story scenes, clues, map landmarks or item types. Existing music and ambience code remains unchanged. Standalone source/data embeds are synchronized.

## Verification

- **43,272 Node assertions**, including 42 new real-module quest checks: explicit acceptance, ordered checks, no early effects, tracking, focus, held keys, shared state preservation, fresh-session saves, single-write reward/receipt, repeat prevention, save failure/recovery, corrupt/legacy saves, reset and definition validation.
- **23 targeted real-browser quest checks per build**: full accept/check/check/turn-in walkthrough, page reload at each phase, pointer/keyboard input, stale pointer and hidden-service guards, modal isolation, focus restoration, repeated payout rejection and a 390 × 844 viewport.
- Both normal and standalone also pass **79 NPC, 423 general regression and 22 persistence browser checks each**. The story sweep renders 166 scenes and exercises 78 original choices. No uncaught browser errors or HTTP failures in those sweeps.
- **4 real-browser audio graph/media checks** pass. Syntax and embedded module/data parity verified.

Automated tests are not blind-player/screen-reader certification. Browser walkthroughs mute narration and use the non-WebGL fallback; the mobile viewport check is not a physical-device or listening test.
