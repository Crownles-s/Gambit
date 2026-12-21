"""Version 1 encoding, carried over from the Chess Position Inspector."""

from __future__ import annotations

import chess
import numpy as np
from numpy.typing import NDArray

ENCODING_VERSION = 1
TENSOR_CHANNELS = (
    "white_pawn", "white_knight", "white_bishop", "white_rook", "white_queen", "white_king",
    "black_pawn", "black_knight", "black_bishop", "black_rook", "black_queen", "black_king",
    "white_to_move",
    "white_kingside", "white_queenside", "black_kingside", "black_queenside",
    "en_passant_target",
)
TENSOR_SHAPE = (8, 8, len(TENSOR_CHANNELS))
PROMOTIONS = (None, chess.KNIGHT, chess.BISHOP, chess.ROOK, chess.QUEEN)
MOVE_COUNT = 64 * 64 * len(PROMOTIONS)


def board_to_tensor(board: chess.Board) -> NDArray[np.uint8]:
    """Return an 8×8×18 tensor with a8 at [0, 0] and h1 at [7, 7]."""
    tensor = np.zeros(TENSOR_SHAPE, dtype=np.uint8)
    for square, piece in board.piece_map().items():
        row = 7 - chess.square_rank(square)
        column = chess.square_file(square)
        channel = piece.piece_type - 1 + (0 if piece.color == chess.WHITE else 6)
        tensor[row, column, channel] = 1

    tensor[:, :, 12] = board.turn == chess.WHITE
    tensor[:, :, 13:17] = (
        board.has_kingside_castling_rights(chess.WHITE),
        board.has_queenside_castling_rights(chess.WHITE),
        board.has_kingside_castling_rights(chess.BLACK),
        board.has_queenside_castling_rights(chess.BLACK),
    )
    if board.ep_square is not None:
        row = 7 - chess.square_rank(board.ep_square)
        column = chess.square_file(board.ep_square)
        tensor[row, column, 17] = 1
    return tensor


def move_to_index(move: chess.Move) -> int:
    """Map a standard-chess move to a stable model output index."""
    if (
        not 0 <= move.from_square < 64
        or not 0 <= move.to_square < 64
        or move.from_square == move.to_square
        or move.drop is not None
        or move.promotion not in PROMOTIONS
    ):
        raise ValueError("expected a standard-chess move with different source and target squares")
    promotion_slot = PROMOTIONS.index(move.promotion)
    return (move.from_square * 64 + move.to_square) * len(PROMOTIONS) + promotion_slot

