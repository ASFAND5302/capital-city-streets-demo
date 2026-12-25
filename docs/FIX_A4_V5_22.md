# v5.22 — A4: pause story narration for exit confirmation and journal

Escape and J now open a labeled story dialog that owns keyboard input and blocks hidden choice activation. Before stopping speech, the engine invalidates the old async narration runner and cancels any pending options announcement. A line cursor remembers the interrupted position. The exit message/journal is then sent to speech while the story remains paused indefinitely; the previous seven-second exit-arm expiry no longer dismisses it silently.

Exit: Enter confirms return to menu when the Return to main menu button has focus (initial exit focus); Escape or the Keep playing button resumes. Tab/arrows move between the exit buttons; Enter on Keep playing resumes, not exits. Journal: Enter, J, Escape or Resume story resumes. Held keys cannot confirm or skip through the dialog. Pointer buttons and focus containment support the same flow. An in-flight 35 ms committed choice transition is allowed to finish rather than being cancelled by a late prompt request.

If paused during narration, resume replays the interrupted full line and continues from there, without duplicating that line in the feed. It does not skip dialogue or restart earlier lines in the node. If paused while choices are available, the same choices and prior focus are restored without effects. A prompt is session-only and is cleared on scene/menu changes. Scene/node save semantics remain unchanged; a page reload is not an exact audio-time resume.

Verification:
- 27 targeted Chromium checks per normal/standalone build with controllable speech promises: mid-line Escape/J, stale-runner cancellation, pause beyond seven seconds, state isolation, held Enter, resume cursor on first and second lines, no duplicate log entry, exit/resume buttons, journal at choices, hidden-pointer guard, focus and mobile-size resume.
- Existing Node suites: 44,421 assertions pass. Story-back tests explicitly dismiss modal journals before their next action instead of acting through the dialog.
- Per build: general regression 423 checks, save/reload 22, A2 hospital recovery 52, A3 reset protection 38, A1 mapping 64. Existing audio graph/media suite: four checks.
- Source syntax, standalone game/input parity and dialog markup consistency checked. No story dialogue, chapter data, audio assets or open-world source/data edits.

Browser speech is controlled/muted in these automated tests. They verify routing, ordering and cancellation, not actual listening quality or NVDA behavior. Human headphones, screen-reader and physical-mobile review remain pending. The browser may consume the first Escape to exit fullscreen; pressing Escape again then opens the game dialog. A5 slider navigation and later issues are not included.
