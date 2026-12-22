import tempfile, subprocess, json, zstandard, base64
from pathlib import Path

with tempfile.TemporaryDirectory() as d:
    exe = Path(d) / "bishops"
    subprocess.run(
        ["g++", "-std=c++17", "-O3", "tools/v34/bishops.cpp", "-o", exe], check=True
    )
    b = subprocess.check_output([exe])
    print(len(b), max(set(b) - {255}) - 1)
    assert len(b) == 2097152
    data = zstandard.ZstdCompressor(level=15).compress(b)
    Path("src/bishops.json").write_text(
        json.dumps(dict(data=base64.b64encode(data).decode())) + "\n"
    )
