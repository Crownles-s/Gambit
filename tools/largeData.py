"""Select 260k distinct higher-rated games. Save source order for repeatable splits."""

from pathlib import Path
import chess, json, re, zstandard, sys, io, time
from concurrent.futures import ProcessPoolExecutor
from hashlib import sha256


def records(path):
    with path.open("rb") as f:
        decoder = zstandard.ZstdDecompressor().decompressobj(read_across_frames=True)
        tail = b""
        while block := f.read(512 * 1024):
            chunks = (tail + decoder.decompress(block)).split(b'[Event "')
            tail = chunks.pop()
            for raw in chunks:
                if (
                    b'[Termination "Normal"]' not in raw
                    or not raw.startswith(
                        (
                            b"Rated Blitz",
                            b"Rated Classical",
                            b"Rated Bullet",
                            b"Rated Rapid",
                        )
                    )
                    or b"[FEN " in raw
                ):
                    continue
                ratings = re.findall(rb'(?:White|Black)Elo "(\d+)"', raw)
                if len(ratings) != 2 or min(map(int, ratings)) < 1700:
                    continue
                text = raw.split(b"\n\n", 1)[-1]
                line = re.sub(rb"\{[^}]*\}|\d+\.+|\$\d+", b" ", text).split()
                if not 31 <= len(line) <= 241 or line[-1] not in (
                    b"1-0",
                    b"0-1",
                    b"1/2-1/2",
                ):
                    continue
                yield sha256(b" ".join(line[:-1])).hexdigest(), b" ".join(line).decode(
                    "ascii"
                )


def select(folder, output):
    plan = json.loads(Path("docs/residual/selection.json").read_text())
    streams = {month: records(folder / (month + ".zst")) for month, _ in plan["order"]}
    seen = set()
    with output.open("x", encoding="ascii", newline="\n") as out:
        for month, count in plan["order"]:
            for _ in range(count):
                for key, line in streams[month]:
                    if key in seen:
                        continue
                    seen.add(key)
                    print(month, key, line, file=out)
                    break
                else:
                    raise ValueError(f"Missing records in {month}")
    if sha256(output.read_bytes()).hexdigest() != plan["sha256"]:
        raise ValueError("Input differs from release sample")


def parse(line):
    i, text = line
    month, key, *moves, result = text.split()
    board = chess.Board()
    points = []
    for j, san in enumerate(moves):
        m = board.parse_san(san.rstrip("!?"))
        if (
            j in (int(len(moves) * 0.38), int(len(moves) * 0.75))
            and 1 < board.legal_moves.count() <= 64
        ):
            points.append(
                [
                    i,
                    board.fen(),
                    m.uci(),
                    (
                        0
                        if result == "1/2-1/2"
                        else 1 if (result == "1-0") == board.turn else -1
                    ),
                ]
            )
        board.push(m)
        if len(points) == 2:
            break
    if not points:
        board = chess.Board()
        points.append(
            [
                i,
                board.fen(),
                board.parse_san(moves[0].rstrip("!?")).uci(),
                0 if result == "1/2-1/2" else 1 if result == "1-0" else -1,
            ]
        )
    return json.dumps(points)


if __name__ == "__main__":
    folder = Path(sys.argv[2])
    if sys.argv[1] == "select":
        select(Path(sys.argv[3]), folder / "games.txt")
    else:
        with ProcessPoolExecutor(5) as pool, (folder / "games.txt").open() as f:
            files = [(folder / f"points-{j}.jsonl").open("w") for j in range(8)]
            i = 0
            while i < 260000:
                batch = []
                while len(batch) < min(5000, 260000 - i):
                    pos = f.tell()
                    line = f.readline()
                    if not line.endswith("\n"):
                        f.seek(pos)
                        if "--live" not in sys.argv:
                            raise ValueError("Incomplete source")
                        time.sleep(2)
                        continue
                    batch.append((i + len(batch), line))
                for row in pool.map(parse, batch, chunksize=100):
                    print(row, file=files[i % 8])
                    i += 1
                for stream in files:
                    stream.flush()
                print(i, flush=True)
