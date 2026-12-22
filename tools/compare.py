"""Paired direct-policy matches, with a common mate-in-one override."""
import json
from pathlib import Path
import chess
import chess.pgn
import torch
from chess_ml_baseline.model import ModelPlayer, load_policy

OPENINGS = [
    "e4 e5", "d4 d5", "c4 e5", "Nf3 d5", "e4 c5 Nf3 d6", "e4 c6 d4 d5",
    "e4 e6 d4 d5", "e4 d5", "d4 Nf6 c4 g6", "d4 Nf6 c4 e6", "d4 d5 c4 e6",
    "d4 d5 c4 c6", "e4 e5 Nf3 Nc6 Bb5", "e4 e5 Nf3 Nc6 Bc4",
    "c4 c5", "e4 d6 d4 Nf6",
]


def play(line, color, players):
    board = chess.Board()
    for token in line.split():
        board.push_san(token)
    for _ in range(160):
        if board.is_game_over(claim_draw=True):
            break
        moves = tuple(board.legal_moves)
        for move in moves:
            if not board.gives_check(move):
                continue
            board.push(move)
            mate = board.is_checkmate()
            board.pop()
            if mate:
                break
        else:
            move = players[int(board.turn == color)](board, moves)
        board.push(move)
    record = chess.pgn.Game.from_board(board)
    winner = board.outcome(claim_draw=True)
    record.headers["Result"] = board.result(claim_draw=True)
    record.headers["Event"] = "Gambit policy comparison"
    for name, side in (("White", chess.WHITE), ("Black", chess.BLACK)):
        record.headers[name] = "Spatial" if side == color else "Historical"
    return str(record), ("capped" if not winner else "draw" if winner.winner is None
                         else "won" if winner.winner == color else "lost")


if __name__ == "__main__":
    torch.set_num_threads(1)
    players = [ModelPlayer(load_policy(Path('models') / f'{name}.pt'))
               for name in ("historical", "jonathan")]
    counts = dict(won=0, lost=0, draw=0, capped=0)
    with Path("runs/comparison.pgn").open("w") as out:
        for line in OPENINGS:
            for color in (chess.WHITE, chess.BLACK):
                game, result = play(line, color, players)
                counts[result] += 1
                print(game, file=out, end="\n\n")
    print(json.dumps(counts))
