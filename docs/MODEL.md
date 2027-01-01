# Jonathan

## 8.0 neural fusion

The 1,024-wide NNUE and 128-channel CNN train jointly on 10 million
positions from the [Lichess CC0 evaluation archive](https://database.lichess.org/#evals).
Win, draw and loss targets are estimates derived from evaluations, not
observed results. A separate 50,000 positions train the position-dependent
weights for the NNUE, classical and secondary evaluators. Play runs locally.

To retrain, use Node with Zstandard support, NumPy and CUDA PyTorch 2.10.
The downloader checks the pinned archive version. Intermediate data stays
in the ignored data/j80 directory. Training replaces the checked-in weights.

```sh
node tools/fetch80.js 108
node --max-old-space-size=4096 tools/positions80.js
python tools/train80.py --batch 8192 --epochs 3
node tools/features80.js
python tools/fusion80.py
node --max-old-space-size=4096 tools/positions80.js --audit
node tools/audit80.js
```

## 4.9.1 validation

[Matched trial, training traces and PGNs](v491/README.md) cover 500 games per arm. Jonathan 6.5 uses a 256-unit NNUE, a 64-channel CNN with four grouped residual layers, a joint move policy and a win/draw/loss head. Run `node tools/train65.js` to reproduce the weights from the local teacher and opening archives and the 6.0 checkpoint. File mirroring applies only to positions without castling rights. The trainer excludes held-out positions and their eligible mirrors. Self-play trains the online heads, keeps validation positions separate by position key and replays up to eight verified lessons per update.

Jonathan 6.0 combines a 128-unit incremental evaluator with a 32-channel convolutional move policy. Both branches train on the same archive using `node tools/train60.js`. Their shared weights stay fixed during play. Local training adjusts the existing policy and value heads using the combined predictions.

Jonathan 5.6 adds a frozen 24-unit piece-square value branch to the online value head. Train it with `node tools/train56.js` using the local teacher archive. The last 4,000 positions are reserved for validation and excluded from fitting by position key. Jonathan 5.3 uses the 5.0 weights and checks the top four MCTS moves with a bounded alpha-beta search. Self-play compares two learning rates against the current model on held-out positions. Jonathan 5.9.2 adds deeper search in narrow positions and reuses fixed neural evaluations between moves. After validation, a self-play candidate faces the current model in four short games. A losing record blocks the update. Unfinished games count toward neither side. Jonathan defaults to 6.5 and keeps 6.0, 5.9.2, 5.7, 5.6, 5.3, 5.0, 4.5 and the compact 3.1 network available for existing players. The optional training command replaces the compact network only after two passed comparisons. Player-created training and one rollback stay local. For pre-4.9.1 experiments, recover older checkpoints from the v4.9.0 tag as explained in [setup](SETUP.md).

## Current release

Gambit 4.9.4 ships the v1.5 spatial policy in `models/jonathan.pt` and its browser export in `public/policy.bin`. The network scores legal moves. Your choice of [play mode](#during-play) determines how search, local lessons and engine advice affect the final move. The notebook trains a separate teaching model.

In the [32 paired games](duel-15.pgn), v1.5 recorded 13 wins, 11 losses and eight draws against v1.4. This small sample does not establish an Elo gain. See the [player’s guide](PLAY.md), [training setup](SETUP.md#9-automatic-neural-training) and [sources](CREDITS.md).

### Search and distillation in 3.3–3.4

The student combines the 3.1 checkpoint with a [spatial policy and value network](../models/spatial34.json) and [opening preferences](../models/openings34.json). [Read the experiment report](distill/README.md) or [repeat the training](SETUP.md#13-reproduce-34-on-your-own-computer).

The per-search transposition table caches up to 2,048 nonterminal expansions. Draw checks precede lookups. Edges retain independent visit counts. During duels one to three workers search with slightly different root priors and combine move rankings. The time limit depends on remaining time, increment, legal move count, check and game phase. A clock is a soft deadline. Worker startup and a final simulation can add latency.

The 3.4 student searches captures, promotions and check evasions to three plies with a 36-node budget per quiescence call. It adjusts the first reply value and checks forcing candidates again before choosing a move. Interactive self-play adjusts the small MCTS network. The convolutional network stays frozen until you run the offline trainer.

The new bishop table canonicalizes the strong king by reflecting ranks and files. It handles two bishops on opposite square colors belonging to the same player against a bare king. A capture leaves a draw. Its longest forced mate takes 38 plies.

The 3.2 candidate (Git tag v4.5.0) adds three residual layers, each 16 units wide. Each adds half its tanh output to the previous activation. PyTorch fits all layers. Local self-play updates only the two output heads on this model. See the [training and promotion report](residual/README.md) and [rerun instructions](SETUP.md#12-repeat-the-32-experiment).

The [3.1 network](../src/treeWeights.json) continues the 3.0 network (Git tag v4.5.0) with 30,000 rated games and 1,024 additional self-play games. [Match results and limits](mcts/README.md) · [Full reproduction instructions](SETUP.md#11-repeat-the-31-training-and-matches). The spatial model and Stockfish workers are unchanged.

## Experimental tree search

The separate [MCTS network](../src/tree.js) has 16 board inputs, a 16-unit tanh hidden layer, a scalar value head and a policy head that scores legal moves from 15 move features. The search expands legal positions, selects edges with a policy prior and visit bonus, backs up values with alternating signs and plays the most visited move. Immediate mates take priority. During play, the existing spatial policy contributes at the root. MCTS duels budget up to 220 simulations or 1.6 seconds. Arena uses 90 or 400 ms. Actual throughput varies by device.

The 3.0 weights (Git tag v4.5.0) started from 3,414 positions in the first 36 [Stockfish self-play records](selfplay.jsonl), with six supervised passes. The subsequent 24 self-play games used 12 simulations per move, with 5 White wins, 8 Black wins and 11 draws. These are training outcomes. They do not establish an Elo improvement. [Training instructions](SETUP.md#10-experimental-model-and-endgame-data)

Browser reinforcement learning uses 16 simulations per move from the initial board. The first 32 plies sample from an exploratory visit distribution. Training targets are visit proportions for the policy and final win, draw or loss from the mover’s perspective for the value head. After 160 plies an unresolved game updates only the policy objective. One gradient pass runs after a game. The updated model is shared locally. Use the vault before training since an update can weaken play.

**Adaptive** uses the same search for up to 100 simulations or 800 ms with Stockfish Lite tactical checks. It learns per-player capture and check frequencies and up to 256 frequent replies within the first 16 played plies of finished duels. It biases development or forcing moves at the root and raises the prior for replies you have played before. Prepared opening moves are excluded.

## Paired Elo benchmark

Each pair independently samples one of twelve starting lines with replacement, then reverses colors. Training and exact-position lessons are disabled. The same engine instance starts each game with a new-game command. The score for a completed pair is the average of its two outcomes, counting a win as 1 and a draw as 0.5. Capped pairs are excluded. This can bias the sample toward decisive games.

For `n` completed pairs and mean score `p`, the fixed-sample 95% Hoeffding bounds are `p ± sqrt(log(40) / (2n))`, clipped to [0,1]. The display maps scores to the opponent preset plus `400 log10(p / (1-p))`. Zero and one have unbounded Elo endpoints. Results assume independent pairs and apply to this opening pool, engine preset and search budget. They do not calibrate the preset or establish an official rating.

## Offline endgames

The [retrograde generator](../tools/endings.cpp) enumerates positions with two kings and a pawn, rook or queen, without castling rights. Mate seeds the slider tables. The pawn table works back from winning queen or rook promotions. It measures plies to the next winning pawn push, which resets the halfmove clock. Black pawns use the reflected position. The winning side minimizes distance and the defender maximizes it or escapes to a draw. The [probe](../src/endings.js) accounts for the half-move clock and immediate threefold repetition. Hints and Classic, Adaptive, Deep and MCTS duels use the table when available. Gentle and Elo preserve their chosen difficulty. Unsupported endings use normal search.

## Version 1.5

Jonathan continued training from the v1.4 weights on 451,226 sampled positions from 14,783 additional games in the April–June 2013 Lichess rated archives. Across both runs, 21,639 human games contributed to training. Each round removes duplicate sampled positions within that round. Positions can recur across rounds.

July supplied 25,110 validation positions and 25,411 separate test positions. Both players needed a rating of 1,800 or above. The best validation loss came from epoch 4 of four.

| July test | v1.4 | v1.5 |
|---|---:|---:|
| Top 1 | 36.98% | 38.58% |
| Top 5 | 74.55% | 76.55% |
| Cross-entropy | 2.1237 | 2.0608 |

[Training metrics](metrics-15.json) · [Manifest](lichess-15.json) · [Paired games](duel-15.pgn). These tests measure the neural policy. Stockfish in Deep is unchanged.

To reproduce, follow section 8 of the setup guide with months 04, 05 and 06 for training and month 07 for holdout. Use `--cap 6500 --workers 5` for corpus preparation, then `--base models/v1.4.pt --epochs 4 --threads 3` for the spatial trainer. See section 9 for the automatic workflow.

## Version 1.4

Gentle and Classic use a PyTorch convolutional network trained on [Lichess rated games](https://database.lichess.org/). The browser runs the same weights locally. Deep uses its own Stockfish neural evaluation and search.

The new model inherited two convolutional layers from the earlier historical and self-play model. Training updated both of them together with a third convolution and a shared scoring network. Black positions are reflected vertically and colors exchanged so both sides use the same point of view. The model looks at the source and destination squares, threats, defense, pawn attacks, promotion and move geometry. It produces a score for each legal move. This lets the same weights handle moves on different squares. It also brings the web weights down from 2,854,276 to 39,752 bytes. The browser still fits bounded local adjustments from saved engine lessons.

### Training records

| Split | Source | Games | Distinct positions |
|---|---|---:|---:|
| Training | January and February 2013 | 6,856 | 209,226 |
| Validation | First part of March sample | 866 | 26,059 |
| Test | Second part of March sample | 867 | 26,164 |

Both players had a recorded rating of at least 1,800. Games required normal termination and 30 to 400 half-moves. The loader accepts rated classical, rapid and blitz, drops duplicate move sequences and samples up to 36 decisions per game. Positions with a single legal move or over 96 candidates are skipped. Board keys deduplicate transpositions after orienting the board, including across the three splits. The March archive was capped at the first 1,800 games matching the header filters. Neither user names nor individual Lichess games are bundled.

Training ran for six epochs using AdamW, an initial learning rate of 0.003, cosine decay to 0.0004, batches of 512 and seed 42. Epoch six had the lowest validation loss. We evaluated that checkpoint on the test split after selection.

| March test metric | Previous | New |
|---|---:|---:|
| Recorded move ranked first | 11.19% | 37.23% |
| Recorded move in first five | 35.71% | 74.44% |
| Legal-move cross-entropy | 3.509 | 2.127 |

These measures compare predictions with human choices among legal moves. The old model’s metrics average both color orientations of each position. The new model gives equivalent scores under that reflection. The historical table below used a different metric over all score slots. Neither metric implies a particular Elo. The archive is from one era of online chess and the same players can appear in multiple splits. The earlier training sources can contain familiar lines.

### Head-to-head check

The new policy scored 30 wins, two draws and zero losses in 32 games. Each of 16 fixed opening lines was played twice, switching colors. The two models chose their highest-ranked legal move with an identical immediate mate check. Neither side used Stockfish, local memory or additional search. Games were capped at 160 further half-moves. None reached the cap. This small deterministic comparison tests the policies only. It cannot measure the strength of Deep or establish a rating.

[Game records](policy-duel.pgn) · [Comparison script](../tools/compare.py) · [Data manifest](lichess-manifest.json) · [Epoch and test metrics](spatial-metrics.json) · [Reproduction guide](SETUP.md#8-train-on-lichess-games)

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

For a historical comparison, download the linked PGN, decode its original bytes as ISO-8859-1 and save as UTF-8 under `data/alekhine.pgn`. Then use the project interpreter.

```sh
python -m chess_dataset_builder --input data/alekhine.pgn --format npz --max-games 400 --output runs/history
python -m chess_ml_baseline train --dataset runs/history --epochs 6 --threads 2 --batch-size 128 --output runs/historical-model
```

[Dataset manifest](dataset_manifest.json) · [Epoch metrics](metrics.json)

## Self-play refinement in v1.1.0

Stockfish 19 Lite played both colors from 48 seeded opening lines, using 1,500 search nodes per move and a 100 half-move cap. Unfinished games contribute move targets only. This is supervised imitation of engine self-play. The network learns a probability distribution over legal moves.

The first 36 games provided 3,379 unique positions. Six validation games supplied 497 positions and the final six test games supplied 476. Duplicate positions across those splits were removed, including transpositions. The historical corpus may contain overlapping openings.

Each update used 64 self-play examples or the remainder of an epoch, plus the same number of randomly sampled historical training positions at half weight. Adam used a learning rate of 0.0006. The second of six epochs had the lowest validation loss among candidates passing both accuracy checks. The original checkpoint remains in Git at tag `v1.0.1`. That candidate is archived at `v4.9.0:models/historical.pt` for transfer learning and comparison.

| Measure | Historical model | Refined model |
|---|---:|---:|
| Legal move cross-entropy on self-play test, lower is better | 4.158 | 3.570 |
| First prediction matched the teacher on the test set | 55/476 (11.55%) | 58/476 (12.18%) |
| Historical validation, top prediction across all labels | 9.57% | 10.27% |

Three additional correct predictions on six games are a small signal. These metrics cannot establish an Elo gain. For future runs, generate fresh games with another seed and compare paired matches before promoting weights.

[Self-play records](selfplay.jsonl) · [Epochs and test results](refinement.json)

Current data sharding and candidate selection may change the result of a rerun. To repeat the refinement exercise, use the historical training folder above. Retrieve the previous model without changing your working tree, then run the trainer on the included games.

```sh
python -c "import pathlib, subprocess; pathlib.Path('runs/base.pt').write_bytes(subprocess.check_output(['git','show','v1.0.1:models/jonathan.pt']))"
python -m chess_ml_baseline.refine --checkpoint runs/base.pt --games docs/selfplay.jsonl --replay runs/history --output runs/reproduced
```

## During play

- **Gentle** checks for immediate mate and exact corrections, then uses the highest-ranked legal policy move.
- **Classic** checks for mate and saved lessons. Its local search uses iterative deepening up to five plies within an 850 ms budget, with up to three extra tactical plies. A cache helps order moves. Stockfish Lite checks the proposed move with 18,000 nodes and, on disagreement, searches the proposed move with 12,000 nodes. It can override the choice for a 65-centipawn advantage or an improved mate outcome.
- **Deep** uses Stockfish 19 with strength limiting off. Choose 1–60 seconds or adaptive search from three to ten seconds. The hosted version can use up to ten threads with isolation enabled. The standalone file uses Lite. If engine loading fails, the local fallback searches up to seven plies with a 1,800 ms budget and up to three extra tactical plies.
- **Elo** mixes policy sampling and engine assistance. The Stockfish builds support 1320–3190 directly. Lower settings simulate mistakes. Max removes the strength limit and budgets 125,000 nodes. See [Arena settings](SETUP.md#arena-strength-and-teaching).

## What Jonathan remembers

**Self-play** runs one, five or 20 games, or continues until stopped. Stockfish Lite plays both colors at 8,000 nodes per move with a 100 half-move cap. Deep and self-play can save legal principal moves from depth four onward. For an ordinary lesson, deeper searches take priority, followed by full-engine results and then node count.

Each player can keep 2,048 local positions. Gentle and Classic rebuild a small neural adjustment from the most recent 96 lessons. Each example applies a gradient step using normalized 32-dimensional features and the legal-move softmax. Each score adjustment is bounded to ±0.75 logit.

**Database** samples a position per eligible game. **Arena** can teach on every Jonathan turn. A separate unrestricted Lite teacher searches 16,000 nodes and checks a different Jonathan move with another 11,000 nodes. Position lessons can save immediately. Arena commits neural updates at game end unless a paused import holds the checkpoint. The Forge stores its adjustments in IndexedDB and shares them across local players on the same origin. The packaged weights stay unchanged. [How to back up each layer](PLAY.md#what-to-back-up)

## Checks

The [historical Classic benchmark](benchmark.json) covers the underlying two-ply selector before the new tactical check. It uses two openings with colors reversed, a capture-first opponent and a 150 ms search budget. [Recorded games](benchmark.pgn) vary with hardware. Its three tactical positions cover two mates and promotion. The [browser checks](../tools/check_browser.py) exercise actual Deep workers, including a queen sacrifice regression, mate, cancellation, reload and local learning.

## Analysis and Elo comparisons

The site uses full Stockfish 19 for review with up to three threads, falling back to Lite if initialization fails. The standalone file uses the bundled single-threaded Lite engine. The standard review budgets 36,000 nodes per initial search. Deeper review uses 140,000. When the played move differs from the engine’s first choice, a second search restricts the root to the played move. Both scores use the same starting position. Large disagreements and mating lines receive another pass with twice the budget. The report records evaluations from White’s perspective. **+1.20** favors White. **−M3** indicates a forced mate for Black in three moves.

After a duel the app reviews the moves after any automatic opening setup, saving Jonathan’s better alternatives when his played move loses at least one quality point. These correction records can supersede a stored bad choice. A correction resists replacement by an ordinary search up to two plies deeper. The store evicts ordinary records before corrected positions. Gentle can recall a correction directly and Classic also checks tactics. Deep performs a new search. Learning is local and does not modify the shipped PyTorch or Stockfish weights. Imported games never train the bot.

The loss scale maps a White score of `c` centipawns to `100 / (1 + exp(-c / 240))`. The loss is the decrease for the mover, floored at zero. A forced reply or engine first choice gets zero loss. Other moves use the restricted search or the terminal game result. Finite searches can disagree. Thresholds of 1, 3, 8 and 17 points separate Excellent, Good, Inaccuracy, Mistake and Blunder. Average loss excludes forced moves. The graph compresses large advantages using a hyperbolic tangent.

The additional symbols use Gambit’s own heuristic. Great requires the best move to outperform alternatives by at least 12 quality points and avoid a clearly losing position. Brilliant requires a best move offering material, a margin of at least three points and an evaluation no worse than −0.80 for the mover. The sacrifice detector checks immediate captures. Miss flags a lost winning opportunity that leaves a roughly balanced position. Recognized opening moves with low loss get Book. These labels are sensitive to search limits.

The performance ranges use the original Lite reference even with the deeper search settings. This limits comparability, especially in tactical games. For the Elo comparison, [the reference script](../tools/calibrate.py) sampled 192 positions from the included self-play records. Five Stockfish Lite presets each played a move at 3,500 nodes per position. The 12,000-node engine evaluated their choices. Mean losses from this run are available in [calibration.json](calibration.json). Running `python tools/calibrate.py` after installing the Python and npm dependencies generates a new sample of engine choices. Reduced-strength moves can vary. Check that the resulting means decrease with increasing preset strength before adopting a new reference.

The display interpolates between presets using mean loss outside known openings. It requires eight eligible decisions per player. Below 20 decisions, the displayed range extends 450 points on either side of the rounded estimate. At 20 or more, it extends 300. Extreme values use open-ended bands. These margins are design choices. The ranges describe resemblance to engine settings in one game and cannot establish a player’s FIDE or online rating. Short games, tactical difficulty and shallow engine searches can skew the result significantly.

## Search 4.4 and training 4.5

The 4.4 flag enables first-play urgency relative to the parent estimate, spatial priors for selected opponent replies, tactical move bonuses, a material blend below the first ply, and mean-value weighting in the final tactical ranking. The expansion cache separates halfmove counts. Mate in one ends the search after one root visit. The older networks keep their original search.

4.5 starts with the same search and refits the compact policy and value network. It excludes validation positions by piece placement, turn, castling and en passant. Training favors difficult teacher decisions with a second, lower-rate update when the target logit trails the maximum by more than 1.5 at depth seven or higher. The value target uses tanh of the teacher's centipawn score divided by 400. Spatial weights and opening book stay fixed.

See [the matched trials and checkpoint metrics](v45/README.md). Model selection remains manual for these exploratory trials.

## Local development after 5.6

Duel policy replay selects at most 96 stored positions. Repeated legal Stockfish corrections take priority, then single corrections, then ordinary lessons. Each position appears once. The Forge reports the number of distinct positions corrected more than once.

Neural self-play deduplicates positions within each game using the first four FEN fields and keeps the last observation. Every fifth distinct position is reserved for comparing the current and proposed policies. Only training rows update the policy and value heads. The comparison uses mean cross-entropy against search visit distributions, or a one-hot local tablebase target when available. A candidate must be valid and lower held-out loss by more than 0.0000001. The prior session model must be readable from rollback storage before replacing it. A game with fewer than five distinct positions cannot promote a model. Stop discards unfinished work.

The last self-play decision is shared locally. The Arena ledger summarizes up to 20 coached games per player. Forge replay scores use studied moves, while Arena MCTS scores use withheld positions. These are within-game diagnostics. Positions can recur across games and the checks do not establish Elo gains.

## Autopilot and position selection

Open **Forge → Neural self-play → Autopilot** to enable the offline Stockfish Lite teacher. The worker chooses up to four training and four held-out positions. It favors uncertain decisions. Once a phase has at least two disagreements, up to two teaching slots prioritize the phase with the highest smoothed disagreement rate, calculated as (misses + 1) / (samples + 2). The phase counts use training positions only. It skips forced moves and positions with seven or fewer pieces. Each search has 8,000 nodes and must reach depth four. A legal teacher choice replaces the training target once. The value target uses tanh of the side-to-move centipawn score divided by 400, or +1 and −1 for forced wins and losses. Teacher choices for held-out positions only score the candidate. Promotion requires lower held-out search loss and no increase in either Stockfish move loss or mean squared value error on the scored holdout. A missing teaching or evaluation sample blocks promotion. The checks are separate within a game, and similar positions may recur in later games.

Pause retains the current game in memory. Resume continues the same worker. Stop, reload or closing the Forge discards an unfinished game. Completed decisions remain in the shared training history, including the number of positions, losses, outcome and reason. The latest 50 decisions, Autopilot preference and most recent comparison travel with a full vault backup. An interrupted series offers Continue from the last completed game when the checkpoint still matches. The series counter stays on this device.

Arena lessons now record the largest observed centipawn loss for a retained correction, capped at 999, and flag mate errors separately. Replay priority adds one point per occurrence and one per pawn lost, with a ten-point bonus for a mate error. The counter for costly mistakes includes mate errors and losses of at least three pawns. The search discards moves it has shown allow immediate mate whenever alternatives exist, including when merging parallel worker votes.

See the [local 1,000-game comparison](local60/README.md) for the two bundled MCTS options and the limits of this evidence.
