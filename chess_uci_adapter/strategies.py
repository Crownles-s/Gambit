"""Bundled standalone move selectors."""

from collections.abc import Callable
import random

import chess

Strategy = Callable[[chess.Board, tuple[chess.Move, ...]], chess.Move]

PIECE_VALUES = {
    chess.PAWN: 100,
    chess.KNIGHT: 320,
    chess.BISHOP: 330,
    chess.ROOK: 500,
    chess.QUEEN: 900,
    chess.KING: 0,
}


def random_strategy(seed: int | None) -> Strategy:
    generator = random.Random(seed)

    def choose_move(board: chess.Board, candidates: tuple[chess.Move, ...]) -> chess.Move:
        return generator.choice(candidates)

    return choose_move


def material_strategy(board: chess.Board, candidates: tuple[chess.Move, ...]) -> chess.Move:
    """Prefer mate in one, then maximize material after one move."""
    mover = board.turn

    def score(move: chess.Move) -> int:
        board.push(move)
        try:
            if board.is_checkmate():
                return 100_000
            if board.is_stalemate() or board.is_insufficient_material():
                return 0
            return sum(
                value * (len(board.pieces(piece, mover)) - len(board.pieces(piece, not mover)))
                for piece, value in PIECE_VALUES.items()
            )
        finally:
            board.pop()

    return max(candidates, key=score)
