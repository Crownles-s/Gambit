"""Convolutional policy model and its checkpoint contract."""

from __future__ import annotations

from pathlib import Path

import chess
import numpy as np
import torch
from torch import nn
from .spatial import NAME as SPATIAL, SpatialNet

from chess_position_inspector import (
    ENCODING_VERSION, MOVE_COUNT, TENSOR_CHANNELS, TENSOR_SHAPE,
    board_to_tensor, move_to_index,
)

ENCODING = {
    "encoding_version": ENCODING_VERSION,
    "board_shape": list(TENSOR_SHAPE),
    "board_dtype": "uint8",
    "channels": list(TENSOR_CHANNELS),
    "move_count": MOVE_COUNT,
}
MODEL_NAME = "conv-policy-v1"


class PolicyNet(nn.Module):
    def __init__(self) -> None:
        super().__init__()
        self.features = nn.Sequential(
            nn.Conv2d(TENSOR_SHAPE[2], 16, 3, padding=1),
            nn.LeakyReLU(0.1),
            nn.Conv2d(16, 16, 3, padding=1),
            nn.LeakyReLU(0.1),
            nn.Flatten(),
        )
        self.head = nn.Sequential(nn.Linear(16 * 8 * 8, 32), nn.LeakyReLU(0.1), nn.Linear(32, MOVE_COUNT))

    def forward(self, boards: torch.Tensor) -> torch.Tensor:
        return self.head(self.features(boards))


def board_batch(boards: np.ndarray, device: torch.device) -> torch.Tensor:
    """Convert NHWC uint8 arrays to NCHW float32 for PyTorch Conv2d."""
    return torch.from_numpy(boards).permute(0, 3, 1, 2).to(device=device, dtype=torch.float32)


def check_encoding(metadata: dict) -> None:
    for field, expected in ENCODING.items():
        if metadata.get(field) != expected:
            raise ValueError(f"unsupported encoding metadata for {field}: expected {expected!r}")


def load_policy(path: Path) -> PolicyNet | SpatialNet:
    checkpoint = torch.load(path, map_location="cpu", weights_only=True)
    if not isinstance(checkpoint, dict) or checkpoint.get("model") not in (MODEL_NAME, SPATIAL):
        raise ValueError(f"checkpoint must contain a {MODEL_NAME} model")
    check_encoding(checkpoint)
    model = SpatialNet() if checkpoint["model"] == SPATIAL else PolicyNet()
    model.load_state_dict(checkpoint["state_dict"])
    return model.eval()


class ModelPlayer:
    def __init__(self, policy: PolicyNet | SpatialNet):
        self.policy = policy.eval()

    @torch.inference_mode()
    def rank_moves(
        self, board: chess.Board, candidates: tuple[chess.Move, ...]
    ) -> list[tuple[chess.Move, float]]:
        if not candidates:
            return []
        ordered = sorted(candidates, key=move_to_index)
        indices = [move_to_index(move) for move in ordered]
        device = next(self.policy.parameters()).device
        if isinstance(self.policy, SpatialNet):
            from .corpus import encode_choices, relative
            b = relative(board)
            choices = ordered if board.turn else [
                chess.Move(m.from_square ^ 56, m.to_square ^ 56, m.promotion) for m in ordered]
            ids = torch.tensor([encode_choices(b, choices)],device=device)
            ids[:,:,0] += 1
            scores = self.policy(board_batch(board_to_tensor(b)[None], device), ids)[0]
        else:
            scores = self.policy(board_batch(board_to_tensor(board)[None], device))[0, indices]
        if not bool(torch.isfinite(scores).all()):
            raise ValueError("model produced a non-finite move score")
        ranked = zip(ordered, scores.cpu().tolist())
        return sorted(ranked, key=lambda pair: pair[1], reverse=True)

    def __call__(self, board: chess.Board, candidates: tuple[chess.Move, ...]) -> chess.Move:
        return self.rank_moves(board, candidates)[0][0]
