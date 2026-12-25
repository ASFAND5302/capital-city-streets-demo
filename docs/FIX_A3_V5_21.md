# v5.21 — A3: protect saved progress from accidental restart

When the main menu opens with a saved profile, initial keyboard focus now goes to Continue instead of Start. With no save, Start remains the initial target. Returning from a submenu also uses this safe default. The deferred focus callback checks menu/panel state so it cannot steal focus from an open confirmation.

Start game and each of the five chapter entries open a labeled confirmation dialog before changing any saved state. The warning is sent to built-in narration and visible text. Cancel is focused by default; Enter on Cancel, the Cancel pointer/touch button, or Escape closes the dialog without changing the save and restores the originating control. Tab/Shift+Tab and arrows stay within its two controls. Only an explicit Confirm starts the destructive action, with a short 450 ms activation guard; held keys and duplicate actions cannot launch it repeatedly. Hidden/background menu actions are blocked while confirming or launching. New Game now uses Game.play('intro', true), so a confirmed fresh start resets the chapter presentation as well.

Confirm is required even in a currently empty profile for a consistent deliberate flow. Opening the chapter list does not erase anything; confirmation occurs when selecting the chapter to launch. This is a local UI protection, not cross-tab save locking or a cloud backup.

Verification:
- 38 new real-DOM browser checks in each normal/standalone build: saved refresh defaults to Continue; one Enter resumes; warning is queued; opening/cancelling keeps the exact save bytes; Cancel default; Escape and focus return; Tab/Shift+Tab containment; background action blocked; all five chapters cancel safely and confirm to the intended opening; New Game confirmation and duplicate guard; no-save focus; held Enter; mobile-size cancel.
- Previous Node suites remain passing: 44,421 assertions.
- Existing general regression 423, world-save persistence 22, and A2 hospital recovery 52 checks per build; audio graph/media 4 checks. Existing intentional reset/chapter-selection tests now explicitly confirm instead of bypassing the new protection.
- Syntax and embedded game/mainmenu source parity checked. No chapter dialogue, choices, effects, audio assets or open-world source/data changes.

Browser tests mute narration; queued warning text is checked, not subjective spoken quality. Physical-device, NVDA and blind-player confirmation-flow review remain pending. Scope is A3; A4 narration pause/journal and A5 slider navigation are not claimed fixed. Next checkpoint: A4.
