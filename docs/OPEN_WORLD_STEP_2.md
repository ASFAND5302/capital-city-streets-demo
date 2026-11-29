# Open-world Step 2 — Accessible navigation (v5.14)

## What changed

I built this step on the existing 20 × 20 city grid, its 22 landmarks and seven districts. No new districts, quests, purchases or story scenes were added.

- Selected destinations now have a named route, total block distance and a cardinal next leg. N gives the complete route: north/south first, then east/west, including the first turn's intersection. This is a shortest route on the current open grid, not an obstacle-aware pathfinder for a future map with closed roads.
- Movement cues recalculate the next leg from the current position. A wrong turn still triggers the existing farther-from-marker warning. Reaching the target retains the existing marker cleanup and landmark interaction prompt.
- Bonnie stops at navigation turns as well as landmarks, markers and district boundaries. Testing showed that a three-block ride could otherwise overshoot a turn and oscillate across the target street when following recalculated instructions. Distances mean blocks, not button presses.
- L describes the intersection, district, roads that continue, current landmark, selected route and nearest landmarks. G's paginated destination choices now include distance and direction; a landmark at the current position is called “here.” Nearby/guide text uses singular/plural block wording correctly.
- Boundary feedback identifies the blocked compass direction, confirms the unchanged intersection and lists available directions. The current map has boundaries but no interior wall/closed-road collision model.
- Y gives cardinal-route reminders after movement and a quiet pause. It does not repeat unchanged stationary reminders, speak over the destination picker, run a zero-distance reminder loop, or interrupt narration reported busy by TTS. The timer checks every seven seconds and requires at least ten seconds since the last city caption. N remains available immediately on demand. Beacon state remains session-only; the existing destination save format is unchanged.
- Question mark opens spoken/captioned navigation help. The HUD key legend and entry instructions were updated. North remains Up/W in both views; switching the camera does not rotate movement controls.

## Controls

| Key | Navigation action |
| --- | --- |
| Arrows / WASD | Move north, south, west or east; one block on foot |
| G | Choose a landmark; letters A–I or numbers 1–9 on the current page |
| Brackets / Page Up, Page Down | Previous/next destination page |
| 0 / Escape in picker | Cancel picker without leaving free roam |
| N | Repeat complete selected route |
| Y | Toggle movement-aware beacon reminders |
| L | Location, roads, selected route and nearest landmarks |
| P / E | Nearby sonar scan |
| K | Current district landmark guide |
| M / X | Mark current position / clear destination |
| B | Toggle Bonnie; up to three blocks, with navigation safety stops |
| Enter / Space | Interact at the current landmark |
| Backspace / U | Step back along trail / read recent trail |
| C / O | Switch 3D/map view / toggle spatial sound |
| R / T | Replay narration / toggle voice |
| ? | Read full navigation help |
| Escape outside picker | Return to menu |

## Verification

- **42,857 Node assertions passed**: navigation 35,218; city foundation 5,552; audio cancellation 26; audio mixer 14; save/economy 17; story/back 335; content 1,695.
- The navigation harness follows cardinal instructions through actual movement code from all 400 intersections to all 22 landmarks, on foot and riding: **17,600 completed routes, 160,405 production moves**. Checks also cover boundaries, at-destination instructions, help, beacon cleanup, modal isolation, quiet periods and active-narration suppression.
- Chromium normal and standalone: **235 checks each**, all 166 story scenes rendered and 78 original-story choices exercised. Added browser checks follow rendered N directions while riding from the map corner to the safehouse and verify arrival, marker cleanup, help and collision descriptions. No uncaught errors or HTTP failures in either run.
- Existing four real-browser audio graph/media checks passed. Source JavaScript syntax and standalone module/data parity checked.
- City JSON and chapter JSON are unchanged. No world save migration was needed.

## Hands-on validation still required

This is the implemented and code-tested navigation checkpoint, not a claim of blind-player certification. Browser sweeps mute narration and use the non-WebGL fallback; they confirm caption-driven input and state transitions, not voice intelligibility, screen-reader timing or visual 3D quality. Audio graph checks are not listening tests.

For a listening playtest: open Explore the city, press ?, select a destination on each G page, follow only N and movement cues, deliberately take a wrong turn, then ride Bonnie through a route turn. Try each city edge, switch C views, pause with Y enabled, open G during the pause, and verify reminders do not replace the menu or an active spoken line. Check arrival and Enter interaction with the screen hidden. Record blind-player feedback separately.

## Next checkpoint

Step 3 is location interactions: review each existing point of interest for a useful description, clear actions, explained unavailable actions and a safe exit. NPC/quest expansions remain later steps.
