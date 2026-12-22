# UCI engines

After [Python setup](../docs/SETUP.md#6-optional-python-and-notebook-setup), choose one command and run it from the repository root.

| Engine | Command |
|---|---|
| Material baseline | `python -m chess_uci_adapter --strategy material` |
| Reproducible random play | `python -m chess_uci_adapter --strategy random --seed 42` |
| Jonathan’s shipped neural policy | `python -m chess_ml_baseline uci --checkpoint models/jonathan.pt` |

The engine waits for input. Enter one line at a time. Wait for `uciok` after `uci`, then `readyok` after `isready`.

```text
uci
isready
position startpos
go movetime 500
```

Wait for a line beginning with `bestmove`. Then type `quit`. The neural strategy scores legal moves directly. Browser lessons, Elo controls and Stockfish assistance are separate.

## Connect a desktop GUI

Choose **UCI** as the protocol. Set the engine executable to the full path of `.venv/Scripts/python.exe` on Windows or `.venv/bin/python` on macOS or Linux. Set the working directory to the repository root. Use `-m chess_ml_baseline uci --checkpoint models/jonathan.pt` as arguments. If the GUI has no working-directory field, give the absolute path to the checkpoint in quotes. Restart the engine after changing weights.

[Project guide](../README.md) · [Credits](../docs/CREDITS.md)
