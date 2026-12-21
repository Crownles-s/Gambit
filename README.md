# Velvet Gambit

Play Vesper, a small neural chess engine that runs in your browser. Take White or Black, or jump straight to the end of a named opening and make the next move.

![Velvet Gambit with two pixel knights at dusk](docs/landing.jpg)

## Run locally

Use Node.js 24 from the repository root.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Choose **Play now** for a fresh board or **Openings → Play from here → Auto-play opening** for practice.

- Search 3,865 lines by name, ECO code or moves. The board recognizes transpositions and remembers the last match.
- Try Gentle for neural move selection, or Classic and Deep for tactical lookahead.
- Drag pieces, tap squares, undo a turn, resume a game and export PGN.

Run `npm test` for the catalogue and engine checks. Run `npm run portable` to make a self-contained HTML edition.

[Setup, training and GitHub Pages](docs/SETUP.md) · [Model and test results](docs/MODEL.md) · [Art and data credits](docs/CREDITS.md)
