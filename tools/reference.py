"""Record CPU predictions to check the JavaScript implementation against PyTorch."""
import json
from pathlib import Path

import chess
from chess_ml_baseline.model import ModelPlayer, load_policy

player = ModelPlayer(load_policy(Path("models/jonathan.pt")))
fixtures = []
for line in ("", "e2e4", "e2e4 c7c5 g1f3 d7d6", "e2e4 a7a6 e4e5 d7d5", "a2a3 e7e5 a3a4 e5e4 d2d4", "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1", "a2a4 h7h5 a4a5 h5h4 a5a6 h4h3 a6b7 h3g2"):
    board = chess.Board()
    for move in line.split():
        board.push_uci(move)
    scores = player.rank_moves(board, tuple(board.legal_moves))
    fixtures.append([line.split(), {move.uci(): score for move, score in scores}])

Path("tests/torch.json").write_text(json.dumps(fixtures, indent=2) + "\n", encoding="utf-8")
