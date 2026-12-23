# Jonathan 4.9.1 · Training trial

**Decision — keep Jonathan 3.1.** The estimated change was **-57.99 Elo** with a paired 95% interval of **-98.74 to -16.10**. The candidate also regressed on both held-out loss measures. We removed its weights. The separate 4.5 experimental search option remains available and did not compete in this trial.

| Games | Wins | Draws | Losses | Points | Score | Elo relative to opponent |
|---|---:|---:|---:|---:|---:|---:|
| [3.1 baseline](before.pgn) | 118 | 70 | 312 | 153/500 | 30.6% | -142.26 |
| [Trained candidate](after.pgn) | 89 | 62 | 349 | 120/500 | 24.0% | -200.24 |

## What changed

Only the compact policy and value weights varied between the two arms. We froze the starting network before fitting. Training and part of the baseline run overlapped, with no exchange of game data. The first 96 baseline games used the original search implementation. The optimized implementation gave identical moves, visits, targets and features at all 250 test roots. It avoids replaying game history in the policy encoder and scores each search edge once per selection.

The trainer made three passes over 35,995 archived Stockfish examples and 1,536 additional labels from 4.5, with 20,398 extra updates on difficult choices. There were 128 seeded self-play rounds and 10,107 decisions. Of these rounds 54 ended in mate, 51 were draws and 23 reached the 120-ply limit. Capped rounds train the move policy without assigning a win or loss. No new human database was added. [Training traces](fit.json)

| Held-out test | Before | After |
|---|---:|---:|
| First choice matches Stockfish | 902/4,000 | 842/4,000 |
| Policy cross-entropy | 2.9648 | 3.2951 |
| Value mean squared error | 0.1372 | 0.1826 |

## Reading the result

Each arm played the same [250 distinct starting positions](fixtures.json) twice with reversed colors. Jonathan used eight MCTS simulations and the same spatial policy and offline rook and queen tables. Stockfish 19 Lite used UCI strength limiting at 1400, a 16 MiB hash and 500 nodes per move. Its move selection is randomized. Online probes, the player's lessons and human rating estimates were excluded. Python-chess independently replayed all 1,000 PGNs, checking the assigned opening, color, legal moves, length and terminal result.

The score fraction p counts a draw as half a point. Relative Elo equals 400 × log10(p / (1 − p)). We subtract baseline relative Elo from candidate relative Elo. The percentile interval resamples 250 whole openings 20,000 times. Each sampled opening keeps both colors and both model scores together. This describes uncertainty across these openings at this budget. It cannot establish human or site ratings. The historical five-setting estimate in the app fits the rating whose expected points match the earlier 500-game total. It uses a different search budget.

[Results and model fingerprints](results.json) · [Run the trial](../SETUP.md#16-repeat-the-491-trial)
