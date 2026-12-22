"""Fine-tune a policy using legal self-play moves with optional historical replay."""
import argparse
import json
from pathlib import Path

import chess
import numpy as np
import torch
from torch.nn.functional import cross_entropy

from chess_position_inspector import board_to_tensor, move_to_index
from .model import ENCODING, MODEL_NAME, board_batch, load_policy


def examples(rows, exclude):
    boards, legal, targets, seen = [], [], [], set()
    for row in rows:
        board = chess.Board(row["start"])
        for uci in row["moves"]:
            move = board.parse_uci(uci)
            key = board.epd()
            if key not in exclude and key not in seen:
                seen.add(key)
                choices = list(board.legal_moves)
                boards.append(board_to_tensor(board))
                legal.append(torch.tensor([move_to_index(m) for m in choices]))
                targets.append(choices.index(move))
            board.push(move)
    if not boards:
        raise ValueError("Need distinct positions in each split")
    ids = torch.nn.utils.rnn.pad_sequence(legal, batch_first=True, padding_value=-1)
    return (board_batch(np.stack(boards), torch.device("cpu")), ids, torch.tensor(targets)), seen


def history(folder, split):
    boards, moves = [], []
    for file in sorted(folder.glob(split + "-*.npz")):
        with np.load(file) as data:
            boards.append(data["boards"])
            moves.append(data["move_indices"])
    return board_batch(np.concatenate(boards), torch.device("cpu")), torch.tensor(np.concatenate(moves), dtype=torch.long)


def scores(model, x, ids):
    return model(x).gather(1, ids.clamp_min(0)).masked_fill(ids < 0, -torch.inf)


@torch.no_grad()
def evaluate(model, validation, old):
    x, ids, y = validation
    logits = torch.cat([scores(model, a, b) for a, b in zip(x.split(64), ids.split(64))])
    result = dict(loss=cross_entropy(logits, y).item(), top1=(logits.argmax(1) == y).float().mean().item())
    if old:
        x, y = old
        predictions = torch.cat([model(a).argmax(1) for a in x.split(64)])
        result["history_top1"] = (predictions == y).float().mean().item()
    return result


def train(checkpoint, games, output, replay, epochs, threads):
    torch.manual_seed(42)
    torch.set_num_threads(threads)
    rows = [json.loads(line) for line in games.read_text(encoding="utf8").splitlines()]
    if len(rows) < 3:
        raise ValueError("Generate at least three games")
    # Reserve final games for a single test after checkpoint selection.
    n = max(1, len(rows) // 8)
    (x, ids, y), seen = examples(rows[:-2*n], set())
    valid, more = examples(rows[-2*n:-n], seen)
    test, _ = examples(rows[-n:], seen | more)
    model = load_policy(checkpoint)
    if hasattr(model, "geometry"):
        raise ValueError("For the spatial model use chess_ml_baseline.spatial. This trainer uses models/historical.pt.")
    opt = torch.optim.Adam(model.parameters(), lr=0.0006)
    old = history(replay, "train") if replay else None
    holdout = history(replay, "validation") if replay else None
    output.mkdir(parents=True, exist_ok=False)
    best = evaluate(model, valid, holdout)
    report = dict(games=len(rows), reserved_per_split=n, positions=[len(x), len(valid[0]), len(test[0])],
                  before=evaluate(model, test, holdout), epochs=[best], selected=0)
    print(report, flush=True)
    for epoch in range(1, epochs+1):
        for batch in torch.randperm(len(x)).split(64):
            loss = cross_entropy(scores(model, x[batch], ids[batch]), y[batch])
            if old:
                idx = torch.randint(len(old[0]), (len(batch),))
                loss = loss + 0.5 * cross_entropy(model(old[0][idx]), old[1][idx])
            opt.zero_grad()
            loss.backward()
            opt.step()
        metrics = evaluate(model, valid, holdout)
        print(epoch, metrics, flush=True)
        report["epochs"].append(metrics)
        if (metrics["loss"] < best["loss"] and metrics["top1"] >= report["epochs"][0]["top1"]
                and metrics.get("history_top1", 0) >= report["epochs"][0].get("history_top1", 0) - 0.002):
            best = metrics
            report["selected"] = epoch
            torch.save(dict(model=MODEL_NAME, state_dict=model.state_dict(), **ENCODING), output / "candidate.pt")
    if report["selected"]:
        report["after"] = evaluate(load_policy(output / "candidate.pt"), test, holdout)
    (output / "metrics.json").write_text(json.dumps(report, indent=2) + "\n")
    print("Selected", report["selected"], report.get("after", "Keep the previous checkpoint"))


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--checkpoint", type=Path, default=Path("models/historical.pt"))
    p.add_argument("--games", type=Path, default=Path("runs/selfplay.jsonl"))
    p.add_argument("--output", type=Path, default=Path("runs/refinement"))
    p.add_argument("--replay", type=Path, help="Dataset Builder folder of historical training and validation shards")
    p.add_argument("--epochs", type=int, default=6)
    p.add_argument("--threads", type=int, default=2)
    train(**vars(p.parse_args()))
