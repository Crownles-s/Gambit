# Gambit 4.1.0 · Desktop

Extract Gambit_Desktop.zip. Both x64 builds include the game, Jonathan and offline Stockfish. No Node.js or Python installation is needed to play. The builds are unsigned. Follow your device's software policies. SHA256SUMS lets you check the extracted files for accidental corruption.

- **Windows 10/11 x64** — Open Gambit-Windows-x64.exe. If the window fails to open, install the [Microsoft Edge WebView2 Evergreen Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) for x64. Alternatively open the standalone Gambit.html download in your browser.
- **Linux x64** — In a graphical session, open a terminal in the extracted folder. Run `chmod +x Gambit-Linux-x64` followed by `./Gambit-Linux-x64`. The launcher uses an installed Chrome, Chromium or Edge app window, then tries the default browser via xdg-open.

Gambit refreshes its bundled HTML under `%APPDATA%\GambitChess` or `$XDG_CONFIG_HOME/GambitChess` (normally ~/.config/GambitChess). Windows uses a dedicated WebView2 profile. The browser and app can have separate saves. Export a backup from the Vault before switching profiles, clearing storage or uninstalling. To update, close Gambit and run the new executable. Keep the configuration folder.

## Lichess

1. Use a dedicated Lichess **BOT** account. If starting from scratch, create a separate account with no games and review the [official BOT upgrade instructions](https://lichess.org/api#tag/bot/POST/api/bot/account/upgrade). Conversion is permanent. Never upgrade your personal playing account. Gambit cannot perform this conversion.
2. Sign in as the bot in your browser. [Create a personal access token](https://lichess.org/account/oauth/token/create?scopes%5B%5D=bot%3Aplay) with only **bot:play**. Keep it private. Use only a trusted copy of Gambit.
3. Open **Lichess** in Gambit, paste the token and select **Connect bot**. Wait for the listening message. Gambit sends it to lichess.org and keeps it in memory during this connection. Never put tokens into source files or chat.
4. Ask another player to challenge the bot to casual standard chess, for example 3+2. Select **Accept** for the desired challenge. Jonathan plays one game at a time using the local engine. Rated games, variants, correspondence and invitations below 60 seconds initial time are filtered out.
5. Keep Gambit awake and online. Closing the panel leaves the connection active. **Disconnect** stops play without pausing the clock. After reconnecting, select **Resume** if offered. Revoke unused tokens in Lichess account settings.

If connection fails, check the BOT title, token scope and network. After a rate limit, wait at least a minute. If file access is restricted, use the source project's local server. Run only one client for the account.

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
