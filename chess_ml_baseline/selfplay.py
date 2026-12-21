"""Generate engine self-play examples from varied opening positions."""
import argparse
import json
import random
from pathlib import Path

import chess
import chess.engine
import chess.pgn
from io import StringIO


def generate(command, openings, output, games, plies, nodes, seed):
    lines = random.Random(seed).sample(json.loads(openings.read_text(encoding="utf8")), games)
    output.parent.mkdir(parents=True, exist_ok=True)
    with chess.engine.SimpleEngine.popen_uci(command) as engine, output.open("x", encoding="utf8") as out:
        for index, (_, eco, name, pgn) in enumerate(lines):
            game = chess.pgn.read_game(StringIO(pgn))
            board = game.end().board()
            start = board.fen()
            moves = []
            for _ in range(plies):
                if board.is_game_over(claim_draw=True):
                    break
                result = engine.play(board, chess.engine.Limit(nodes=nodes), game=index)
                moves.append(result.move.uci())
                board.push(result.move)
            row = dict(opening=name, eco=eco, start=start, moves=moves, nodes=nodes,
                       result=board.result(claim_draw=True), engine=engine.id["name"])
            print(json.dumps(row), file=out, flush=True)
            print(index + 1, name, len(moves), row["result"], flush=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--openings", type=Path, default=Path("public/openings.json"))
    p.add_argument("--output", type=Path, default=Path("runs/selfplay.jsonl"))
    p.add_argument("--games", type=int, default=48)
    p.add_argument("--plies", type=int, default=100)
    p.add_argument("--nodes", type=int, default=1500)
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--engine", help="Path to a native UCI engine")
    args = vars(p.parse_args())
    args["command"] = args.pop("engine") or ["node", "node_modules/stockfish/bin/stockfish-19-lite-single.js"]
    generate(**args)
