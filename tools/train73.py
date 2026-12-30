"""Run with torch, numpy, onnx, onnxruntime. Supply the first 8 MiB of the CC0 Lichess puzzle archive."""
import json
from pathlib import Path
import subprocess
import sys
from copy import deepcopy
import hashlib

import torch
from torch import nn
import onnxruntime as ort

torch.manual_seed(7301)
torch.set_num_threads(5)
sample = Path(sys.argv[1])
data = {k: [] for k in ("train", "validation", "test", "tactics")}
raw = subprocess.check_output(["node", "tools/positions73.js", str(sample)])
for line in raw.splitlines():
    split, pieces, origin, dest = json.loads(line)
    data[split].append((pieces, origin, dest))
print({k: len(v) for k,v in data.items()}, flush=True)
assert len(data["tactics"]) > 30000


def tensors(rows):
    x = torch.zeros(len(rows), 768)
    for i, (pieces, _, _) in enumerate(rows):
        x[i, pieces] = 1
    y = torch.tensor([r[1:] for r in rows])
    return x.reshape(-1,12,8,8).contiguous(memory_format=torch.channels_last), y


class Policy(nn.Module):
    def __init__(self):
        super().__init__()
        self.stem = nn.Conv2d(12,96,3,padding=1)
        self.spatial = nn.Conv2d(96,96,3,padding=1,groups=96)
        self.gate = nn.Linear(96,96)
        self.head = nn.Conv2d(96,2,1)

    def forward(self, x):
        a = self.stem(x).relu()
        b = (a + self.spatial(a)).relu()
        gate = self.gate(b.mean((2,3))).sigmoid()
        return self.head(b * gate[:, :, None, None]).flatten(2)


model = Policy().to(memory_format=torch.channels_last)
vx, vy = tensors(data["validation"])
tx, ty = tensors(data["test"])


def loss(x, y):
    return nn.functional.cross_entropy(model(x).flatten(0,1), y.flatten())


def stage(version, rows, epochs, rate):
    x,y = tensors(rows)
    opt = torch.optim.AdamW(model.parameters(), lr=rate)
    best = float("inf")
    for epoch in range(epochs):
        for idx in torch.randperm(len(y)).split(512):
            opt.zero_grad()
            loss(x[idx], y[idx]).backward()
            opt.step()
        with torch.no_grad():
            metric = loss(vx,vy).item()
            print(version, epoch+1, "validation", metric, flush=True)
            if metric < best:
                best = metric
                checkpoint = deepcopy(model.state_dict())
    model.load_state_dict(checkpoint)
    model.eval()
    with torch.no_grad():
        print(version, "held out", loss(tx,ty).item(), flush=True)
        path = f"public/ort/policy{version}.onnx"
        torch.onnx.export(model, tx[:2], path, input_names=["board"], output_names=["policy"],
                          opset_version=17, dynamo=False, dynamic_axes={"board": {0:"batch"}, "policy": {0:"batch"}})
        session = ort.InferenceSession(path, providers=["CPUExecutionProvider"])
        result = session.run(None, {"board":tx[:8].numpy()})[0]
        torch.testing.assert_close(torch.tensor(result), model(tx[:8]), atol=2e-5, rtol=1e-5)
        net = {k: v.flatten().tolist() for k,v in model.state_dict().items()}
        net.update(version=version, samples=len(rows), validation=best,
                   fixture=[torch.where(tx[0].flatten())[0].tolist(),result[0].flatten().tolist()])
        if version == 73:
            net.update(puzzles=len(data["tactics"]), source="https://database.lichess.org/lichess_db_puzzle.csv.zst",
                       license="CC0-1.0", sha256=hashlib.sha256(sample.read_bytes()).hexdigest())
        Path(f"models/policy{version}.json").write_text(json.dumps(net,separators=(",",":"))+"\n")


stage(72, data["train"], 6, .006)
# Continue from 7.2, alternating general positions and tactical puzzles.
stage(73, data["train"] + data["tactics"], 3, .0015)
