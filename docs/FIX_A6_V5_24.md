# v5.24 — A6: accessible return from the Quit panel

Added a real `Back to main menu` button to the Quit panel in both normal and standalone entry points. It uses the existing delegated `data-action="back-main"` handler rather than a new navigation path. The button has an accessible text label, keyboard focus styling through the existing back-button class, a spoken focus hint and a minimum 44 x 44 CSS-pixel target.

Opening Quit focuses the button and updates the quit narration to explain the return path. The player can tap/click it, press Enter/Space, or retain the existing Escape behavior. Returning restores the existing safe menu default (Continue with a saved profile, Start without one). Quit still explains that the tab may be closed; it does not attempt to force-close browser tabs or reset any save.

Verification:
- 73 targeted real Chromium checks per normal/standalone build. Pointer, Enter, Space and Escape return paths tested with and without a save; focused control and narrated return instruction checked; original save bytes remain identical on opening and return. Emulated-touch tap flow exercised in 390 x 844 portrait and 844 x 390 landscape, including reachable target dimensions and one tap on the return button.
- Existing Node suites: 44,648 assertions pass.
- Existing per-build browser suites: general story/UI regression 423, save persistence 22, A3 reset confirmation 38, A4 pause/journal 27, A5 settings navigation 115. Four browser audio graph/media checks pass.
- Syntax, source embeds and Quit-panel markup parity verified. No story data, audio assets, economy or open-world source/data edits.

Touch results are browser emulation, not physical-phone or screen-reader certification. Speech tests check queued text, not subjective playback. A1 continues to use safe TTS until individual recordings receive listening verification. Other B/C issues and D story decisions are not included. Next separate checkpoint: B7 incoming damage/remaining-health announcement and low-health warning.
