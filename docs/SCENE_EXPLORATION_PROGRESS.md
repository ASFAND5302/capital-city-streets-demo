# v5.6 — Scene exploration, batch 1

## Completed: Chapters One and Two

This is the next item from the player email after Go back: add brief moments and useful exploration choices inside the story. This release covers the first two chapters. It does not claim that every scene in the game has been rewritten.

Eleven optional scenes were added:

| Scene | Purpose |
|---|---|
| Safehouse kitchen | The chipped mug gives Stoneface a personal reason to return home. |
| Chapel Row neighbor | A brief witness account adds context to the watchers and the seized apartment. |
| Reading chair | An ordinary memory of Salena breaks up the search without bypassing its puzzles. |
| Defenders' earpiece | A post-fight examination logs a suspicious detail, not a prematurely solved conspiracy. |
| Southside alley | A real stop between the street and court, with kids, dice players, forward travel and an exit. |
| Store owner | A conversation about local life connects the court and the shop. |
| Delivery slips | A copied Velvet collection charge is a new optional clue, recorded in the journal and referenced during stickup planning. |
| Court kids | Stoneface returns a ball by following a clap and hears why the kids trust the man on the bench. |
| Basketball memory | A childhood radio-game memory gives the requested listening-to-basketball reflection. |
| One possession | Listening to the game reveals the quiet man's attention to the court gate. |
| Crew pause | A short exchange under the overpass lets the group choose to stay before the phone call. |

The original chapter progression remains available. The side moments are optional, with explicit return choices and the existing Go back system. No new purchases, mandatory collectibles, combat gates, art downloads or voice recordings were introduced. Existing character profiles narrate the new lines.

## Flow corrections

The store no longer disappears from the Southside menu after food and rumor tasks. Counter talk can be revisited, and its clue is recorded when selected, so using Go back does not lose the discovery. The conversation now has an explicit return to the store as well as the original street exit.

The normal alley route enters the new alley scene rather than jumping straight to the court. The existing chance of an ambush remains; after the ambush, the player can explore the same alley. The dice introduction no longer assumes every visitor previously met the bottle-throwing runners.

New discoveries and memories have spoken journal names. They do not replace the required jingle puzzle, fight, safe, Harbor meeting or stickup planning puzzle. The new delivery slip supports the collector lead but does not automatically solve the planning puzzle.

## Checks

- Story integration suite: **170 checks passed**, including choice rendering across all **118 scenes**, return paths, purchase and clue retention, store re-entry, both alley entry outcomes, kids/memory/listening flow, new journal evidence and existing backtracking protections.
- City regression suite: **5,525 checks passed**.
- Story graph checked for valid scene/node targets, valid speakers, reachability of all eleven additions and an exit from each new scene to existing content.
- All source JavaScript syntax checked; standalone modules and embedded story data synchronised.

These tests use stubbed DOM/audio services. Real-browser narration timing, screen-reader interaction and blind-player feedback still need hands-on review. New lines use the existing narration system; no claim of new recorded performances is being made.

## Continue from here

The next batch is **Chapter Three scene exploration**: workshop/pier/island/casino/Sera conversation moments, with explicit ways to return to the main path. Then review Chapters Four and Five for similar pauses and useful scene options.

The email's in-story Bonnie driving tour, High Power Football drive-by and speedboat cruising/music/speed choices remain separate, later work. They have not been implemented in this batch. The open-world roadmap's accessible-navigation Step 2 is also separate from this email-driven story-content work.
