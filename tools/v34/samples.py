"""Pack or restore the release inputs without extracting arbitrary paths."""

from pathlib import Path
from hashlib import sha256
import json, sys, zstandard

mode, root = sys.argv[1], Path(sys.argv[2])
names = [f"teacher-{i}.jsonl" for i in range(8)] + ["human.jsonl", "book.json"]
archive = Path("docs/distill/samples.zst")
if mode == "pack":
    files = {n: (root / n).read_text(encoding="utf8") for n in names}
    archive.write_bytes(
        zstandard.ZstdCompressor(level=14).compress(json.dumps(files).encode())
    )
elif mode == "restore":
    files = json.loads(zstandard.ZstdDecompressor().decompress(archive.read_bytes()))
    check = json.loads(Path("docs/distill/teacher.json").read_text())
    if (
        sha256("".join(files[n] for n in names[:8]).encode()).hexdigest()
        != check["teacherDigest"]
    ):
        raise ValueError("Teacher checksum mismatch")
    if (
        sha256(files["book.json"].encode()).hexdigest()
        != json.loads(Path("tests/fixtures/mcts-v4.5.json").read_text())["openings34"]
    ):
        raise ValueError("Book checksum mismatch")
    root.mkdir(parents=True, exist_ok=False)
    for name in names:
        (root / name).write_bytes(files[name].encode())
else:
    raise ValueError("Specify pack or restore")
