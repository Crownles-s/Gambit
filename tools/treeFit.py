"""Batch fit the 16-unit browser network. The validation split uses whole games."""

import sys
import json
from pathlib import Path
import numpy as np
import torch
import torch.nn.functional as F

root = Path(sys.argv[1])
torch.manual_seed(347)
torch.set_num_threads(3)
shards = sorted(root.glob("sample-*.bin"))
assert len(shards) == 8
rows = np.concatenate(
    [np.memmap(p, dtype="float32", mode="r").reshape(-1, 980) for p in shards]
)
indices = torch.from_numpy(rows[:, 0].copy()).long()
train = torch.where(indices < 30000)[0]
valid = torch.where(indices >= 30000)[0]
assert len(train) == 473817 and len(valid) == 21136
weights = json.loads((root / "before.json").read_text())
names = ["trunk", "policy", "value"]
trunk, policy, value = params = [
    torch.nn.Parameter(torch.tensor(weights[k], dtype=torch.float32)) for k in names
]
opt = torch.optim.AdamW(params, lr=0.004, weight_decay=0.01)
schedule = torch.optim.lr_scheduler.CosineAnnealingLR(opt, 8, eta_min=0.00035)
data = torch.from_numpy(rows)
ranks = torch.arange(64)


def loss(ids):
    batch = data.index_select(0, ids)
    hidden = torch.tanh(batch[:, 4:20] @ trunk.T)
    hidden = F.pad(hidden, (1, 0), value=1.0)
    moves = batch[:, 20:].reshape(-1, 64, 15)
    logits = torch.bmm(moves, (hidden @ policy.T).unsqueeze(-1)).squeeze(-1)
    logits.masked_fill_(ranks >= batch[:, 3:4], float("-inf"))
    labels = batch[:, 2].long()
    ce = F.cross_entropy(logits, labels, reduction="none")
    mse = (torch.tanh(hidden @ value) - batch[:, 1]).square()
    return (
        (ce * (1 + 0.35 * batch[:, 1]) + mse).mean(),
        ce.mean(),
        mse.mean(),
        (logits.argmax(1) == labels).float().mean(),
    )


@torch.no_grad()
def evaluate():
    total = torch.zeros(4)
    for part in valid.split(1024):
        total += torch.stack(loss(part)) * len(part)
    return dict(
        zip(
            ["objective", "policy_ce", "value_mse", "top1"],
            (total / len(valid)).tolist(),
        )
    )


stats = dict(
    train_games=len(indices[train].unique()),
    validation_games=len(indices[valid].unique()),
    train_positions=len(train),
    validation_positions=len(valid),
    initial=evaluate(),
    epochs=[],
)
print(stats)
best = float("inf")
for epoch in range(1, 9):
    for batch in train[torch.randperm(len(train))].split(1024):
        opt.zero_grad(set_to_none=True)
        total, *_ = loss(batch)
        total.backward()
        torch.nn.utils.clip_grad_norm_(params, 1.0)
        opt.step()
    schedule.step()
    metrics = evaluate()
    stats["epochs"].append(metrics)
    print(epoch, metrics, flush=True)
    if metrics["objective"] < best:
        best = metrics["objective"]
        stats["selected"] = epoch
        candidate = {k: p.detach().tolist() for k, p in zip(names, params)}
        candidate.update(games=weights["games"], ratedGames=stats["train_games"])
        (root / "supervised.json").write_text(
            json.dumps(candidate, separators=(",", ":")) + "\n"
        )
    (root / "supervised.metrics.json").write_text(json.dumps(stats, indent=2) + "\n")
