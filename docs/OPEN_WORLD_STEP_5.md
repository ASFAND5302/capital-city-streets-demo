# Open-world Step 5 — NPC conversations (v5.17)

## What I built

I added a reusable, data-driven conversation layer to the existing city location menu. The first district is **Old Chapel Ward**. Its three existing landmarks now have contacts:

| Location | Contact | Topics |
| --- | --- | --- |
| Salena's Apartment | The upstairs neighbor | Life on the street, a personal memory of Salena, and what should not be discussed at an open window |
| St. Verity Church | Priest Malachai | Free rest, the story's fighting loan, and distinguishing a lead from proof |
| Chapel Crypt | The crypt caretaker | Quiet maintenance, an explicit cache search, and leaving safely |

There are nine topics with first and repeat responses, plus five conditional response branches. The neighbor responds to a music box or recovered drive already in inventory. Malachai acknowledges the existing `priestLoan` or recovered-ledger flag. The caretaker acknowledges a crypt cache already collected. Without that progress, the corresponding default response is used. These conversations do not grant the items, flags or evidence they discuss.

The two unnamed contacts use attributed Smart Glasses narration. Malachai uses the existing priest TTS profile. No new recorded performances, art assets, quests, rewards, locations or districts were added. Chapter story data, prices, cache payouts, bounty payouts and the map are unchanged.

## How to use it

1. In Explore the city, use G to select Salena's Apartment, St. Verity Church or Chapel Crypt and follow N's route.
2. Enter opens the location menu. The existing 1 inspect and 2 service actions remain unchanged. **3 Talk** appears only where an NPC is configured.
3. In the conversation, choose a numbered topic or use Up/Down, W/S or Tab/Shift+Tab, then Enter/Space. Pointer buttons use the same guarded actions.
4. **0 or Escape returns to the location menu**, with focus on Talk. A second 0/Escape leaves to the street. The location's healing/search service never fires as a side effect of talking or backing out.

Conversation controls stay modal: movement, destination selection, key repeat, beacon reminders and delayed encounters cannot leak through them. The service buttons are hidden and guarded while talking. The UI changes its instructions to match the current menu instead of telling the player that a topic key is a purchase key.

## Reuse and memory

Each optional `npc` entry in `data/city.json` defines its identity, voice profile, greetings and topics. The shared renderer/input logic handles all three contacts. Topics may have optional availability conditions with explanations and ordered conditional text variants evaluated using the existing Economy condition tests. Availability-condition handling is tested with a fixture; the shipped nine topics themselves are always selectable.

Meeting a contact is recorded only when Talk is explicitly selected, not when arriving at or inspecting the landmark. Topic memory tracks the topic plus response branch. A player who previously heard the default response therefore still gets the full new response after acquiring the relevant clue, rather than an old repeat line. Responses already heard in that same context use the shorter repeat text and receive a “heard before” button label.

Memory is saved under `world.conversations` in the canonical shared save. It stores only `met` and heard-response keys, not new evidence flags or rewards. Old saves without this optional field load with empty contact memory. Unknown NPC IDs and obsolete response keys are filtered against the current map. New case/chapter reset also clears this memory. Open conversation screens are session-only and do not reopen automatically after a page reload. J reports the number of city contacts met separately from the existing clue count.

The city-data validator checks NPC IDs, duplicate contacts/topics/branches, topic counts and required response text. Invalid overrides use the existing map fallback. Old map overrides without NPC entries remain valid and simply do not show Talk buttons. Other districts can later use the same renderer with additional data; this release does not populate their NPCs.

## Verification

- **43,230 Node assertions passed**: 98 new NPC/conditional-memory checks plus the prior 43,132 navigation, location, saving, story, content and audio checks.
- NPC tests exercise the real city and Economy modules with simulated DOM/audio. They cover all nine default/repeat topics, all five progress-dependent branches, no economy/story effects, keyboard/pointer focus synchronization, held keys, modal movement isolation, hidden-service guards, nested exits, fresh-session repeat greetings/topic memory, receipt filtering, resets, optional locked-topic feedback, save failure and invalid NPC configuration.
- **79 targeted NPC Chromium checks per build**, normal and standalone: all three contacts and all topic/branch responses, actual DOM focus, pointer and keyboard selection, hidden-service isolation, real page reload memory, failed-save warning/recovery and a 390 × 844 viewport with usable back/leave controls. No uncaught errors.
- Existing browser suites also pass in both builds: **423 regression checks** and **22 page-reload/persistence checks per build**. The story sweep renders all 166 scenes and exercises 78 original-story choices with no uncaught errors or HTTP failures. Four existing real-browser audio graph/media checks also pass.
- JavaScript syntax and standalone module/CSS/city/story-data parity checked. Non-NPC map fields and all pre-existing location actions were compared with the previous release and found unchanged.

These are code/browser results, not a blind-player or screen-reader certification. Browser sweeps mute narration and use the non-WebGL fallback; the mobile-size check is not a physical phone test. Hands-on voice balance, pacing, assistive-technology announcements and dialogue quality still need listening review.

## Next checkpoint

Step 6: quest acceptance, objectives, completion, a trackable accessible journal and a first complete test quest, with persistent progress and a reward that can only be paid once. This release intentionally does not start that quest system.
