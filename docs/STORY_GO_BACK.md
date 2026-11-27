# v5.5 — Previous-scene exploration

This update implements the first request in the player email: return to a previous story scene and explore another option. It does not add the alley expansion, story driving tour, football scene or boat cruising. The existing 2D/3D city mode is unchanged.

## Using Go back

- Every story choice list has a final **Go back — [previous location]** option. It is not shuffled among the story choices.
- A persistent **Go back** button in the story header also works during narration.
- **Alt + Left Arrow** triggers the same action. Backspace still repeats the available options, and city mode retains its existing controls.
- The first scene has no previous visited scene, so Go back is disabled and the narrated list explains why. A freshly selected chapter starts a new trail; it cannot invent visits to earlier chapters.
- History stores the latest 150 scene/node transitions and survives Save/Continue. Same-node loops (buying food, asking for hints or retrying a puzzle) do not fill the trail with duplicate positions.

## Progress and repeat actions

Going back is travel through visited scenes, not an undo of the case. Money already spent, purchases, inventory, clues, health and story flags remain as they are. Conditions are evaluated again against the current state: a purchased one-time item may no longer appear, while other available store options remain usable.

A saved action ledger prevents completed story actions from applying their effects again. Where a completed action is still visible, its label explains that it can be revisited without repeating its effects. This covers duplicate payouts, charges, healing, damage and inventory changes on completed cross-scene actions. A successfully cleared chance-based action is replayed without another risk roll. Failed risk attempts remain retryable and retain their penalties. Self-loop wrong guesses also retain their original penalties; the ledger does not make repeated wrong answers free.

Older saves have no visit history to reconstruct. Their trail starts when the player resumes and moves to another scene. Already-owned flagged rewards are recognised, but an old unflagged payment or reward has no reliable transaction record; the engine cannot infer every action taken before this update. New completed actions are recorded going forward. Starting a new case resets the ledger and trail.

This is navigation, not a narrative rewrite. Original story dialogue can still refer to events the player has since completed, and alternate available choices can add their existing story flags. Tailored revisit dialogue and mutually exclusive story-branch redesign are outside this change.

## Engine safeguards

A navigation generation token prevents old narration from repainting choices after Back, menu exit or a new story session. Delayed forward transitions and delayed speech cleanup are ignored after navigation. Rapid repeated Back actions are guarded. Continue restores the saved node as well as the scene.

## Checks

- `node tests/story-back.test.cjs`: **136 checks passed**, including back-option rendering across all 107 scene nodes, store exploration, clue and purchase retention, reward/cost replay guards, saved history, node-level continue, corrupt history migration, bounded history, risk retries, original puzzle penalties, narration/transition cancellation, double-click protection and keyboard routing.
- `node tests/city-foundation.test.cjs`: **5,525 checks passed**; existing map and movement behaviour remains covered.
- Every `src/*.js` file passed Node syntax checking.
- Standalone HTML modules and embedded story data are synchronised with the normal build.

The integration harness stubs the DOM and audio services. These checks do not establish real-browser speech timing, screen-reader behaviour or blind-player usability. Those still need hands-on review.

## Suggested player check

Enter the corner store, buy food if affordable, then listen to the counter talk. Choose Go back to return to the store and try another available option. The food purchase and discovered clues should remain. Solve the shoebox tape puzzle, revisit it and confirm the payout does not increase again. Test the header button during narration, then leave to the menu and Continue to check the saved trail.
