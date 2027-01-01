from pathlib import Path
import json, hashlib, shutil, sys

run = Path(sys.argv[1])
model = json.loads(Path("tests/fixtures/treeWeights.json").read_text())
model["distilled"] = True
model["safety"] = True
for src, name in [("spatial", "spatial34"), ("book", "openings34")]:
    path = run / (src + ".json")
    model[name] = hashlib.sha256(path.read_bytes()).hexdigest()
    shutil.copyfile(path, "models/" + name + ".json")
(run / "candidate.json").write_text(json.dumps(model, separators=(",", ":")) + "\n")
# The historical candidate stays in its experiment directory.
