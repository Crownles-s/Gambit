"""Build an outcome-weighted opening model from rated Lichess archives."""

import re, sys, zstandard, json, chess, hashlib
from pathlib import Path
from collections import Counter, defaultdict
from functools import lru_cache

folder, run = map(Path, sys.argv[1:])
seen = set()
order = hashlib.sha256()
counts = Counter()


def records(path):
    with path.open("rb") as f:
        decoder = zstandard.ZstdDecompressor().decompressobj(read_across_frames=True)
        tail = b""
        while block := f.read(512 * 1024):
            rows = (tail + decoder.decompress(block)).split(b'[Event "')
            tail = rows.pop()
            for row in rows:
                if not row.startswith(b"Rated ") or b"[FEN " in row:
                    continue
                uid = row.partition(b"lichess.org/")[2][:8]
                if len(uid) != 8 or uid in seen:
                    continue
                result = row.partition(b'[Result "')[2].split(b'"', 1)[0]
                if result not in (b"1-0", b"0-1", b"1/2-1/2"):
                    continue
                text = row.partition(b"\n\n")[2][:400]
                moves = re.sub(rb"\{[^}]*\}|\d+\.+|\$\d+|[!?]", b" ", text).split()[:8]
                if len(moves) < 8 or moves[-1] in (b"1-0", b"0-1", b"1/2-1/2"):
                    continue
                yield uid, moves, result


with (run / "lines.txt").open("w") as f:
    plan = json.loads(Path("docs/distill/sources.json").read_text())
    for filename, limit in plan["counts"].items():
        path = folder / filename
        for uid, moves, result in records(path):
            seen.add(uid)
            order.update(uid)
            counts[path.name] += 1
            print((b" ".join(moves) + b" " + result).decode("ascii"), file=f)
            if counts[filename] == limit:
                break
        print(path, len(seen), flush=True)
        if len(seen) == 1000000:
            break
assert len(seen) == 1000000 and order.hexdigest() == plan["id_digest"]
(run / "sources.json").write_text(
    json.dumps(dict(counts=counts, id_digest=order.hexdigest()), indent=2) + "\n"
)
