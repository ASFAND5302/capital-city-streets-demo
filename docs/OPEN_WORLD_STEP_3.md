# Open-world Step 3 — Location interactions (v5.15)

## What I changed

All 22 existing city landmarks now open a location menu instead of immediately healing, charging for food or collecting a cache. Opening and inspecting are free of economy effects. The map, landmark coordinates, prices, existing reward amounts and story chapter data are unchanged.

The menu gives the location description, a service notice, a labeled action and a clear exit. It works with pointer buttons, numbers, arrows, Tab/Shift+Tab and Enter/Space. Unavailable actions stay focusable with `aria-disabled` and a visible/spoken explanation; activating them does not change progress. Escape closes the location menu and returns focus to the street, not the main menu. Movement, destination selection, repeat key activation and beacon reminders do not leak through the menu. A previously scheduled street encounter does not apply effects or replace narration while either city menu is open.

## Location audit

| Landmarks | Available action / clarified limitation |
| --- | --- |
| Safehouse, St. Verity Church | Explicit free rest; full-health rest explains that it is not needed. Healing now autosaves. The church's story loan is not offered here. |
| Blue Note Diner, Southside Corner Store | Explicit meal purchase with price, maximum healing, existing benefit-flag notice, balance feedback and insufficient-funds explanation. The first full-health purchase can still record its existing benefit flag. Further full-health purchases with that flag are blocked as unnecessary; meals remain available when health is missing. |
| Salena's Apartment, Velvet Room | Listen outside; investigation/stickup gameplay remains in Story mode. |
| Ledger's Pawn Shop | Stock dialogue; explicitly no free-roam weapon/armor purchase button. |
| Monarch Theater, Ironrail Court | Listen to the existing broadcast or courtside exchange. The broadcast no longer falsely says a case clue was logged. |
| Bonnie's Garage | Travel advice; leave the menu and press B to ride. Advice includes route-turn and landmark stops. |
| Marlow's Pier | Ask about the crossing; Chapter Three contains the boat journey. No free-roam launch is implied. |
| Fish Market | Listen to the market; no buying/selling service is implied. |
| Wexler's Mansion | Listen outside the public gate; no gala admission or story bypass. |
| Tess's Workshop | Read the service notice; repair/healing services are not implemented at this free-roam stop. The notice directs players to existing free rest locations. |
| Ironrail Car Wash | Check the entrance; no wash charge or heat-clearing effect is implied. |
| Garden Greenhouse | Pause by the glass; no crew meeting or story-progress change. |
| Rusty Payphone, Chapel Crypt, Pier Locker 9, Theater Seat 9, Greenhouse Bench | Explicit search collects each existing cache once. Inspect/reopen never collects it. Revisit gives the empty-cache response with no new reward. The bench no longer claims the entire chain is complete if visited out of order. |
| Precinct 9 | Collect only already-recorded, unpaid sightings. Empty/all-paid states explain why there is nothing to collect. Existing three payouts remain one-time. |

These are interaction/clarity improvements, not a new NPC conversation engine, quest system or shop expansion. The six formerly description-only stops now have explicit listening/notice actions. Their text is intentionally honest about unavailable services rather than presenting a non-working button.

## Controls

- On the street: Enter/Space opens the current location menu.
- In the menu: 1 inspects; 2 performs the labeled action; 0/Escape leaves.
- Up/Down or W/S and Tab/Shift+Tab select between inspect, action and leave; Enter/Space confirms the focused selection.
- Pointer buttons perform the same guarded actions. Unavailable service buttons explain their reason rather than silently failing.
- R replays narration; T toggles voice. Other city movement and destination controls stay inactive until the menu closes.

## Verification

- **43,091 Node assertions passed**, including **234 new interaction checks** across all 22 landmarks, plus the existing 35,218 navigation checks and city/story/audio/save suites.
- New interaction coverage uses the real city and Economy modules with simulated DOM/audio/timers. It checks side-effect-free opening/inspection, local exits, focus, keyboard repeat protection, exact-price/insufficient-funds purchases, full-health guards, saved healing, one-time cache/bounty payments, out-of-order bench text, unsupported service fallback and pending-encounter isolation.
- **423 Chromium checks per build**, normal and standalone. Every location menu is opened, inspected and safely closed through the real UI. Additional checks cover keyboard and pointer actions, purchase failure, held keys, saved healing, repeat cache collection, and a 390 × 844 viewport with reachable inspect/leave buttons.
- Both browser runs render all 166 story scenes and exercise 78 original-story choices, with no uncaught errors or HTTP failures. Four real-browser audio graph/media checks also passed.
- Source syntax and standalone JavaScript/CSS/city/story-data parity passed. Compared the map and existing numeric prices/rewards against the prior release; unchanged.

The browser sweeps mute narration and use the non-WebGL fallback. They do not certify screen-reader announcements, speech pacing, real mobile touch hardware or 3D rendering. The mobile-size check is a Chromium viewport test, not an actual phone test. Blind-player listening and assistive-technology validation remain outstanding. No claim is made that all game bugs are eliminated.

## Next checkpoint

Step 4: world state and saving. Review saved position, visited places, world flags and progress together, including safe handling of older city saves. This release fixes healing persistence but does not claim to complete that broader persistence step.
