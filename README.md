# Gambit

Play Jonathan, study openings and review your games with Stockfish. All chess calculations and training run on your device.

![Gambit with two pixel knights at dusk](docs/landing.jpg)

## Start playing

**With the standalone download** open `Gambit.html` in a modern desktop browser. It includes Stockfish Lite and works offline. Keep the file in one location so your browser can find your saved lessons.

**From the repository** extract the ZIP, open a terminal in the folder containing `package.json` and install Node.js 24. Run these commands once you have an internet connection.

```sh
npm ci
npm run dev
```

Open the local URL Vite prints. Keep the terminal open while playing. On later visits run just `npm run dev`. Python is optional.

## Play and review

1. Select **Begin the duel**, pick a color and choose **Gentle** for neural play, **Classic** for engine checks or **Deep** for Stockfish 19. Click a piece and its destination, or drag it.
2. To practice a line, choose **Openings**, search by name, moves or ECO code and select **Play from here → Auto-play opening**. You take the next turn.
3. Select **Analyze** during your turn or **Analyze game** after the duel. To review a different game, use **Analyze a game** on the home screen and paste or load one PGN.
4. Select a move in the table or graph. Step with the arrows under the board or the left and right keys. **Show best** compares the engine line. **Deeper review** gives Stockfish more time. Elo ranges are estimates.
5. Use **PGN** to save your game. Leave the tab open after a duel while Jonathan reviews mistakes and saves corrections.

## Train from your own database

1. Open **Train → Database → Choose databases**. Select one or more standard chess files in PGN, TXT with PGN moves, PGN.GZ or PGN.ZST format. Compressed files can stay compressed.
2. Select **Train from games**. Check the learned and skipped counts. Keep the dialog open. You can keep playing after you finish or stop training.
3. Wait for **Complete** and **on this device**. Try **Gentle** to see the updated move preferences. **Classic** can override them after an engine check. **Deep** remains independent.

There is no preset database byte or game limit. The browser reads chunks and checks each main line for legal moves. It samples one move from the winning side, or either side for draws and unfinished games. It skips invalid games and unsupported variants. Very large archives can take hours. Available memory, decompression requirements, time and browser storage still matter.

The browser saves learned adjustments in IndexedDB about every five seconds and on completion. **Stop training** or closing the dialog keeps the last checkpoint. Reopening the same archive starts another pass from the beginning. **Session only** means the changes disappear on reload. **Reset database training** clears just these adjustments.

## Other ways to train

- **Self-play** under **Train** uses Stockfish Lite. Pick a starting position and one, five or twenty games, or **Until stopped**. **Back up** and **Restore** cover up to 2,048 position lessons from self-play and game reviews. Database adjustments are stored separately.
- **Full neural training** updates the underlying model. Follow the [Python setup](docs/SETUP.md#6-optional-python-and-notebook-setup) and [automatic training guide](docs/SETUP.md#9-automatic-neural-training). Run `Train-Jonathan.cmd` on Windows or `python -m chess_ml_baseline.auto` from the project environment. Add `--cap 0` for every eligible training game in the month. Reserve disk space for archives, the temporary index and training batches.

A passing candidate rebuilds `dist/Gambit.html`. The bundled model learned from 21,639 rated Lichess games across two runs alongside earlier historical training and self-play. [Results and limitations](docs/MODEL.md)

## Test and ship

| Command | What it does |
| --- | --- |
| `npm test` | Check game logic, database parsing, neural updates and review tools |
| `npm run portable` | Build a single offline file at `dist/Gambit.html` |
| `npm run build` | Create the hosted version in `dist/` |
| `npm run preview` | Serve the latest web build locally |

Copy the standalone HTML somewhere safe before rebuilding. Each Vite build replaces `dist/`.

[Setup and GitHub Pages](docs/SETUP.md) · [Review symbols](docs/move-shields.png) · [Credits and licenses](docs/CREDITS.md)
