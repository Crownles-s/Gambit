"""Run from the repository root with Node and CPU PyTorch installed."""
from copy import deepcopy
import json
from pathlib import Path
import subprocess

import torch
from torch import nn

torch.manual_seed(7007)
torch.set_num_threads(4)
width = 512
rows = {"train": [], "validation": [], "test": []}
stream = subprocess.check_output(["node", "tools/positions70.js"])
for line in stream.splitlines():
    split, active, context, cp = json.loads(line)
    rows[split].append((active, context, cp))


def tensors(samples):
    x = torch.zeros(len(samples), 768)
    for i, (pieces, _, _) in enumerate(samples):
        x[i, pieces] = 1
    ctx = torch.tensor([r[1] for r in samples], dtype=torch.float32)
    y = torch.tanh(torch.tensor([r[2] for r in samples]) / 400)
    return x, ctx, y


class Jonathan(nn.Module):
    def __init__(self):
        super().__init__()
        self.features = nn.Linear(768, width)
        self.head = nn.Linear(width, 1, bias=False)
        self.context = nn.Parameter(torch.tensor([.25, 0., 0., 0., 0., 0., 0.]))

    def forward(self, x, ctx):
        activation = self.features(x).clamp(0, 1).square()
        return torch.tanh(self.head(activation).flatten() + ctx @ self.context)


x, ctx, y = tensors(rows["train"])
vx, vc, vy = tensors(rows["validation"])
model = Jonathan()
optimizer = torch.optim.AdamW(model.parameters(), lr=.002)
best = float("inf")
for epoch in range(12):
    for batch in torch.randperm(len(y)).split(512):
        loss = (model(x[batch], ctx[batch]) - y[batch]).square().mean()
        optimizer.zero_grad()
        loss.backward()
        optimizer.step()
    with torch.no_grad():
        metric = (model(vx, vc) - vy).square().mean().item()
        if metric < best:
            best = metric
            checkpoint = deepcopy(model.state_dict())
    print(epoch + 1, "validation MSE", round(metric, 6), flush=True)

model.load_state_dict(checkpoint)
with torch.no_grad():
    w = (model.features.weight.T * 4096).round()
    assert w.abs().max() <= 32767
    model.features.weight.copy_(w.T / 4096)
    tx, tc, ty = tensors(rows["test"])
    mse = (model(tx, tc) - ty).square().mean().item()
    print("Quantized held-out MSE", mse)
    assert mse < (torch.tanh(tc[:, 0] / 4) - ty).square().mean().item()
    net = dict(version=70, embedding=w.int().flatten().tolist(),
               bias=model.features.bias.tolist(), head=model.head.weight.flatten().tolist(),
               context=model.context.tolist(), samples={k: len(v) for k, v in rows.items()})
    Path("tests/fixtures/value70.json").write_text(json.dumps(net, separators=(",", ":")) + "\n")
