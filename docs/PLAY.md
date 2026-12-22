# Player’s guide

[Back to Gambit](../README.md) · [Setup](SETUP.md) · [Engine and evaluation](MODEL.md)

For a first game choose White and Gentle. For an immediate check of game review, choose **Analyze**, paste `1. f3 e5 2. g4 Qh4#` and choose **Analyze game**. Wait for all four half-moves, select **g4** and try **Retry move**. The puzzle starts before White’s mistake.

## Play and review

1. Select **Begin the duel**, pick a color and choose **Gentle** for neural play, **Classic** for engine checks or **Deep** for Stockfish 19. **Elo** offers adjustable strength from approximately 400 through Max. Click a piece and its destination, or drag it.
2. To practice a line, choose **Openings**, search by name, moves or ECO code and select **Play from here → Auto-play opening**. You take the next turn.
3. Select **Analyze** during your turn or **Analyze game** after the duel. To review a different game, use **Analyze** on the home screen and paste or load one PGN.
4. Select a move in the table or graph. Step with the arrows under the board or the left and right keys. **Show best** compares the engine line. **Deeper review** gives Stockfish more time. Elo ranges are estimates.
5. Use **PGN** to save your game. Leave the tab open after a duel while Jonathan reviews mistakes and saves corrections.

## Watch Jonathan against Stockfish

1. Open **Arena** from the home screen or **Train → Watch Jonathan vs Stockfish**. Set the two strengths independently. Try **Neural only** against Stockfish 800 to see the learned policy without engine assistance.
2. Choose one game, five, ten, **Until stopped** or **Climb to Max**. The climb starts at the selected Stockfish level and plays one game per remaining level. Jonathan alternates colors. **Varied lines** repeats each opening with reversed colors.
3. Leave learning checked to train during play. A separate Stockfish Lite search with the strength limit disabled supplies targets for Jonathan’s turns. Replay speed changes the wait between moves. Use **Training speed** to remove that wait.
4. **Pause** freezes the board after any pending calculation. **Stop** or closing the Arena ends the session. Position lessons save during play. Each game that reaches a result or the 200 half-move limit also updates the local Forge weights. If a database import is paused, only position lessons are saved to protect the checkpoint.
5. Review the last game or open **Strength & training → Save series PGN** before starting a new session. Check **Train → Database → Training history** to see how closely Jonathan’s predictions matched the teacher. **Export model** and **Back up** save neural adjustments and position lessons separately.

**Play against Jonathan at a target strength** through **Begin the duel → Elo**. His targets are approximate. Stockfish exposes 1320–3190 in this build. Lower Stockfish presets simulate more errors. Max disables the Elo limit within a fixed search budget. Results depend on the model, search settings and device.

## The Kingdom

From the home screen, open **Kingdom** to create or switch local players. Each player keeps their current duel, position lessons, puzzles, rank, board and the last 100 finished games. Switching players reloads the page. Pause training first. The underlying model and Forge database weights are shared in this browser.

- **The Observatory** tracks your last 15 duels against Jonathan. The **Gauntlet** advances when you win on Gentle, then Classic, then Deep.
- **The Armoury** unlocks boards at 20, 60 and 120 XP. Finish a bot duel for 5 XP, earn 15 more for winning, or solve a new puzzle without revealing the answer for 10.
- **The Archives** let you search by opening, moves, game mode or result. Select **Review** or save a PGN. Browser data can be cleared, so export games and weights you want to keep.

## Play a friend

Choose **Friends → Pass and play** to share a board offline. For private online games, run the repository on one Node.js server that both players can reach. After `npm ci` run the following commands.

```sh
npm run build
npm start
```

