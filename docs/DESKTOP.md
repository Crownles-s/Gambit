# Gambit 5.6.0 · Windows 10/11 x64

Extract the entire Gambit_Desktop.zip folder. Open Gambit-Setup-x64.exe to install or update, or run Gambit-Windows-x64.exe directly. Both contain the same game, opening catalogue, local models and Stockfish 19 Lite. You only need one. The app is unsigned. If the window fails to open, check the [Microsoft Edge WebView2 Evergreen Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) for x64. SHA256SUMS lists the file digests.

## Game controls

Press **P** to pause a local duel. This stops both clocks and cancels the current search and queued premoves. Resume starts a fresh search if it is Jonathan’s turn. Press **F** for a board-only view. Press **S** for settings. Press **F11** to switch between borderless and windowed play.

Use **Settings → Display** for menu size, motion, scenery and battery mode. **Board** includes high contrast and patterned markers. Complete one duel to unlock the Citadel pieces and ivory finish. **Jonathan** controls portraits, your crest and comments. **Audio** has separate sliders. Music and ambience start at zero. The speaker mutes every channel.

## Display controls

Install the new Windows executable to enable native borderless fullscreen. The HTML updater alone cannot add native window controls. Gambit starts fullscreen on first launch. Press F11 or use the upper-right fullscreen button to switch to a window. Gambit remembers your choice. Escape also leaves fullscreen on the title screen. During a match Escape still clears premoves. To change monitors, switch to windowed mode, move Gambit and switch back.

Use your monitor’s native resolution and your preferred Windows display scale. The desktop board adjusts to the display pixel density. The castle and pieces use deliberately low-resolution pixel art.

## Train inside the app

1. Choose Train, then Coach Jonathan · 5 games. The Arena opens and starts automatically. Use Pause to inspect a position, Resume to continue or Stop to end the series.
2. Open the coach’s ledger for saved corrections, recall counts and per-game model checks. Training can fail a check. The active weights then stay unchanged.
3. For custom games choose Arena. Enable Learn from unrestricted Stockfish. Choose MCTS for both Forge and MCTS training. Select My local training in Train → Neural training to continue a saved local MCTS network. If another local network exists, the app protects it when a built-in model is selected.
4. For database training, choose Train → Train on files and select a PGN, .gz or .zst archive. Choose a teacher. Test my model runs the Forge comparison. Undo model changes from the corresponding training panel.
5. Use Kingdom → The Vault to back up before changing PCs. If you used the older browser copy, export its vault there and restore it in the app. Older browser profiles are independent.

The app stores its data under %APPDATA%\GambitChess and uses a dedicated WebView2 profile. Keep that directory between installs. A game update refreshes the internal interface automatically. You never need to open a separate HTML file.

## Installation and recovery

On Windows, keep the filename **Gambit-Setup-x64.exe** unchanged. Close existing Gambit windows, run setup, choose **Yes** and launch Gambit from Start. The game installs only for your Windows account. Run the same setup file again and choose **No** to remove the installed copy, then confirm. **Cancel** exits without changes. Keep the separate Gambit-Windows-x64.exe if you prefer a portable launch.

When storage is available, Gambit saves the local duel and a mirror after moves. Active timed duels also checkpoint about every five seconds. Reopen the same profile and select **Resume game**. A damaged save falls back to the mirror. The local clock resumes from the checkpoint. Lichess clocks keep running on the server. Clearing site data removes both copies.

## Optional automatic game updates

Updates are disabled initially. Only enable them for a public GitHub repository whose maintainers you trust to run code in your Gambit profile. A release can access that profile and any token you subsequently enter.

1. Launch the desktop app once and close it. In the GambitChess configuration folder described above, create a plain UTF-8 file named **updates.txt**. On Windows, enable file extensions in Explorer before naming it.
2. Enter just the trusted GitHub owner and repository separated by a slash, such as `OWNER/REPOSITORY`. Replace both placeholders. Leave this file absent until you have published or verified a source.
3. At startup the launcher checks the latest stable release for a newer vMAJOR.MINOR.PATCH tag and a Gambit.gambit asset. It checks the release asset’s SHA-256 digest and embedded version before caching the game. A digest checks integrity only. The publisher is trusted by your choice of repository.
4. Offline launches use the cached game or bundled version. Delete updates.txt and relaunch to return to the bundled game. Reinstall to update the native launcher itself.

