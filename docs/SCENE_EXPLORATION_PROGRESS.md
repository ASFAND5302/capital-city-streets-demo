# Scene exploration progress

Current release: **v5.8**. Chapters One through Four have received exploration batches. Chapter Five remains pending.

# v5.6 — Batch 1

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

## v5.7 — Batch 2: Chapter Three

Ten optional scenes were added: Tess’s workbench, Bonnie’s damage assessment, Marlow’s account, public harbor-fee notices, the island promenade, listening to the casino, Dan’s evidence follow-up, Sera’s island roots, her memory of Salena and the pianist, and a longer island conversation.

The harbor billing reference is copied into the journal. Dan has a conditional follow-up if it was found; dialogue explicitly distinguishes a billing lead from proof of wrongdoing. Repair inquiry costs nothing, does not authorize a repair and preserves the original paid/free choices. Sera’s new personal conversations do not automatically award the romance flag. The existing “Keep it light — ask about the island” choice now leads into a conversation with explicit stay/leave options instead of immediately ending the chapter.

All additions return to existing scenes. The original route through the chapter remains available without these optional stops. New lines use existing character narration profiles and existing images; no new recorded voices or assets were commissioned. Chapter One and Two story content was not changed in this batch.

Verification: the story integration suite passes **204 checks across 128 scenes**, including the new conversations, repair charge/replay protection, clue retention, journal names, return paths and Sera’s explicit exit. The city suite still passes **5,525 checks**. `tests/story-content.test.cjs` validates speakers, scene/node destinations, existing image paths, reachability and exits for the ten additions, no new numeric economy effects in their choices, and an original chapter-completion route without the new stops. JavaScript syntax and standalone story/module parity are also checked.

These are automated checks with DOM/audio stubs, not real-browser, screen-reader or blind-player playtest results. Dialogue pacing and voice delivery still need hands-on review.

## v5.8 — Batch 3: Chapter Four

Nine optional scenes were added:

- Sam’s pre-entry briefing distinguishes the targets from ordinary night staff.
- A precinct memorial pause adds a personal moment before the infiltration.
- Evidence-sleeve examination outside the records cage records a form layout, not the locked ledger.
- A safehouse evidence review compares the recovered ledger with optional earlier leads. The store slip and harbor reference are mentioned only if discovered; uncertainties stay explicit.
- Nyx and Nia discuss the crew’s check-in plan before the hunt.
- Public-dock observation gives the marina’s workers a moment without granting a pass.
- Hotel-lobby listening lets the player pause without taking a keycard.
- A suite-nine threshold pause returns to the existing entry choices without awarding coordinates.
- A pre-gala case review returns to the chapter-closing choices. It acknowledges coordinates only if collected.

New journal names cover all nine moments. The evidence review requires the recovered-ledger flag. None of these additions changes money, health, heat or level, and none grants the existing keypad clues, kill-order solution, marina pass, keycard or coordinates. All original combat scenes and puzzle choices remain unchanged. No new art or recorded voices were added; existing assets and character narration profiles are used.

Verification: **232 story integration checks across 137 scenes**, **985 content checks**, and **5,525 city checks** passed. Checks cover gate preservation, conditional references, journal entries, return paths, clue retention, no new numeric economy effects, and original completion routes that avoid the optional additions. Existing scenes outside the seven Chapter Four attachment points were compared with the previous release and found unchanged. Source syntax and standalone parity were checked.

The automated harness uses DOM/audio stubs. Real-browser speech timing, screen-reader behaviour and blind-player usability still need hands-on review.

## Continue from here

Next: **Chapter Five scene exploration** — mansion approach, gala, service halls and end-of-case character moments. Preserve the final choices, required challenges and existing endings.

The email’s in-story Bonnie driving tour, High Power Football drive-by and speedboat cruising/music/speed choices remain separate, later work. They have not been implemented in the scene-exploration batches. The open-world roadmap’s accessible-navigation Step 2 is also separate from this email-driven story-content work.
