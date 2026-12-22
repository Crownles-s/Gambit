# Jonathan 3.2 training and match report

Jonathan 3.1 scored **139.5/500** and the 3.2 residual model scored **148.5/500** against five Stockfish 19 Lite settings. The estimated change was **+15.25 Elo** with a paired 95% interval of **-23.99 to +53.05**. The default MCTS network is **3.1**.

## Score by opponent

Each setting used the same 50 openings with colors reversed for 100 games. A win earns one point and a draw earns half.

| Stockfish setting | 3.1 points | 3.2 points | Change |
|---|---:|---:|---:|
| 1320 | 60.5 | 62 | +1.5 |
| 1400 | 58 | 54 | -4 |
| 1600 | 12.5 | 22 | +9.5 |
| 1800 | 6.5 | 5.5 | -1 |
| 2000 | 2 | 5 | +3 |
| **Total** | **139.5** | **148.5** | **+9** |

3.1 recorded 123 wins, 33 draws and 344 losses. 3.2 recorded 132 wins, 33 draws and 335 losses. The challenger improved at 3 of five settings. Promotion requires improvement at three or more settings and a paired interval entirely above zero. Saved browser choices remain in effect.

[3.1 games](before.pgn) · [3.2 games](challenger.pgn) · [Results and model hashes](results.json) · [Selected weights](champion.json) · [Repeat the run](../SETUP.md#12-repeat-the-32-experiment)

## How the model was trained

1. Start with [3.1](../../src/treeWeights.json). Play eight seeded branches of 1,250 games using 12 opening plies from January 2013 Lichess games. Each search uses four simulations with exploration for the first 24 new plies. Update from visits and outcomes, then average the eight networks. The run generated 703,330 new plies. White won 1,211 games, Black won 1,755 and 6,988 were drawn. Another 46 reached the 160-ply training cap and contributed policy updates only.
2. Select normal terminations from January through August 2015 Lichess rated archives, including bullet, blitz, rapid and classical. Require both players at 1700 or higher, 30–240 plies and a unique move-text hash. The [manifest](selection.json) records the archive interleaving and sample digest. The release selector reproduced the ordered sample byte for byte.
3. Reserve the last 10,000 games for validation. Sample decisions at 38% and 75% of each game where 2–64 legal moves exist. Fall back to the first decision when neither qualifies. Fit 497,361 decisions from 250,000 games. Games can share positions.
4. Add three residual layers to the 16-unit trunk. Optimize the played-move policy and game outcome together with AdamW for eight epochs. Choose epoch seven by validation objective. This run used CPU. The trainer also supports CUDA and MPS. Including earlier training, the candidate represents 280,000 rated games and 11,048 self-play games.

## Validation

The exported browser evaluator scored 19,873 positions. The same validation split selected the epoch. Matching a human move measures imitation, and a player may have made a mistake.

| Checkpoint | Played move ranked first | Policy cross-entropy | Value MSE |
|---|---:|---:|---:|
| 3.1 | 24.53% | 2.9240 | 0.7940 |
| After self-play | 19.48% | 5.2286 | 0.8985 |
| After residual training | 24.83% | 2.8363 | 0.7935 |

Self-play alone reduced prediction quality. The supervised stage recovered it. [Browser metrics](validation.json) · [PyTorch history](residual.metrics.json)

## Interpreting Elo

Both sides of the comparison used 40 MCTS simulations, the same spatial root policy, rook and queen tables, and a 3,000-node budget for Stockfish. The new pawn table was excluded from both matches. Each recorded game was replayed with python-chess to check the opening, color, legality, result and score.

The reported Elo change is the difference in 400 × log10(score fraction / (1 − score fraction)) across the same opponent mix. The paired bootstrap resamples 50 opening groups 50,000 times, keeping both colors, levels and models together. The settings share one engine and the openings were reused from 3.1. Limited-strength Stockfish varies between runs. Treat the estimate as specific to this setup. It cannot establish a human rating or predict results at higher search budgets.
