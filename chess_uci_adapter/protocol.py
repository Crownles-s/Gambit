"""UCI command handling with one strategy call in flight."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
import threading

import chess

from .strategies import Strategy

GO_NUMBERS = {"wtime", "btime", "winc", "binc", "movestogo", "movetime", "depth", "nodes", "mate"}
GO_KEYS = GO_NUMBERS | {"searchmoves", "infinite", "ponder"}


def parse_position(words: list[str]) -> chess.Board:
    if words[:1] == ["startpos"]:
        board = chess.Board()
        remainder = words[1:]
    elif words[:1] == ["fen"] and len(words) >= 7:
        board = chess.Board(" ".join(words[1:7]))
        remainder = words[7:]
    else:
        raise ValueError("position requires startpos or a six-field FEN")

    if not board.is_valid():
        raise ValueError("invalid starting board")
    if remainder:
        if remainder[0] != "moves":
            raise ValueError("expected moves after the position")
        for move in remainder[1:]:
            if move == "0000":
                raise ValueError("null move in game history")
            board.push_uci(move)
    return board


def parse_go(board: chess.Board, words: list[str]) -> tuple[tuple[chess.Move, ...], float | None]:
    legal = tuple(sorted(board.legal_moves, key=chess.Move.uci))
    candidates = legal
    numbers: dict[str, int] = {}
    infinite = False
    index = 0
    while index < len(words):
        key = words[index]
        index += 1
        if key in GO_NUMBERS:
            if index >= len(words):
                raise ValueError(f"missing value for {key}")
            number = int(words[index])
            numbers[key] = max(0, number)
            index += 1
        elif key == "searchmoves":
            requested = set()
            while index < len(words) and words[index] not in GO_KEYS:
                requested.add(board.parse_uci(words[index]))
                index += 1
            candidates = tuple(move for move in legal if move in requested)
        elif key in ("infinite", "ponder"):
            infinite = True

    if infinite:
        return candidates, None
    if "movetime" in numbers:
        return candidates, numbers["movetime"] / 1000

    color = "w" if board.turn == chess.WHITE else "b"
    remaining = numbers.get(f"{color}time")
    if remaining is None:
        return candidates, 1.0
    increment = numbers.get(f"{color}inc", 0)
    turns = numbers.get("movestogo") or 30
    budget_ms = min(1_000, remaining * 0.8, remaining / turns + increment / 2)
    return candidates, budget_ms / 1000


@dataclass(eq=False)
class Turn:
    move: chess.Move | None
    infinite: bool
    timer: threading.Timer | None = None


class Engine:
    def __init__(self, strategy: Strategy, send: Callable[[str], None], log: Callable[[str], None],
                 *, name: str = "Chess UCI Adapter"):
        self.board = chess.Board()
        self.strategy = strategy
        self.name = name
        self.send = send
        self.log = log
        self.turn: Turn | None = None
        self.lock = threading.Lock()
        self.worker_lock = threading.Lock()

    def command(self, line: str) -> bool:
        words = line.split()
        if not words:
            return True
        command, *arguments = words
        try:
            if command == "uci":
                with self.lock:
                    self.send(f"id name {self.name}")
                    self.send("id author Chess UCI Adapter contributors")
                    self.send("uciok")
            elif command == "isready":
                with self.lock:
                    self.send("readyok")
            elif command == "position":
                board = parse_position(arguments)
                self.finish(report=False)
                self.board = board
            elif command == "ucinewgame":
                self.finish(report=False)
                self.board = chess.Board()
            elif command == "go":
                self.start(arguments)
            elif command == "stop":
                self.finish()
            elif command == "quit":
                self.finish(report=False)
                return False
        except ValueError as error:
            self.log(f"{command}: {error}")
            if command == "go":
                with self.lock:
                    self.send("bestmove 0000")
        return True

    def start(self, arguments: list[str]) -> None:
        self.finish(report=False)
        candidates, timeout = parse_go(self.board, arguments)
        fallback = candidates[0] if candidates else None
        turn = Turn(move=fallback, infinite=timeout is None)
        with self.lock:
            self.turn = turn
        if fallback is None:
            if not turn.infinite:
                self.finish(turn)
            return
        if timeout == 0 or not self.worker_lock.acquire(blocking=False):
            if not turn.infinite:
                self.finish(turn)
            return

        board = self.board.copy()
        if timeout is not None:
            timer = threading.Timer(timeout, self.finish, (turn,))
            timer.daemon = True
            with self.lock:
                turn.timer = timer
            timer.start()
        threading.Thread(
            target=self.run_strategy, args=(turn, board, candidates), daemon=True
        ).start()

    def run_strategy(
        self, turn: Turn, board: chess.Board, candidates: tuple[chess.Move, ...]
    ) -> None:
        try:
            move = self.strategy(board, candidates)
            if move not in candidates:
                raise ValueError("strategy returned a move outside the allowed list")
        except Exception as error:
            self.log(f"strategy: {error}")
        else:
            with self.lock:
                if self.turn is turn:
                    turn.move = move
        finally:
            self.worker_lock.release()

        if not turn.infinite:
            self.finish(turn)

    def finish(self, expected: Turn | None = None, *, report: bool = True) -> None:
        with self.lock:
            turn = self.turn
            if turn is None or (expected is not None and turn is not expected):
                return
            self.turn = None
            if turn.timer is not None:
                turn.timer.cancel()
            if report:
                self.send(f"bestmove {turn.move.uci() if turn.move else '0000'}")
