# v5.10 — Regression test and bug-fix report

This release fixes issues found after the five scene-exploration batches. Story content remains at 145 scenes; no driving tour or speedboat-cruising feature is included.

## Bugs found and fixed

1. **Recursive audio shutdown froze transitions.** `Music.stop()` called `PremiumAudio.stop()`, which called `Music.stop()` again. PremiumAudio now clears its own timers/resources without calling back into its parent orchestrator. Before this fix, browser probing stalled during menu/story transitions; the same probe returns promptly afterwards.
2. **Cancelled speech could strand an awaited story line.** Cancelling the settle timer or clearing the speech watchdog did not resolve the promise returned by TTS. Cancellation now settles the pending request, including when the browser emits no speech end/error callback. Late events from a cancelled utterance cannot clear a newer utterance's watchdog.
3. **Old audio timers could stop new music.** An earlier hard-stop suspension, crossfade callback or fade-out callback could run after a new track started. Generation guards invalidate superseded callbacks.
4. **Exit confirmation contradicted its instructions.** Enter now confirms the story's Escape exit prompt; Escape again cancels it. Ordinary Enter-to-skip/select behaviour is preserved outside that prompt.
5. **How to Play overwrote the case's autosave pointer and history.** Help now runs without changing story position, node, trail or action ledger. Continue resumes the case, not the help screen.
6. **Malformed saves could crash the HUD/inventory or open an empty scene.** Save loading normalises numeric fields, collections and node indices. Unknown scene IDs recover to the story start. Valid progress is retained. Economy save/reset methods tolerate storage errors; this is not a claim that every module supports entirely unavailable localStorage.
7. **Go-to only exposed nine of 22 city locations.** The picker now has pages: brackets or Page Up/Page Down change page; A–I or 1–9 select on that page; 0/Escape cancel. It is modal, so movement, paid interactions and repeated keys do not leak through. G remains a valid printed destination letter within the picker rather than also being advertised as Cancel.
8. **City marker/session cleanup was stale.** Arrival immediately clears the map/HUD marker. Delayed arrival speech and encounters check the city session before running; arrival also checks that the player has not moved or set another marker. Encounter economy changes are saved. City position saving tolerates a failed write.
9. **Saved zero volume was treated as a missing setting.** Generative music/ambience, recorded music/SFX and realistic-SFX readers now preserve zero. Main-menu volume sliders also display the stored zero rather than 100 percent.

The existing story choices, 38 newly added exploration scenes, ending decisions, reward replay protection and city map remain in place. Help's city-picker instructions and Bonnie's riding announcement were updated to match the controls.

## Automated engine checks

| Suite | Passed checks |
|---|---:|
| Story/backtracking and new scene interactions | 263 |
| Content graph, speakers, optional routes and ending reachability | 1,112 |
| City map, walking/riding and destination picker | 5,552 |
| Speech cancellation, audio stop/fade races and zero-volume handling | 14 |
| Economy and save recovery | 15 |
| **Total** | **6,956** |

All `src/*.js` files passed Node syntax checks. The standalone's embedded source modules and story data were compared with the normal build and match.

Re-run dependency-free suites from the repository root with:

```sh
for f in tests/*.test.cjs; do node "$f" || exit 1; done
```

## Browser verification

Headless Chromium ran `tests/browser-regression.py` against both `index.html` and `standalone.html`. Each build passed **182 browser assertions**, including:

- rendering all 145 scenes with narration muted;
- clicking an actual 78-choice route through all five chapters to the final screen;
- selecting each of the three final decisions;
- Help/Continue save preservation and both Escape confirmation actions;
- malformed save recovery;
- selecting all 22 city destinations and cancelling the modal picker.

Both runs reported **zero uncaught page errors and zero HTTP failures**. Exhaustive UI runs suppressed music generation after an initial real-module stop test to keep the sweep focused on controls/state. They are not a listening test.

A separate Chromium smoke run with SwiftShader WebGL enabled reported the 3D city renderer ready, then exercised movement, 2D/3D toggling and exit without uncaught page errors. The main browser suite also covers the map fallback with WebGL disabled.

The browser suite requires Playwright and its Chromium dependencies. Instructions are at the top of `tests/browser-regression.py`.

## Limits

This is a tested regression release, not a guarantee of zero remaining bugs. Human listening, screen-reader use, blind-player playtesting, mobile Safari/Android testing and long-session soak testing remain outstanding. The automated story run uses muted narration; it cannot establish the subjective quality or pacing of system voices and recordings. Old saves cannot reconstruct visits or unflagged transactions from before the history/action-ledger features existed.
