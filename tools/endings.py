"""Generate three offline tables. Run from the repo root with a C++17 compiler."""
import base64
import json
from pathlib import Path
import subprocess
import tempfile

import zstandard

with tempfile.TemporaryDirectory() as tmp:
    exe = Path(tmp) / "retro.exe"
    subprocess.run(["g++", "-std=c++17", "-O3", "tools/endings.cpp", "-o", exe], check=True)
    raw = subprocess.check_output([exe])
    assert len(raw) == 3*524288
    for i in [0, 524288, 1048576]:
        print("Max plies", max(set(raw[i:i+524288]) - {255})-1)
    compressed = zstandard.ZstdCompressor(level=15).compress(raw)
    Path("src/endingData.json").write_text(json.dumps({"data":base64.b64encode(compressed).decode()})+"\n")
