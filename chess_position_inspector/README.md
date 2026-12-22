# Position inspector

[Install the Python tools](../docs/SETUP.md#6-optional-python-and-notebook-setup) and run the commands below from the repository root. In Windows PowerShell, use `.\.venv\Scripts\python.exe` in place of `python` when the environment is inactive.

```sh
python -m chess_position_inspector --demo
python -m chess_position_inspector --sample castling
python -m chess_position_inspector --fen "7k/P7/8/8/8/8/8/7K w - - 0 1"
```

The demo assigns the highest score to an illegal promotion and selects the legal knight promotion `a7a8n`. The 8 × 8 × 18 tensor starts at a8. Twelve planes hold pieces. The other six represent the turn, four castling rights and the en passant target. The 20,480 scores cover origin, destination and five promotion slots. The mask keeps only legal moves.

For input and export options run `python -m chess_position_inspector --help`. [Dataset builder](../chess_dataset_builder/README.md) · [Credits](../docs/CREDITS.md)
