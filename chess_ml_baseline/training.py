"""Train and evaluate the policy directly from version 1 dataset shards."""

from __future__ import annotations

from collections.abc import Iterator, Sequence
from dataclasses import asdict, dataclass
import json
from pathlib import Path

import numpy as np
import torch
from torch import nn

from .model import ENCODING, MODEL_NAME, MOVE_COUNT, TENSOR_SHAPE, PolicyNet, board_batch, check_encoding


@dataclass(frozen=True)
class TrainConfig:
    epochs: int = 5
    batch_size: int = 64
    learning_rate: float = 0.003
    seed: int = 42
    threads: int = 1

    def __post_init__(self) -> None:
        if min(self.epochs, self.batch_size, self.threads) < 1:
            raise ValueError("epochs, batch size, and threads must be positive")
        if not np.isfinite(self.learning_rate) or self.learning_rate <= 0:
            raise ValueError("learning rate must be finite and positive")
        if not 0 <= self.seed < 2**32:
            raise ValueError("seed must be in the range 0 through 4294967295")


def read_manifest(dataset: Path) -> dict:
    manifest = json.loads((dataset / "manifest.json").read_text(encoding="utf-8"))
    if manifest.get("dataset_format_version") != 1:
        raise ValueError("expected dataset format version 1")
    check_encoding(manifest)
    for split in ("train", "validation"):
        details = manifest.get("splits", {}).get(split, {})
        if not details.get("examples") or not details.get("shards"):
            raise ValueError(f"{split} requires binary shards with at least one position")
        if any(Path(name).name != name or not name.endswith(".npz") for name in details["shards"]):
            raise ValueError(f"invalid shard name in {split} split")
    return manifest


def batches(
    dataset: Path, shards: Sequence[str], batch_size: int, rng: np.random.Generator | None
) -> Iterator[tuple[np.ndarray, np.ndarray]]:
    order = rng.permutation(len(shards)) if rng is not None else range(len(shards))
    for number in order:
        name = shards[number]
        with np.load(dataset / name, allow_pickle=False) as data:
            boards = data["boards"]
            labels = data["move_indices"]
        if boards.shape != (len(labels), *TENSOR_SHAPE) or boards.dtype != np.uint8:
            raise ValueError(f"{name} has invalid board shape or dtype")
        if labels.ndim != 1 or labels.dtype.kind not in "iu":
            raise ValueError(f"{name} needs a one-dimensional integer label array")
        if not len(labels) or (labels < 0).any() or (labels >= MOVE_COUNT).any():
            raise ValueError(f"{name} is empty or contains an out-of-range move index")
        rows = rng.permutation(len(labels)) if rng is not None else np.arange(len(labels))
        for start in range(0, len(rows), batch_size):
            take = rows[start : start + batch_size]
            yield boards[take], labels[take].astype(np.int64, copy=False)


def run_split(
    model: PolicyNet, dataset: Path, shards: Sequence[str], batch_size: int,
    optimizer: torch.optim.Optimizer | None, rng: np.random.Generator | None,
) -> dict:
    model.train(optimizer is not None)
    device = next(model.parameters()).device
    loss_fn = nn.CrossEntropyLoss()
    total = top1 = top5 = 0
    loss_sum = 0.0
    with torch.set_grad_enabled(optimizer is not None):
        for boards, labels in batches(dataset, shards, batch_size, rng):
            targets = torch.from_numpy(labels).to(device)
            if optimizer is not None:
                optimizer.zero_grad(set_to_none=True)
            logits = model(board_batch(boards, device))
            loss = loss_fn(logits, targets)
            if not bool(torch.isfinite(loss)):
                raise ValueError("training or validation loss is non-finite")
            if optimizer is not None:
                loss.backward()
                optimizer.step()

            predicted = logits.detach().topk(5, dim=1).indices
            correct = predicted.eq(targets[:, None])
            top1 += int(correct[:, 0].sum())
            top5 += int(correct.any(dim=1).sum())
            total += len(labels)
            loss_sum += loss.item() * len(labels)

    return {"examples": total, "loss": loss_sum / total, "top1": top1 / total, "top5": top5 / total}


def train(dataset: Path, output: Path, config: TrainConfig = TrainConfig()) -> dict:
    """Train on CPU, save the best held-out checkpoint, and return epoch metrics."""
    manifest = read_manifest(dataset)
    output.mkdir(parents=True, exist_ok=False)
    torch.set_num_threads(config.threads)
    torch.manual_seed(config.seed)
    rng = np.random.default_rng(config.seed)
    model = PolicyNet()
    optimizer = torch.optim.Adam(model.parameters(), lr=config.learning_rate)
    history = []
    best_loss = float("inf")
    best_epoch = 0
    for epoch in range(1, config.epochs + 1):
        train_metrics = run_split(
            model, dataset, manifest["splits"]["train"]["shards"], config.batch_size, optimizer, rng,
        )
        validation_metrics = run_split(
            model, dataset, manifest["splits"]["validation"]["shards"], config.batch_size, None, None,
        )
        if train_metrics["examples"] != manifest["splits"]["train"]["examples"]:
            raise ValueError("training examples do not match the manifest")
        if validation_metrics["examples"] != manifest["splits"]["validation"]["examples"]:
            raise ValueError("validation examples do not match the manifest")

        history.append({"epoch": epoch, "train": train_metrics, "validation": validation_metrics})
        if validation_metrics["loss"] < best_loss:
            best_epoch = epoch
            best_loss = validation_metrics["loss"]
            temporary = output / ".policy.pt.tmp"
            torch.save({
                **ENCODING,
                "model": MODEL_NAME,
                "state_dict": model.state_dict(),
                "epoch": best_epoch,
                "config": asdict(config),
            }, temporary)
            temporary.replace(output / "policy.pt")

    summary = {"model": MODEL_NAME, "config": asdict(config), "best_epoch": best_epoch, "history": history}
    (output / "metrics.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    (output / "dataset_manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return summary
