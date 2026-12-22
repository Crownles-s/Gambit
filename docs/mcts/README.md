# Jonathan’s MCTS training experiment

Jonathan scored **40.5/100 before** and **65.5/100 after** training against Stockfish 19 Lite set to 1320. The estimated change was **+178.2 Elo**, with a 95% paired bootstrap interval of **+91.5 to +271.1**. The paired interval excludes zero for this match setup. Test on fresh opponents and openings before generalizing.

| Network | Wins | Draws | Losses | Points | White / 50 | Black / 50 | Elo estimate | 95% interval |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| 3.0 | 34 | 13 | 53 | 40.5 | 24.5 | 16 | 1253 | 1185 to 1317 |
| 3.1 | 61 | 9 | 30 | 65.5 | 32.5 | 33 | 1431 | 1373 to 1497 |

Across the 50 openings the new model scored better on 27, tied on 15 and scored worse on 8. Each result combines one game of each color. The app defaults to **3.1 · Expanded training** on a fresh installation. Change it under **Train → Neural self-play → Active network**. Existing saved training remains available.

[Before PGN](before.pgn) · [After PGN](after.pgn) · [Opening list](fixtures.json) · [Scores and weight checksums](results.json) · [Reproduction guide](../SETUP.md#11-repeat-the-31-training-and-matches)

## What changed

1. Start with the [original MCTS weights](../../models/mcts-v3.0.json). Keep the browser spatial policy, chess rules and endgame tables fixed.
2. Read the [January 2013 Lichess rated archive](https://database.lichess.org/standard/lichess_db_standard_rated_2013-01.pgn.zst). Retain standard rated Classical, Rapid and Blitz games with normal termination, both ratings at least 1500 and 30–240 half-moves. Exclude duplicate move sequences. The first 30,000 qualifying games supply training positions. The remaining 1,340 games supply validation positions. Some games may overlap the earlier spatial model’s training data. Openings may recur across splits.
3. Sample up to 16 decisions per game after the first 12 plies. Skip forced moves and positions with more than 64 legal candidates for this batch fit. Train the existing policy and value heads for eight epochs on 473,817 positions using AdamW, cross-entropy and squared game outcome error. Winning moves get 1.35 times the policy weight, draws 1 and losing moves 0.65. Select the lowest validation objective. [Epoch metrics](supervised.json) · [Intermediate network](../../models/mcts-supervised.json)
4. Start eight copies of that network. Each plays 128 games from 12-ply opening prefixes from the training split. Use 12 MCTS simulations per turn, the spatial policy at the root and exploration for the first 24 new plies. Learn the visit distribution and outcome after each game. At the 160-ply limit, unresolved games supply policy targets only. Average the eight final parameter sets to create [3.1](../../src/treeWeights.json).
5. In the 1,024 additional games, the model generated 62,300 moves, with 451 White wins, 421 Black wins, 141 draws and 11 unfinished games. The displayed total of 1,048 includes the original 24. The 30,000 human games are counted separately.

## Validation

| Stage | Top move matches | Policy cross-entropy | Value mean squared error |
|---|---:|---:|---:|
| Original | 22.54% | 3.9196 | 0.8943 |
| After human games | 25.66% | 2.7625 | 0.7649 |
| After self-play | 25.72% | 2.8321 | 0.7648 |

The [21,136-position validation split](validation.json) was used during checkpoint selection. Lower errors are better. Human move matching is one diagnostic. The two matches measure the combined update and cannot isolate the contribution of self-play.

## Match protocol and limitations

- Both [matches](../../tools/treeMatch.js) use the same 50 distinct opening positions, ten from each ECO letter, with colors reversed. The opening list was set before the matches. Both models receive 90 simulations per move without a time cutoff. Stockfish.js 19.0.2 Lite single-threaded uses its native 1320 setting, 4,500 nodes per turn and a 16 MiB hash. Training, browser lessons and local adjustments are disabled.
- All 200 games ended under the game rules. No result was imputed or truncated. An [independent replay](../../tools/treeReport.py) verifies each opening, color, final position and result with python-chess. An interrupted earlier experiment lost its temporary records. Both reported matches were rerun from scratch. Earlier results are excluded.
- Estimate strength as `1320 + 400 log10(p / (1 − p))`, with `p = (wins + draws / 2) / 100`. Resample 50 opening pairs with replacement 50,000 times using the same indices for both models. Calculate both Elo estimates and their difference each time. Report the 2.5th and 97.5th percentiles. The interval measures sampling uncertainty across this opening pool. It does not cover calibration error in the Stockfish preset.
- These ratings apply to the tested search budget and opponent. Stockfish’s limited-strength choices vary. The interactive Arena uses a shorter opening list, a time limit, a move cap and a different interval calculation. A live series can produce different results.
