# Gambit 5.6.0 · The court

This release combines the planned 5.1–5.6 interface work in one Windows build. Existing profiles, games and models use the same storage. To back up before installing, open Kingdom → The vault → Back up all.

Play opens the duel screen. The Archives holds openings, the Forge has training, the Colosseum hosts Arena matches and the War Room displays analysis. Academy opens a lesson. Kingdom tracks profiles, recent games and unlocks. Use Back or Escape to leave a screen.

## Game controls

Press **P** to pause a local duel. This stops both clocks and cancels the current search and queued premoves. Resume starts a fresh search if it is Jonathan’s turn. Press **F** for a board-only view. Press **S** for settings. Press **F11** to switch between borderless and windowed play.

Use **Settings → Display** for menu size, motion, scenery and battery mode. **Board** includes high contrast and patterned markers. Complete one duel to unlock the Citadel pieces and ivory finish. **Jonathan** controls portraits, your crest and comments. **Audio** has separate sliders. Music and ambience start at zero. The speaker mutes every channel.

## Display and input

Menu scaling applies to desktop settings and the narrower game screens. The board, spectator and analysis layouts size themselves independently. Large text on a short display can require scrolling. Auto scenery uses the local hour. Full motion adds leaves and window glow. Battery mode drops decorative motion and filters. System reduced motion takes priority.

For an optional standard gamepad, press a button to connect. Use the D-pad to move between controls or board squares. A activates a selection, B backs out, and Start pauses or resumes a duel. The shoulder buttons move out of a board. Left and right adjust focused lists and sliders. Text entry and file selection still need normal desktop input. Use a keyboard for unsupported controller layouts.

## Checks for maintainers

Build the portable interface before running the Playwright checks. Set GAMBIT_CHROMIUM to an installed Chromium executable if necessary. Run tools/check_court.py for screen navigation, settings, clock pause, focus and resume. Run tools/check_display.py for 1080p scaling. Run tools/check_motion.py for capture and victory effects. Test the native fullscreen toggle, sound output and a physical controller on Windows before publishing.
