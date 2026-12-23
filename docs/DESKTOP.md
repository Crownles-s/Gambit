# Gambit 4.8.0 · Desktop

Extract Gambit_Desktop.zip. Both x64 builds include the game, Jonathan and offline Stockfish. No Node.js or Python installation is needed to play. The builds are unsigned. Follow your device's software policies. SHA256SUMS lets you check the extracted files for accidental corruption.

- **Windows 10/11 x64** — Open Gambit-Windows-x64.exe. If the window fails to open, install the [Microsoft Edge WebView2 Evergreen Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) for x64. Alternatively open the standalone Gambit.html download in your browser.
- **Linux x64** — In a graphical session, open a terminal in the extracted folder. Run `chmod +x Gambit-Linux-x64` followed by `./Gambit-Linux-x64`. The launcher uses an installed Chrome, Chromium or Edge app window, then tries the default browser via xdg-open.

Gambit refreshes its bundled HTML under `%APPDATA%\GambitChess` or `$XDG_CONFIG_HOME/GambitChess` (normally ~/.config/GambitChess). Windows uses a dedicated WebView2 profile. The browser and app can have separate saves. Export a backup from the Vault before switching profiles, clearing storage or uninstalling. To update, close Gambit and run the new executable. Keep the configuration folder.

## Installation and recovery

On Windows, keep the filename **Gambit-Setup-x64.exe** unchanged. Close existing Gambit windows, run setup, choose **Yes** and launch Gambit from Start. The game installs only for your Windows account. Run the same setup file again and choose **No** to remove the installed copy, then confirm. **Cancel** exits without changes. Keep the separate Gambit-Windows-x64.exe if you prefer a portable launch.

When storage is available, Gambit saves the local duel and a mirror after moves. Active timed duels also checkpoint about every five seconds. Reopen the same profile and select **Resume game**. A damaged save falls back to the mirror. The local clock resumes from the checkpoint. Lichess clocks keep running on the server. Clearing site data removes both copies.

## Optional automatic game updates

Updates are disabled initially. Only enable them for a public GitHub repository whose maintainers you trust to run code in your Gambit profile. A release can access that profile and any token you subsequently enter.

1. Launch the desktop app once and close it. In the GambitChess configuration folder described above, create a plain UTF-8 file named **updates.txt**. On Windows, enable file extensions in Explorer before naming it.
2. Enter just the trusted GitHub owner and repository separated by a slash, such as `OWNER/REPOSITORY`. Replace both placeholders. Leave this file absent until you have published or verified a source.
3. At startup the launcher checks the latest stable release for a newer vMAJOR.MINOR.PATCH tag and a Gambit.html asset. It checks the release asset’s SHA-256 digest and embedded version before caching the game. A digest checks integrity only. The publisher is trusted by your choice of repository.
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

Use npm.cmd in Windows PowerShell if required. Both x64 binaries are written to dist. Rebuild the HTML before each desktop build. Desktop dependency notices are included in the licenses folder and in the app.
