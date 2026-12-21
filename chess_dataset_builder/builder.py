"""Stream games from PGN and write position datasets."""

from __future__ import annotations

from collections import Counter
from collections.abc import Iterator
from contextlib import ExitStack, contextmanager
from dataclasses import asdict, dataclass
import hashlib
import io
import json
from pathlib import Path
import re
from shutil import rmtree
from typing import TextIO

import chess
import chess.pgn
import numpy as np
import zstandard

from .encoding import (
    ENCODING_VERSION, MOVE_COUNT, TENSOR_CHANNELS, TENSOR_SHAPE,
    board_to_tensor, move_to_index,
)


@dataclass(frozen=True)
class Options:
    output_format: str = "both"
    validation_percent: int = 10
    shard_size: int = 4096
    min_elo: int | None = None
    max_elo: int | None = None
    min_base_seconds: int | None = None
    max_games: int | None = None

    def __post_init__(self) -> None:
        if self.output_format not in ("jsonl", "npz", "both"):
            raise ValueError("format must be jsonl, npz, or both")
        if not 0 <= self.validation_percent < 100:
            raise ValueError("validation percent must be between 0 and 99")
        if self.shard_size < 1 or (self.max_games is not None and self.max_games < 1):
            raise ValueError("shard size and max games must be positive")
        for number in (self.min_elo, self.max_elo, self.min_base_seconds):
            if number is not None and number < 0:
                raise ValueError("Elo and base time filters must be nonnegative")
        if self.min_elo is not None and self.max_elo is not None and self.min_elo > self.max_elo:
            raise ValueError("minimum Elo exceeds maximum Elo")


class GameReader(chess.pgn.GameBuilder):
    def handle_error(self, error: Exception) -> None:
        self.game.errors.append(error)


@contextmanager
def open_pgn(path: Path) -> Iterator[TextIO]:
    if path.name.lower().endswith(".pgn"):
        with path.open(encoding="utf-8-sig") as stream:
            yield stream
    elif path.name.lower().endswith(".pgn.zst"):
        with path.open("rb") as file, zstandard.ZstdDecompressor().stream_reader(
            file, read_across_frames=True, closefd=False
        ) as decompressed, io.TextIOWrapper(decompressed, encoding="utf-8-sig") as stream:
            yield stream
    else:
        raise ValueError("input must be a .pgn or .pgn.zst file")


def header_rejection(headers: chess.pgn.Headers, options: Options) -> str | None:
    if options.min_elo is not None or options.max_elo is not None:
        try:
            ratings = (int(headers.get("WhiteElo", "")), int(headers.get("BlackElo", "")))
        except ValueError:
            return "missing_elo"
        if any(rating <= 0 for rating in ratings):
            return "missing_elo"
        if options.min_elo is not None and min(ratings) < options.min_elo:
            return "outside_elo_range"
        if options.max_elo is not None and max(ratings) > options.max_elo:
            return "outside_elo_range"

    if options.min_base_seconds is not None:
        time_control = re.fullmatch(r"([0-9]+)(?:\+[0-9]+)?", headers.get("TimeControl", ""))
        if time_control is None:
            return "unsupported_time_control"
        if int(time_control[1]) < options.min_base_seconds:
            return "below_min_base_seconds"
    return None


class SplitWriter:
    def __init__(self, directory: Path, name: str, options: Options, stack: ExitStack):
        self.directory = directory
        self.name = name
        self.shard_size = options.shard_size
        self.jsonl = None
        if options.output_format in ("both", "jsonl"):
            self.jsonl = stack.enter_context((directory / f"{name}.jsonl").open("w", encoding="utf-8"))
        self.write_shards = options.output_format in ("both", "npz")
        self.boards = []
        self.labels = []
        self.game_ids = []
        self.plies = []
        self.shards: list[str] = []
        self.examples = 0
        self.games = 0

    def write_game(
        self, game_id: str, board: chess.Board, moves: list[chess.Move], result: str
    ) -> None:
        for ply, move in enumerate(moves):
            label = move_to_index(move)
            if self.jsonl is not None:
                row = {
                    "game_id": game_id,
                    "ply": ply,
                    "fen": board.fen(en_passant="fen"),
                    "move_uci": move.uci(),
                    "move_index": label,
                    "game_result": result,
                }
                self.jsonl.write(json.dumps(row, separators=(",", ":")) + "\n")
            if self.write_shards:
                self.boards.append(board_to_tensor(board))
                self.labels.append(label)
                self.game_ids.append(game_id)
                self.plies.append(ply)
                if len(self.labels) >= self.shard_size:
                    self.flush()
            board.push(move)
        self.examples += len(moves)
        self.games += 1

    def flush(self) -> None:
        if not self.labels:
            return
        filename = f"{self.name}-{len(self.shards):05d}.npz"
        np.savez(
            self.directory / filename,
            boards=np.stack(self.boards),
            move_indices=np.asarray(self.labels, dtype=np.int32),
            game_ids=np.asarray(self.game_ids, dtype="S64"),
            plies=np.asarray(self.plies, dtype=np.int32),
        )
        self.shards.append(filename)
        self.boards.clear()
        self.labels.clear()
        self.game_ids.clear()
        self.plies.clear()


def build_dataset(stream: TextIO, output: Path, options: Options = Options()) -> dict:
    """Build into a new directory and return its manifest."""
    output.mkdir(parents=True, exist_ok=False)
    try:
        rejected: Counter[str] = Counter()
        games_read = 0
        accepted = 0

        with ExitStack() as stack:
            writers = {
                name: SplitWriter(output, name, options, stack)
                for name in ("train", "validation")
            }
            while options.max_games is None or accepted < options.max_games:
                game = chess.pgn.read_game(stream, Visitor=GameReader)
                if game is None:
                    break
                games_read += 1
                if game.errors:
                    rejected["parse_error"] += 1
                    continue

                board = game.board()
                if type(board) is not chess.Board or board.chess960:
                    rejected["unsupported_variant"] += 1
                    continue
                if not board.is_valid():
                    rejected["invalid_start_position"] += 1
                    continue
                reason = header_rejection(game.headers, options)
                if reason is not None:
                    rejected[reason] += 1
                    continue
                moves = list(game.mainline_moves())
                if not moves:
                    rejected["no_moves"] += 1
                    continue

                identity = "\n".join([board.fen(en_passant="fen"), *(move.uci() for move in moves)])
                game_id = hashlib.sha256(identity.encode("ascii")).hexdigest()
                is_validation = int(game_id[:16], 16) % 100 < options.validation_percent
                writer = writers["validation" if is_validation else "train"]
                writer.write_game(game_id, board, moves, game.headers.get("Result", "*"))
                accepted += 1

            for writer in writers.values():
                writer.flush()

        manifest = {
            "dataset_format_version": 1,
            "encoding_version": ENCODING_VERSION,
            "board_shape": list(TENSOR_SHAPE),
            "board_dtype": "uint8",
            "channels": list(TENSOR_CHANNELS),
            "move_count": MOVE_COUNT,
            "options": asdict(options),
            "games_read": games_read,
            "games_accepted": accepted,
            "rejected": dict(rejected),
            "splits": {
                name: {
                    "games": writer.games,
                    "examples": writer.examples,
                    "jsonl": f"{name}.jsonl" if writer.jsonl is not None else None,
                    "shards": writer.shards,
                }
                for name, writer in writers.items()
            },
        }
        (output / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        return manifest
    except BaseException:
        rmtree(output, ignore_errors=True)
        raise
