# Dataset builder

Complete the [Python setup](../docs/SETUP.md#6-optional-python-and-notebook-setup). From the repository root use a **new output directory** for each run.

```sh
python -m chess_dataset_builder --input chess_ml_baseline/demo.pgn --output runs/first-data --format both --validation-percent 20
```

The supplied file has 20 illustrative games. The deterministic game split yields 18 training games with 149 labeled positions and two validation games with 16 positions. Check `runs/first-data/manifest.json`, the train and validation NPZ shards and the two JSONL files. Keep the manifest with the shards.

For your own data, use a UTF-8 PGN or Zstandard PGN. Replace the example path with an existing file. This command accepts at most 1,000 games.

```sh
python -m chess_dataset_builder --input data/games.pgn.zst --output runs/my-data --format npz --max-games 1000
```

Use `--help` to inspect Elo, clock and shard controls. If a split is empty, loosen the filters or use more games. The [teaching model](../chess_ml_baseline/README.md) needs NPZ output for both splits. The production spatial trainer uses a [different corpus format](../docs/SETUP.md#8-train-on-lichess-games). [Credits](../docs/CREDITS.md)
