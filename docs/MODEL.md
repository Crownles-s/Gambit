# Jonathan

Jonathan ranks moves with a PyTorch convolutional policy trained on historical chess games. The browser implements the forward pass using typed arrays. It evaluates only legal rows in the final linear layer. The 20,480 labels use a fixed source, destination and promotion mapping. Each board has 18 feature planes for pieces, side to move, castling rights and the en passant target.

## Shipped checkpoint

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

## Move selection

All modes take an immediate mating move when available. Gentle follows the policy’s highest legal score. Classic and Deep use iterative alpha-beta search to examine up to two or three half-moves, respectively. They combine material and positional values with a bounded preference for the model’s suggestions. If time expires, the bot uses the last completed depth. A web worker keeps the interface responsive. The board reports search-only fallback if the model fails to load.

The browser benchmark plays two openings with colors reversed against a capture-first baseline. A 150 ms search budget keeps this check short. Its three tactical checks cover two mates and promotion. The measurements vary with hardware.

[Benchmark report](benchmark.json) · [Recorded games](benchmark.pgn)
