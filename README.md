# Gambit

Play Jonathan, a chess bot that calculates on your device. Take White or Black, or jump straight to the end of a named opening and make the next move.

![Gambit with two pixel knights at dusk](docs/landing.jpg)

## Run locally

Use Node.js 24 from the repository root.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Choose **Begin the duel** for a fresh board or **Openings → Play from here → Auto-play opening** for practice.

- Search 3,865 lines by name, ECO code or moves. The board recognizes transpositions and remembers the last match.
- Choose **Deep** for Stockfish 19. Use Adaptive or choose 1 to 60 seconds per move. The full engine loads on demand, about 95 MB. The portable HTML includes Stockfish Lite.
- Choose **Train → Auto-train** for one, five or twenty games, or let self-play run until stopped. Jonathan remembers up to 2,048 analyzed positions. Gentle and Classic adapt the neural policy from recent examples. Classic checks proposed moves with Stockfish Lite.
- Paste a PGN, load a file or enter moves with **Analyze a game**. Use the chart and arrow keys to compare played moves with Stockfish’s suggestions.
- After each duel, Jonathan reviews his moves locally and remembers corrections. Keep the tab open to finish. Interrupted reviews restart on your next visit if local storage is available.
- Choose **Analyze** for both players’ moves, alternatives and a rough Elo range after eight out-of-book decisions per side. Select a move to study its position.
- Revisit the **Chronicle**, seek counsel, save the PGN or back up learned positions from **Train**.

Jonathan’s neural policy learned from **21,639 rated Lichess training games** across two runs. It builds on the earlier historical and self-play model. See [training results](docs/MODEL.md) for the data split, accuracy and limitations.

Review moves carry [pixel-art shields](docs/move-shields.png). Open **Move symbols** in a report to see the legend.

Run `python -m chess_ml_baseline.auto` to fetch fresh monthly games, train and promote a passing candidate. Windows users can launch `Train-Jonathan.cmd` after [setup](docs/SETUP.md#9-automatic-neural-training).

Run `npm test` for the catalogue and engine checks. Run `npm run portable` to make a self-contained HTML edition.

[Setup, training and GitHub Pages](docs/SETUP.md) · [Model and test results](docs/MODEL.md) · [Art and data credits](docs/CREDITS.md)