## Lichess

1. Use a dedicated Lichess **BOT** account. If starting from scratch, create a separate account with no games and review the [official BOT upgrade instructions](https://lichess.org/api#tag/bot/POST/api/bot/account/upgrade). Conversion is permanent. Never upgrade your personal playing account. Gambit cannot perform this conversion.
2. Sign in as the bot in your browser. [Create a personal access token](https://lichess.org/account/oauth/token/create?scopes%5B%5D=bot%3Aplay) with only **bot:play**. Keep it private. Use only a trusted copy of Gambit.
3. Open **Lichess** in Gambit, paste the token and select **Connect bot**. Wait for the listening message. Gambit sends it to lichess.org and keeps it in memory during this connection. Never put tokens into source files or chat.
4. Ask another player to challenge the bot to casual standard chess, for example 3+2. Select **Accept** for the desired challenge. Jonathan plays one game at a time using the local engine. Rated games, variants, correspondence and invitations below 60 seconds initial time are filtered out.
5. Keep Gambit awake and online. Closing the panel leaves the connection active. **Disconnect** stops play without pausing the clock. After reconnecting, select **Resume** if offered. Revoke unused tokens in Lichess account settings.

If connection fails, check the BOT title, token scope and network. After a rate limit, wait at least a minute. If file access is restricted, use the source project's local server. Run only one client for the account.

### Match settings

- **Auto-accept** applies to new eligible challenges while idle. It starts off, resets on disconnect and never resumes existing games automatically. Leave it off for your first game.
- **Learn from completed games** starts enabled. After a result, Stockfish Lite checks up to Jonathan’s last 12 moves at 12,000 nodes each. Different legal suggestions at depth 8 or higher enter the active profile’s lesson memory if they meet its retention rules. Jonathan can reuse these moves in matching positions. This changes local move memory without retraining neural weights. A new match, disconnect or disabling learning stops the review.
- **Match history** holds up to 40 matches per local player on this device. Select **Analyze** for a replay or follow the game link. **Clear history** leaves learned moves intact. History stays outside Vault exports. A disconnect before the final position can leave a match unrecorded.

### Live verification

With your dedicated bot connected, have another account send a casual 3+2 game. Confirm the bot plays its own color and that the board follows the game. Finish the game, wait for review, then open Match history and compare the last move and result with Lichess. Repeat with auto-accept enabled. Disconnect and confirm the checkbox resets. The repository browser smoke test uses simulated streams without credentials.

## Build from the source repository

Install Node.js 24 and Go 1.24.6 or newer. In the folder containing package.json run the following commands in order.

```sh
npm ci
npm run build
npm run desktop
cd desktop
go test .
```

Use npm.cmd in Windows PowerShell if required. Both Windows x64 binaries are written to dist. Rebuild the HTML before each desktop build. Desktop dependency notices are included in the licenses folder and in the app.

For a release archive, run `python tools/package_windows.py` after the desktop build. This checks both Windows x64 executables against the embedded interface, adds licenses and digests, and writes dist/Gambit_Desktop.zip. Only developers packaging a release need Python.

## Offline Syzygy

Open **Openings → Endgames → Check Syzygy**. The Windows desktop app installs all three- and four-piece files automatically, counting both kings. No account or download is required. Standard chess only, without castling rights.

Under **Offline collection**, choose **Download / resume five pieces** only if wanted. Allow 1 GB free. Stop finishes the current file. Resume skips completed files. After a restart, use the same button to check for missing files. To reclaim space, close Gambit and remove only the five folder under %APPDATA%\GambitChess\Syzygy.

For six or seven pieces, put trusted .rtbw and .rtbz pairs and required smaller endings together in one local folder, enter its full path and choose **Apply folder**. Subfolders are not scanned. Clear the field and apply to disconnect. Incomplete sets may produce no result. Online fallback sends the FEN to Lichess only when enabled. Without a result Jonathan continues normal search.
