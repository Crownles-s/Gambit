"""Command-line entry point."""

import argparse
from importlib.resources import files
import json
from pathlib import Path

import zstandard

from .builder import Options, build_dataset, open_pgn


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build a chess move-prediction dataset from PGN.")
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--input", type=Path, help="path to a UTF-8 .pgn or .pgn.zst archive")
    source.add_argument("--demo", action="store_true", help="use the bundled sample games")
    parser.add_argument("--output", required=True, type=Path, help="new directory for dataset files")
    parser.add_argument("--format", choices=("jsonl", "npz", "both"), default="both")
    parser.add_argument("--validation-percent", type=int, default=10)
    parser.add_argument("--shard-size", type=int, default=4096, help="maximum positions per NumPy shard")
    parser.add_argument("--min-elo", type=int, help="minimum rating for both players")
    parser.add_argument("--max-elo", type=int, help="maximum rating for both players")
    parser.add_argument("--min-base-seconds", type=int, help="minimum starting clock for simple time controls")
    parser.add_argument("--max-games", type=int, help="stop after accepting this many games")
    args = parser.parse_args(argv)

    try:
        options = Options(
            output_format=args.format,
            validation_percent=args.validation_percent,
            shard_size=args.shard_size,
            min_elo=args.min_elo,
            max_elo=args.max_elo,
            min_base_seconds=args.min_base_seconds,
            max_games=args.max_games,
        )
        if args.demo:
            input_stream = files("chess_dataset_builder").joinpath("sample.pgn").open(
                "r", encoding="utf-8-sig"
            )
        else:
            input_stream = open_pgn(args.input)
        with input_stream as stream:
            manifest = build_dataset(stream, args.output, options)
    except (OSError, ValueError, zstandard.ZstdError) as error:
        parser.error(str(error))
    print(json.dumps(manifest, indent=2))
    return 0
