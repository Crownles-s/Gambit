"""Compile all five CC0 Lichess tables into a position index."""
import csv
import json
from pathlib import Path
import sys

import chess

source = Path(sys.argv[1])
entries = []
for letter in "abcde":
    with (source / f"{letter}.tsv").open(encoding="utf-8") as file:
        for row in csv.DictReader(file, delimiter="\t"):
            board = chess.Board()
            for token in row["pgn"].split():
                if not token.endswith("."):
                    board.push_san(token)
            entries.append([board.epd(), row["eco"], row["name"], row["pgn"]])
Path("public/openings.json").write_text(json.dumps(entries, ensure_ascii=False, separators=(",", ":")),encoding="utf-8")
print(len(entries), "lines,",len({item[0] for item in entries}),"unique positions")
