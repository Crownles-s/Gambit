from pathlib import Path
import sys, chess, json
from collections import Counter, defaultdict
from functools import lru_cache

run = Path(sys.argv[1])
counts = Counter()
long = Counter()
for line in (run / "lines.txt").open():
    *moves, result = line.split()
    counts[tuple(moves[:4])] += 1
    # Sample later replies on popular lines, with double weight for wins.
    for k in (4, 6, 8):
        long[tuple(moves[:k])] += 1 + int(result == "0-1")
assert sum(counts.values()) == 1000000


@lru_cache(50000)
def position(line):
    if not line:
        return chess.Board()
    b = position(line[:-1]).copy(stack=False)
    b.push_san(line[-1])
    return b


book = defaultdict(Counter)


def add(line, n):
    b = position(line[:-1])
    m = b.parse_san(line[-1]).uci()
    key = (
        b.board_fen()
        + " "
        + ("w" if b.turn else "b")
        + " "
        + b.castling_xfen()
        + " "
        + b.fen().split()[3]
    )
    book[key][m] += n


for line, n in long.most_common(11000):
    if n >= 12:
        add(line, n)
with (run / "human.jsonl").open("w") as out:
    for line, n in counts.items():
        b = position(line[:-1])
        print(json.dumps([b.fen(), b.parse_san(line[-1]).uci(), n]), file=out)
        for k in [1, 2, 3]:
            add(line[:k], n)
        if n < 12:
            add(line, n)
data = {k: dict(v.most_common(6)) for k, v in book.items() if v.total() >= 80}
(run / "book.json").write_text(json.dumps(data, separators=(",", ":")) + "\n")
print(len(data), len(counts))
