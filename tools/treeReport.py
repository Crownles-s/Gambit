"""Independently replay both matches and resample whole openings for uncertainty."""

from collections import Counter
from hashlib import sha256
import io
import json
from pathlib import Path
import sys

import chess
import chess.pgn
import numpy as np


def verify(folder, fixtures):
    games = []
    scores = []
    for n in range(100):
        entry = json.loads((folder / f"{n+1:03}.json").read_text(encoding="utf8"))
        pgn = entry["pgn"]
        game = chess.pgn.read_game(io.StringIO(pgn))
        assert game and not game.errors
        moves = list(game.mainline_moves())
        color = chess.WHITE if n % 2 == 0 else chess.BLACK
        assert game.headers["White" if color else "Black"] == "Jonathan MCTS"
        assert entry["round"] == n + 1 and len(moves) == entry["plies"]
        eco, name, opening = fixtures[n // 2]
        assert game.headers["ECO"] == eco and game.headers["Opening"] == name
        start = list(chess.pgn.read_game(io.StringIO(opening)).mainline_moves())
        assert moves[: len(start)] == start
        board = game.end().board()
        assert board.is_game_over() or board.is_repetition(3) or board.is_fifty_moves()
        winner = not board.turn if board.is_checkmate() else None
        result = "1/2-1/2" if winner is None else "1-0" if winner else "0-1"
        assert game.headers["Result"] == entry["result"] == result
        score = 0.5 if winner is None else float(color == winner)
        assert score == entry["score"]
        scores.append(score)
        games.append(pgn)
    return np.asarray(scores).reshape(50, 2), "\n\n".join(games) + "\n"


def elo(p):
    return 1320 + 400 * np.log10(p / (1 - p))


def interval(v):
    return np.round(np.percentile(v, [2.5, 97.5]), 2).tolist()


if __name__ == "__main__":
    run, output = map(Path, sys.argv[1:3])
    output.mkdir(exist_ok=True, parents=True)
    fixtures = json.loads(Path("docs/mcts/fixtures.json").read_text(encoding="utf8"))
    assert len(fixtures) == 50
    draws = np.random.default_rng(813).integers(0, 50, (50000, 50))
    bootstrap, pairs, stats = {}, {}, {}
    for stage in ["before", "after"]:
        a, pgn = verify(run / stage, fixtures)
        (output / (stage + ".pgn")).write_text(pgn, encoding="utf-8")
        pairs[stage] = a.mean(axis=1)
        bootstrap[stage] = elo(pairs[stage][draws].mean(axis=1))
        stats[stage] = dict(
            wins=int((a == 1).sum()),
            draws=int((a == 0.5).sum()),
            losses=int((a == 0).sum()),
            white=float(a[:, 0].sum()),
            black=float(a[:, 1].sum()),
            points=float(a.sum()),
            elo=round(float(elo(a.mean())), 2),
            interval=interval(bootstrap[stage]),
            sha256=sha256((run / (stage + ".json")).read_bytes()).hexdigest(),
        )
    delta = pairs["after"] - pairs["before"]
    stats["change"] = dict(
        elo=round(float(elo(pairs["after"].mean()) - elo(pairs["before"].mean())), 2),
        interval=interval(bootstrap["after"] - bootstrap["before"]),
        better=int((delta > 0).sum()),
        tied=int((delta == 0).sum()),
        worse=int((delta < 0).sum()),
    )
    stats["selfplay"] = {"games": 0, "plies": 0, "outcomes": Counter()}
    for i in range(8):
        for row in (run / f"trace-{i}.jsonl").read_text().splitlines():
            game = json.loads(row)
            stats["selfplay"]["games"] += 1
            stats["selfplay"]["plies"] += len(game["moves"])
            stats["selfplay"]["outcomes"][game["outcome"]] += 1
    assert stats["selfplay"]["games"] == 1024
    text = json.dumps(stats, indent=2) + "\n"
    print(text)
    (output / "results.json").write_text(text)
