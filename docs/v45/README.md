# Jonathan 4.5 · Matched trials

The 4.4 and 4.5 engines used identical search code. Training changed the score from **23.5 to 26.5 points**. The estimated training effect was +55.73 Elo (paired 95% interval -71.96 to +199.54). This exploratory run does not justify automatic promotion. Jonathan 3.1 remains the default MCTS model.

| Download games | Wins | Draws | Losses | Points |
|---|---:|---:|---:|---:|
| [3.4 · Original](before.pgn) | 18 | 12 | 10 | 24/40 |
| [4.4 · Search only](control.pgn) | 21 | 5 | 14 | 23.5/40 |
| [4.5 · Search and training](after.pgn) | 25 | 3 | 12 | 26.5/40 |

- Search change from 3.4 to 4.4 — -9.00 Elo (paired 95% interval -157.12 to +142.30).
- Training change from 4.4 to 4.5 — +55.73 Elo (paired 95% interval -71.96 to +199.54).
- Combined change from 3.4 to 4.5 — +46.73 Elo (paired 95% interval -97.97 to +196.84).

## What the numbers mean

Each engine played both colors from the same [20 openings](fixtures.json), the first 20 fixtures of the earlier suite. All runs used a cap of 16 MCTS simulations per move and the same opening policy and endgame settings. Stockfish 19 Lite used UCI strength limiting at 1400, a 16 MiB hash and 1,200 nodes per move. Its weaker play is randomized. This small-budget experiment cannot be compared directly to the historical 500-game runs or interpreted as a human rating. Normal browser searches use different budgets.

[The report](results.json) lists scores by opening. Each point fraction p converts to 400 × log10(p / (1 − p)). Differences use the two pooled scores. The 95% intervals come from 20,000 paired bootstrap draws of whole openings, keeping colors together. Extreme resampled totals are bounded a quarter point from zero and forty. python-chess replayed all 120 PGNs and checked positions against each assigned opening, color, game length and terminal result.

## Training record

The same 3.4 weights start both search variants. We fitted the compact network on 35,995 existing Stockfish examples and [1,536 new examples](extra.jsonl) from saved Stockfish self-play, with 2,048 nodes per new label. We excluded validation positions, replayed 7,434 difficult decisions at a lower learning rate and ran four seeded self-play games with five simulations per move. The benchmark games were excluded from fitting.

| Held-out metric | 4.4 | 4.5 |
|---|---:|---:|
| First choice agrees with teacher | 902/4,000 | 937/4,000 |
| Policy cross-entropy | 2.9648 | 2.8770 |
| Value mean squared error | 0.1372 | 0.1321 |

These validation metrics measure the compact network before search. The separate spatial model and opening book were unchanged. See [fit and self-play traces](fit.json) and the [reproduction guide](../SETUP.md#14-reproduce-jonathan-44-and-45).
