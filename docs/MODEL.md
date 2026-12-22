# Jonathan

Jonathan ranks moves with a PyTorch convolutional policy trained on historical chess games. The browser implements the forward pass using typed arrays. It evaluates only legal rows in the final linear layer. The 20,480 labels use a fixed source, destination and promotion mapping. Each board has 18 feature planes for pieces, side to move, castling rights and the en passant target.

## Historical starting checkpoint

| Training detail | Value |
|---|---|
| Source | First 400 accepted games from the [Alexander Alekhine PGN collection](https://github.com/usefulmove/chessdb/blob/6254aa4763f72da19b2e22c145498dfd30fc64ef/AlexanderAlekhine.pgn) |
| Training | 361 games, 26,652 positions |
| Validation | 39 games, 2,852 positions |
| Optimizer | Adam, learning rate 0.003, batch size 128, seed 42 |
| Selected epoch | 6 of 6 |
| Validation top-1 / top-5 | 9.57% / 23.88% |

Validation accuracy measures whether the recorded move appeared among the model’s top predictions across all score slots. Opening positions can appear in multiple games. The small historical sample favors certain openings and players. Playing strength depends on the search settings and opponent. There is no calibrated Elo rating.

To reproduce the run, download the linked PGN, decode its original bytes as ISO-8859-1 and save as UTF-8 under `data/alekhine.pgn`. Then use the project interpreter.

```sh
python -m chess_dataset_builder --input data/alekhine.pgn --format npz --max-games 400 --output runs/history
python -m chess_ml_baseline train --dataset runs/history --epochs 6 --threads 2 --batch-size 128 --output runs/historical-model
```

[Dataset manifest](dataset_manifest.json) · [Epoch metrics](metrics.json)

## Self-play refinement in v1.1.0

Stockfish 19 Lite played both colors from 48 seeded opening lines, using 1,500 search nodes per move and a 100 half-move cap. Unfinished games contribute move targets only. This is supervised imitation of engine self-play. The network learns a probability distribution over legal moves.

The first 36 games provided 3,379 unique positions. Six validation games supplied 497 positions and the final six test games supplied 476. Duplicate positions across those splits were removed, including transpositions. The historical corpus may contain overlapping openings.

Each update used 64 self-play examples or the remainder of an epoch, plus the same number of randomly sampled historical training positions at half weight. Adam used a learning rate of 0.0006. The second of six epochs had the lowest validation loss among candidates passing both accuracy checks. The original checkpoint remains in Git at tag `v1.0.1`. The release uses the candidate for the PyTorch model and browser weights.

| Measure | Historical model | Refined model |
|---|---:|---:|
| Legal move cross-entropy on self-play test, lower is better | 4.158 | 3.570 |
| First prediction matched the teacher on the test set | 55/476 (11.55%) | 58/476 (12.18%) |
| Historical validation, top prediction across all labels | 9.57% | 10.27% |

Three additional correct predictions on six games are a small signal. These metrics cannot establish an Elo gain. For future runs, generate fresh games with another seed and compare paired matches before promoting weights.

[Self-play records](selfplay.jsonl) · [Epochs and test results](refinement.json)

To reproduce refinement, use the historical training folder above. Retrieve the previous model without changing your working tree, then run the trainer on the included games.

```sh
python -c "import pathlib, subprocess; pathlib.Path('runs/base.pt').write_bytes(subprocess.check_output(['git','show','v1.0.1:models/jonathan.pt']))"
python -m chess_ml_baseline.refine --checkpoint runs/base.pt --games docs/selfplay.jsonl --replay runs/history --output runs/reproduced
```

## During play

- **Deep** runs Stockfish 19 with its own pretrained neural evaluation, maximum skill and strength limiting off. It receives the game history and searches all legal moves. A remembered move is submitted first when available. Search always makes the final decision. A device with cross-origin isolation can use up to ten threads, leaving one logical CPU free on multi-core devices. The full build uses a search hash of up to 256 MB. Lite uses one thread and 16 MB of hash. The engine and browser need additional memory.
- **Gentle** uses the refined policy. **Classic** uses a legal exact-position memory hit when available, otherwise a two-ply alpha-beta search with a bounded policy preference. Both check for immediate mate first. Classic now runs an 18,000-node Stockfish Lite search. If the engine prefers a different move, it runs a 12,000-node search restricted to the proposed move. It switches when the alternative gains at least 65 centipawns or improves a mating outcome. The local policy remains playable if that check fails. If full Stockfish fails to load the site tries Lite, then a three-ply local fallback.
- **Train** runs one game with Stockfish Lite playing both sides, up to 100 half-moves at 8,000 nodes each. It uses a separate board. Deep and Train record legal moves matching a reported principal variation at depth four or more. Memory keys include piece locations, turn, castling, en passant and the half-move clock. They omit earlier repetition history, so Classic can repeat a line. Deep considers the actual move history.
- At the same key a deeper search wins. Ties favor the full engine, then more nodes. Depth is a heuristic for quality. The 2,048-position store removes older shallow searches first. Only engine choices are learned. A move someone plays against Jonathan never automatically becomes the target.
- For Gentle and Classic, a worker reconstructs a small adjustment to the final neural layer from the latest 96 saved positions whenever they change. One online gradient step per example uses the legal-move softmax and normalized 32-dimensional features. Each adjustment is limited to ±0.75 logit. The saved examples persist locally and clearing them restores the shipped network on the next move. This never rewrites Stockfish weights or the repository checkpoint.

## Checks

The [historical Classic benchmark](benchmark.json) covers the underlying two-ply selector before the new tactical check. It uses two openings with colors reversed, a capture-first opponent and a 150 ms search budget. [Recorded games](benchmark.pgn) vary with hardware. Its three tactical positions cover two mates and promotion. The [browser checks](../tools/check_browser.py) exercise actual Deep workers, including a queen sacrifice regression, mate, cancellation, reload and local learning.

## Analysis and Elo comparisons

The site uses full Stockfish 19 for review with up to three threads, falling back to Lite if initialization fails. The standalone file uses the bundled single-threaded Lite engine. The standard review budgets 36,000 nodes per initial search. Deeper review uses 140,000. When the played move differs from the engine’s first choice, a second search restricts the root to the played move. Both scores use the same starting position. Large disagreements and mating lines receive another pass with twice the budget. The report records evaluations from White’s perspective. **+1.20** favors White. **−M3** indicates a forced mate for Black in three moves.

After a duel the app reviews the moves after any automatic opening setup, saving Jonathan’s better alternatives when his played move loses at least one quality point. These correction records can supersede a stored bad choice. A correction resists replacement by an ordinary search up to two plies deeper. The store evicts ordinary records before corrected positions. Gentle can recall a correction directly and Classic also checks tactics. Deep performs a new search. Learning is local and does not modify the shipped PyTorch or Stockfish weights. Imported games never train the bot.

The loss scale maps a White score of `c` centipawns to `100 / (1 + exp(-c / 240))`. The loss is the decrease for the mover, floored at zero. A forced reply or engine first choice gets zero loss. Other moves use the restricted search or the terminal game result. Finite searches can disagree. Thresholds of 1, 3, 8 and 17 points separate Excellent, Good, Inaccuracy, Mistake and Blunder. Average loss excludes forced moves. The graph compresses large advantages using a hyperbolic tangent.

The additional symbols use Gambit’s own heuristic. Great requires the best move to outperform alternatives by at least 12 quality points and avoid a clearly losing position. Brilliant requires a best move offering material, a margin of at least three points and an evaluation no worse than −0.80 for the mover. The sacrifice detector checks immediate captures. Miss flags a lost winning opportunity that leaves a roughly balanced position. Recognized opening moves with low loss get Book. These labels are sensitive to search limits.

The performance ranges use the original Lite reference even with the deeper search settings. This limits comparability, especially in tactical games. For the Elo comparison, [the reference script](../tools/calibrate.py) sampled 192 positions from the included self-play records. Five Stockfish Lite presets each played a move at 3,500 nodes per position. The 12,000-node engine evaluated their choices. Mean losses from this run are available in [calibration.json](calibration.json). Running `python tools/calibrate.py` after installing the Python and npm dependencies generates a new sample of engine choices. Reduced-strength moves can vary. Check that the resulting means decrease with increasing preset strength before adopting a new reference.

The display interpolates between presets using mean loss outside known openings. It requires eight eligible decisions per player. Below 20 decisions, the displayed range extends 450 points on either side of the rounded estimate. At 20 or more, it extends 300. Extreme values use open-ended bands. These margins are design choices. The ranges describe resemblance to engine settings in one game and cannot establish a player’s FIDE or online rating. Short games, tactical difficulty and shallow engine searches can skew the result significantly.
