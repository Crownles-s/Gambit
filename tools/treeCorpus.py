"""Extract distinct standard-rated Lichess move sequences for the MCTS experiment."""

from concurrent.futures import ProcessPoolExecutor
from collections import Counter
import chess, zstandard, json, re, sys


def games(path):
    headers = {}
    with zstandard.open(path, "rt", encoding="utf8") as f:
        for line in f:
            if line.startswith("["):
                k, _, v = line[1:].partition(' "')
                headers[k] = v.rstrip()[:-2]
            if not line.startswith("1. "):
                continue
            h, headers = headers, {}
            if h.get("Event") not in {
                "Rated Classical game",
                "Rated Rapid game",
                "Rated Blitz game",
            }:
                continue
            if h.get("Termination") != "Normal" or "FEN" in h:
                continue
            if any(
                not h.get(c + "Elo", "").isdigit() or int(h[c + "Elo"]) < 1500
                for c in ("White", "Black")
            ):
                continue
            yield line, h["Result"]


def parse(row):
    line, result = row
    text = re.sub(r"\{[^}]*\}|\d+\.+|\$\d+", " ", line).split()
    if (
        not 31 <= len(text) <= 241
        or text[-1] != result
        or result not in ("1-0", "0-1", "1/2-1/2")
    ):
        return
    board, moves = chess.Board(), []
    try:
        for san in text[:-1]:
            move = board.push_san(san.rstrip("!?"))
            if not move:
                return
            moves.append(move.uci())
    except ValueError:
        return
    return " ".join(moves), result


if __name__ == "__main__":
    seen, counts = set(), Counter()
    with (
        ProcessPoolExecutor(max_workers=int(sys.argv[3])) as pool,
        open(sys.argv[2], "x") as f,
    ):
        for row in pool.map(parse, games(sys.argv[1]), chunksize=96):
            if not row or row[0] in seen:
                continue
            seen.add(row[0])
            counts[row[1]] += 1
            print(json.dumps(row), file=f)
    print(len(seen), counts)
