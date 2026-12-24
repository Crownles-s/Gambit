# Gambit 5.0.2 · Borderless fullscreen

The title screen uses a two-column game menu. Use the arrow keys and Enter, or click a mode. The compact layout stacks the castle and controls below 801 pixels. Piece movement and capture animations follow the system reduced-motion preference.

## Display controls

Install the new Windows executable to enable native borderless fullscreen. The HTML updater alone cannot add native window controls. Gambit starts fullscreen on first launch. Press F11 or use the upper-right fullscreen button to switch to a window. Gambit remembers your choice. Escape also leaves fullscreen on the title screen. During a match Escape still clears premoves. To change monitors, switch to windowed mode, move Gambit and switch back.

Use your monitor’s native resolution and your preferred Windows display scale. The desktop board adjusts to the display pixel density. The castle and pieces use deliberately low-resolution pixel art.

Install the Windows x64 desktop build to get the native reader. Updating the HTML alone cannot install it.

Open **Openings → Endgames**. With the network disconnected, load `8/8/5k2/8/8/8/2P5/2K5 w - - 0 1` and choose **Check Syzygy**. Expect Offline, White win, Kb2 and DTZ 11. DTZ counts plies to a capture, pawn move or mate under optimal play. It is not a mate countdown.

The 35 material classes include both kings and have paired WDL and DTZ files. Local results guide standard duels, MCTS Arena training games, self-play and review recommendations. Gentle and Elo duels retain their strength limits. Frozen benchmarks retain their previous rules. Stockfish still grades review moves. No new Elo estimate is implied. See the [last matched trials](v491/README.md).

## Developer verification

The repo includes the Windows helper and its C source. To rebuild with Python and ziglang 0.13.0, run the compiler command from desktop/probe/build.sh in desktop/probe. Then follow [desktop packaging](DESKTOP.md). With python-chess installed, run `python tools/check_tables.py desktop/probe/probe.exe` from the repository root. For the offline browser test, set GAMBIT_PROBE to the helper's absolute path and run tools/check_workshop.py with Playwright Chromium. Verify the packaged app on Windows before publication.
