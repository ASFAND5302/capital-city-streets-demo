# v5.11 — In-story Bonnie city cruising, batch 1

## Where to find it

In Chapter Two, choose **Cruise around and check out the city first** from the opening Bonnie drive or the existing Bonnie conversation. Chapter Select → Chapter Two is the quickest way to try it, but chapter selection resets the case as before; Continue preserves an existing case.

This is an optional narrated story-menu drive. It does not open the 2D/3D free-roam map, move its player marker or simulate steering. Existing illustrations and character narration profiles are reused; no stadium recording, new voice performance or new map district was added.

## Added content

Twelve scenes: the cruise hub; drive-bys through Old Chapel Ward, Midtown Strip, Industrial Row, Garden Parks, Harborfront, Upper Hills and Southside; the High Power Football stadium drive-by; and optional detail stops on Chapel Row, at the park and at the stadium overlook.

Bonnie explains each area's significance while the Smart Glasses describe buildings, workers and street life. The stadium visit names **Jersey Black Bears versus Seattle Savages** and includes the requested line:

> High Power Sports has been the best ever in Capitol City!

At the overlook, players can hear a narrated football play rather than immediately moving on. There is no wager, ticket cost, invented final score or change to case progression.

## Navigation and progress

The hub offers all seven districts, the stadium and a direct continue option. Every cruise scene also has **Finish cruising and continue to the Southside**. Detail scenes can return to their parent stop or the hub. The existing Go back button/shortcut, spoken letter choices and Save/Continue work inside the tour.

Tour discoveries have journal names. Revisiting does not award currency, heal the player, change heat or grant later chapter flags. The tour does not write `ccs-city`; the free-roam position and destination marker remain unchanged. The original **Let Bonnie drive** route and all existing story/endings remain available. Only the two departure menus were changed in existing story data.

## Verification

- **7,312 dependency-free engine checks passed:** 306 story/backtracking, 1,425 content, 5,552 city, 14 audio and 15 economy/save checks.
- Checks include all district choices, detail stops, the exact sports announcement, large-menu hotkeys, journal entries, saved tour continuation, Go back, immediate story exit, unchanged economy and unchanged walking state.
- **203 browser assertions passed per build** on normal and standalone builds: all 157 scenes rendered, the existing 78-choice five-chapter route completed, and the new story tour/football/keyboard-back sequence exercised. Both runs reported zero uncaught page errors and zero failed HTTP requests.
- All source JavaScript passed syntax checks. Standalone embedded modules and story data match the normal build.

Browser UI runs mute narration and suppress music generation during the exhaustive sweep. They do not establish subjective audio quality, screen-reader usability or mobile compatibility. Those still require human review.

## Next batch

Speedboat exploration during the crossing: optional marina/yacht observations, selectable music, a fast run versus a relaxed stop, and grounded dialogue about the mayor's lifestyle. None of those new boat-cruising controls is implemented by this release. Additional entry points for the car tour in later chapters can be considered separately; this first entry point is the Chapter Two departure.
