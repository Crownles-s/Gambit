"""Record CPU predictions to check the JavaScript implementation against PyTorch."""
import json
from pathlib import Path

import chess
from chess_ml_baseline.model import ModelPlayer, load_policy

player = ModelPlayer(load_policy(Path("models/jonathan.pt")))
fixtures = []
for line in ("", "e2e4", "e2e4 c7c5 g1f3 d7d6", "e2e4 a7a6 e4e5 d7d5"):
    board = chess.Board()
    for move in line.split():
        board.push_uci(move)
    scores = player.rank_moves(board, tuple(board.legal_moves))
    fixtures.append([line.split(), {move.uci(): score for move, score in scores}])

Path("tests/torch.json").write_text(json.dumps(fixtures, indent=2) + "\n", encoding="utf-8")
