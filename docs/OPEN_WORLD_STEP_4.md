# Open-world Step 4 — World state and saving (v5.16)

## What I changed

I moved the city snapshot into the existing shared player save so location and rewards are committed together. The authoritative `ccs-save` record now has `saveVersion: 2` and a `world` snapshot at version 1. The snapshot records x/y, riding, destination marker, visited landmark IDs and the first-entry stake receipt. Credits, health, inventory, story flags, cache/bounty receipts and story history remain in their existing shared ledger; they are not copied into a competing city ledger.

The old `ccs-city` cursor and `ccs-city-starter` key are migration inputs and best-effort compatibility mirrors. A valid canonical world snapshot always wins over a stale mirror. The mirror is updated only after the authoritative save succeeds; failure of the mirror alone does not make the canonical save fail. This is one localStorage-record commit, not a cross-tab or server transaction.

## Fixed flows

- On a fresh page, the player ledger is hydrated before play. Entering Explore directly no longer starts with default credits/flags and risks overwriting an existing case or paying an already-collected cache again.
- Hydration runs once unless an explicit load is requested. It does not reload old storage over intentional in-session changes or an explicit new-case reset.
- Arrival records a visited landmark, including the restored entry location. G marks visited destinations; J reports the visited count. Passing through ordinary intersections does not invent landmark visits.
- Movement, backtracking, riding, marker changes, city actions and exit save the city snapshot with the current shared ledger. Existing story resume position/history/actions remain intact during city play.
- Continue resumes the story when a story pointer exists. Explore resumes the city. A city-only save now has “Resume your city exploration” in the Continue subtitle and Continue enters the city instead of creating an unrelated intro scene.
- The starter stake is recorded in the same snapshot as the grant. Re-entry/reload after spending it cannot grant it again. A solvent first visitor does not reserve a payout for a later broke re-entry. An old paid starter receipt is still honored even if the independent legacy cursor is malformed.
- Start game and chapter selection create a fresh **shared case and city save**. They now clear both legacy city keys as well as the shared ledger. The Start description and chapter panel explicitly warn that existing progress is replaced. This avoids retaining an old city cursor or grant receipt alongside newly reset rewards/credits.

## Migration and recovery

Versionless historical player saves remain readable. Their existing credits, health, flags, items, story pointer, history, action ledger and boat preference are preserved. If there is no recognized canonical world snapshot, valid legacy city position, riding, marker and starter receipt are imported. Historical landmark visits were not recorded, so a complete past visit list cannot be reconstructed. New visits begin tracking from the restored current landmark; available visited IDs in a compatibility snapshot are retained.

City coordinates and markers are checked against the current grid. Invalid positions use the configured safe start; invalid markers are cleared. Visited IDs are deduplicated and restricted to landmarks present in the loaded map. Invalid subfields do not reset otherwise valid shared credits/flags or story progress. Unknown city-snapshot formats fall back to legacy data or safe spawn with a notice.

Malformed/unreadable saves have explained fallbacks; missing or corrupt fields cannot be magically recovered. Recovery information is included in the city entry caption/narration. A failed authoritative write leaves the last durable snapshot unchanged, keeps current session state playable and shows **“Saving unavailable — session only.”** Movement, action feedback and J explain that limitation. A later successful write persists the current session snapshot and clears the failure status. Refreshing before storage works can lose the unsaved session changes.

## Verification

- **43,132 Node assertions passed**: 41 new world-save/migration/fresh-session checks plus the existing 43,091 city/navigation/interaction/story/audio/economy checks.
- New tests create fresh JavaScript VM sessions against the same storage. They cover shared-state hydration, legacy migration, preserved story data, visited IDs, stale mirror precedence, atomic cache receipt/reward/cursor writes, reload reward protection, corrupt subfields, unknown versions, failed writes, mirror-only failure, reset semantics, one-time stake grants and denied-read loader fallback.
- **423 Chromium regression checks per build** (normal and standalone), including all 22 location menus, 166 story scenes and the 78-choice original story route; no uncaught errors or HTTP failures.
- **22 additional real-browser persistence checks per build**, including actual page reloads: direct Explore hydration, legacy migration, walking to and collecting a cache, stale-mirror recovery, retained money/health/items/bounty receipts, discovery count, clean modal state, story Continue, new-case reset, city-only Continue, spent-stake protection and simulated quota failure/recovery. No uncaught errors.
- Four existing real-browser audio graph/media checks passed. Source syntax and standalone module/CSS/data parity checked. No map, story scene, price or reward-amount changes.

Browser navigation/story sweeps mute narration and use the non-WebGL fallback. Save-failure testing simulates quota errors; it is not a certification of every browser privacy mode. The core loader is tested for denied reads, but not every unrelated settings/audio module is certified under fully blocked localStorage. Screen-reader, blind-player listening and real-device review remain outstanding.

## Boundaries

Saves are local to the browser/profile/origin. There is no cloud backup, device synchronization, import/export UI or multi-tab conflict resolution in this step. Clearing browser storage can remove progress. Breadcrumb history, open menus, beacon timers and camera state remain session-only; they are not falsely restored as persistent world progress. Starting a new case or selecting a chapter deliberately resets the shared world.

## Next checkpoint

Step 5: reusable NPC interaction/conversation support, with repeat-visit responses and story-aware dialogue in one selected district. Quest systems and new district expansions remain later steps.
