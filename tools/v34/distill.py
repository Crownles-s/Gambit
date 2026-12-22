"""Pretrain on grouped human openings. Distill Stockfish with prioritized tactical replay."""

from pathlib import Path
import sys, os, json, math, chess, torch
from torch import nn
import torch.nn.functional as F
from collections import Counter

run = Path(sys.argv[1])
torch.set_num_threads(3)
torch.manual_seed(340)
device = os.getenv("GAMBIT_DEVICE") or (
    "cuda"
    if torch.cuda.is_available()
    else "mps" if torch.backends.mps.is_available() else "cpu"
)


class Network(nn.Module):
    def __init__(self):
        super().__init__()
        self.layers = nn.ModuleList([nn.Conv2d(i, 8, 3, padding=1) for i in (12, 8, 8)])
        self.out = nn.Conv2d(8, 2, 1)
        self.value = nn.Linear(512, 1)

    def forward(self, x):
        h = F.relu(self.layers[0](x))
        for layer in self.layers[1:]:
            h = h + F.relu(layer(h))
        return self.out(h).flatten(2), torch.tanh(self.value(h.flatten(1))).flatten()


def encode(data):
    x = torch.zeros(len(data), 12, 64)
    y = torch.zeros(len(data), 2, dtype=torch.long)
    z = torch.zeros(len(data))
    priority = torch.ones(len(data))
    tactical = []
    for i, (fen, uci, cp, w) in enumerate(data):
        b = chess.Board(fen)
        m = b.parse_uci(uci)
        flip = 0 if b.turn else 56
        for sq, p in b.piece_map().items():
            x[i, p.piece_type - 1 + 6 * (p.color != b.turn), sq ^ flip] = 1
        y[i, 0], y[i, 1] = m.from_square ^ flip, m.to_square ^ flip
        z[i] = math.tanh(cp / 400)
        priority[i] = w
        if (
            cp > 29000
            or m.promotion
            or (b.is_capture(m) and cp >= 150)
            or (b.gives_check(m) and cp > 80)
        ):
            priority[i] *= 2
            tactical.append(i)
    return (
        x.view(-1, 12, 8, 8).to(device),
        y.to(device),
        z.to(device),
        priority,
        tactical,
    )


rows = [json.loads(l) for i in range(8) for l in (run / f"teacher-{i}.jsonl").open()]
assert len(rows) == 40000
rows.sort(key=lambda r: r["id"])
key = lambda r: r["fen"].rsplit(" ", 2)[0]
hold = {key(r) for r in rows[-4000:]}
training = [r for r in rows[:-4000] if key(r) not in hold]


def labeled(group):
    return [(r["fen"], r["move"], r["cp"], 1) for r in group]


train = encode(labeled(training))
valid = encode(labeled(rows[-4000:]))
puzzles = [training[i] for i in train[4] if training[i]["cp"] == 30000]
(run / "tactics.json").write_text(json.dumps(puzzles[:100], indent=1) + "\n")
human = [json.loads(l) for l in (run / "human.jsonl").open()]
assert sum(n for _, _, n in human) == 1000000
humanData = encode([(fen, m, 0, n) for fen, m, n in human])
print(len(human), len(training), len(train[4]), len(puzzles), flush=True)


def loss(net, d, idx, valueWeight):
    x, y, z = d[:3]
    l, v = net(x[idx])
    ce = F.cross_entropy(l.transpose(1, 2), y[idx], reduction="none").sum(1)
    mse = (v - z[idx]).square()
    return ce + valueWeight * mse, ce, mse, (l.argmax(2) == y[idx]).all(1).float()


@torch.no_grad()
def score(net):
    vals = torch.stack(
        [
            torch.stack(loss(net, valid, idx.to(device), 2)).mean(1)
            for idx in torch.arange(4000).split(250)
        ]
    ).mean(0)
    return dict(zip(("objective", "ce", "mse", "exactPair"), vals.tolist()))


def epoch(net, opt, d, n, importance, valueWeight):
    indices = torch.multinomial(importance, n, replacement=True)
    for ids in indices.split(256):
        opt.zero_grad(set_to_none=True)
        losses = loss(net, d, ids.to(device), valueWeight)[0]
        losses.mean().backward()
        torch.nn.utils.clip_grad_norm_(net.parameters(), 3)
        opt.step()
        if valueWeight:
            importance[ids] = d[3][ids] * (0.4 + losses.detach().cpu().clamp(0, 12) / 6)


base = Network().to(device)
# Exact frequency-weighted loss for each distinct human reply.
opt = torch.optim.AdamW(base.parameters(), lr=0.003)
for ids in torch.randperm(len(human)).split(256):
    opt.zero_grad(set_to_none=True)
    w = humanData[3][ids].to(device)
    (loss(base, humanData, ids.to(device), 0)[0] * w / w.sum()).sum().backward()
    opt.step()
report = dict(
    device=device,
    openingGames=1000000,
    openingExamples=len(human),
    teacher=len(rows),
    training=len(training),
    validation=4000,
    tactical=len(train[4]),
    initial=score(base),
    runs=[],
)
best = float("inf")
for lr in [0.003, 0.009]:
    net = Network().to(device)
    net.load_state_dict(base.state_dict())
    opt = torch.optim.AdamW(net.parameters(), lr=lr)
    priority = train[3].clone()
    history = []
    for i in range(6):
        epoch(net, opt, train, len(training), priority, 2)
        metrics = score(net)
        history.append(metrics)
        print(lr, i + 1, metrics, flush=True)
        if metrics["objective"] < best:
            best = metrics["objective"]
            report.update(selected=dict(lr=lr, epoch=i + 1, metrics=metrics))
            exported = {
                k: v.detach().flatten().tolist() for k, v in net.state_dict().items()
            }
            (run / "spatial.json").write_text(
                json.dumps(exported, separators=(",", ":")) + "\n"
            )
            with torch.no_grad():
                logits, value = net(valid[0][:1])
            (run / "parity.json").write_text(
                json.dumps(
                    dict(
                        fen=rows[-4000]["fen"],
                        logits=logits.flatten().tolist(),
                        value=value.item(),
                    )
                )
                + "\n"
            )
    report["runs"].append(dict(lr=lr, history=history))
(run / "fit.json").write_text(json.dumps(report, indent=2) + "\n")