Open [the local server](http://127.0.0.1:4173/) to test in two separate browsers. Select **Friends → Host a room**. Your opponent opens the same server URL and enters your code to play Black. See [hosting and room limits](SETUP.md#private-rooms) to play from separate devices. The standalone HTML and GitHub Pages support shared-device play only.

## The Academy

Open **Academy** for puzzles from your mistakes and three practice positions. In a review, **Retry move** restores the position just before the selected move. A gold arrow shows the engine reply when available. **Show best** switches to the suggested continuation. The coach identifies tactical patterns on the suggested move. The phase figures are 100 minus average estimated quality loss, with the first ten moves or book positions classed as opening and low-material positions as endgames. Imported games contribute puzzles for either color.

## The Forge · Train from your own database

1. Open **Train → Database → Choose databases**. Select one or more standard chess files in PGN, TXT with PGN moves, PGN.GZ or PGN.ZST format. Compressed files can stay compressed.
2. Select **Train from games**. Check the learned and skipped counts. Keep the dialog open. You can keep playing after you finish or pause training.
3. Wait for **Complete** and **on this device**. Try **Gentle** to see the updated move preferences. **Classic** can override them after an engine check. **Deep** remains independent.

There is no preset database byte or game limit. The browser reads chunks and checks each main line for legal moves. It samples one move from the winning side, or either side for draws and unfinished games. It skips invalid games and unsupported variants. Very large archives can take hours. Available memory, decompression requirements, time and browser storage still matter.

### Choose a teacher

**Moves played** imitates a sampled human move. Pick **Stockfish** to replace that move with the engine’s preferred legal move from the same position. Start with 2,500 nodes for speed or 16,000 for a longer search. This updates the local neural move weights.

**Test against original** runs four Gentle games using two openings with colors reversed. Games unfinished after 100 additional half-moves are reported separately. Four games are a quick check, too few to establish an Elo change.

### Read the dashboard

**Games** counts valid games in the current or latest run. **Accuracy** measures how often Jonathan ranked the sampled move first before learning it. **Loss** measures how little probability he assigned to that move. Lower is better. Neither measures Elo. The two lines show cumulative results over games. **Training history** keeps the last 20 runs on this browser.

### Pause, resume and move a model

- Choose **Pause training** and wait for **Paused** and **on this device**. Closing the dialog also requests a pause. Progress is saved locally during training. **Session only** means reloading will lose changes.
- After a reload, reselect the original files in the same order. Gambit checks filenames, sizes and modification times. Choose **Resume training**. The trainer skips completed files and rescans the current archive to the saved game without learning it twice. An abrupt exit may lose work since the last checkpoint.
- **Finish with saved moves** ends a paused run early. Starting the same file as a new run trains on it again.
- **Export model** saves the learned database weights as `Jonathan-Forge.json`. Use **Import model** on another device with the same Gambit model. This replaces local database weights. Training history, resume position, raw games, self-play lessons and the base neural network stay separate.
- **Restore previous model** swaps back to the weights from before the last run or import. **Reset database training** deletes the local database model, its backup and history. Export first if you want a copy.

## Other ways to train

- **Self-play** under **Train** uses Stockfish Lite. Pick a starting position and one, five or twenty games, or **Until stopped**. **Back up** and **Restore** cover up to 2,048 position lessons from self-play and game reviews. Database adjustments are stored separately.
- **Full neural training** updates the underlying model. Follow the [Python setup](SETUP.md#6-optional-python-and-notebook-setup) and [automatic training guide](SETUP.md#9-automatic-neural-training). Run `Train-Jonathan.cmd` on Windows or `python -m chess_ml_baseline.auto` from the project environment. Add `--cap 0` for every eligible training game in the month. Reserve disk space for archives, the temporary index and training batches.

A passing candidate rebuilds `dist/Gambit.html`. The bundled model learned from 21,639 rated Lichess games across two runs alongside earlier historical training and self-play. [Results and limitations](MODEL.md)

## What to back up

| What to keep | How to save | How to recover |
|---|---|---|
| Games | Use **PGN**, **Kingdom → The Archives → PGN** or **Arena → Strength & training → Save series PGN** | Load one game in **Analyze**. Extract one PGN first for a multi-game series. |
| Up to 2,048 position lessons for one profile | **Train → Self-play → Back up** | **Restore** checks each move and merges valid lessons. |
| Shared browser model adjustments | Finish the active run, then **Train → Database → Export model** | **Import model** replaces the shared adjustments. Use **Restore previous model** to swap back. |
| Python training checkpoint | Keep the `.pt` file, metrics and corpus manifest together | Use the checkpoint with the Python CLI or export a compatible browser binary. |

Ranks, saved puzzles, interrupted runs, profile records and open multiplayer seats are local state. The two model backups do not include those records. Export before clearing site data or moving the HTML file. Local files, different browsers, different ports and hosted URLs can have separate storage.
