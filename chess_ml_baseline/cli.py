"""Train, inspect, or launch a trained checkpoint as a UCI engine."""

import argparse
import json
from pathlib import Path
import sys

import torch

from chess_position_inspector import parse_fen
from chess_uci_adapter.protocol import Engine

from .model import ModelPlayer, load_policy
from .training import TrainConfig, train


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Train and play a small chess policy model.")
    subcommands = parser.add_subparsers(dest="command", required=True)
    training = subcommands.add_parser("train")
    training.add_argument("--dataset", type=Path, required=True)
    training.add_argument("--output", type=Path, required=True)
    training.add_argument("--epochs", type=int, default=5)
    training.add_argument("--batch-size", type=int, default=64)
    training.add_argument("--learning-rate", type=float, default=0.003)
    training.add_argument("--seed", type=int, default=42)
    training.add_argument("--threads", type=int, default=1)
    prediction = subcommands.add_parser("predict")
    prediction.add_argument("--checkpoint", type=Path, required=True)
    prediction.add_argument("--fen", required=True)
    uci = subcommands.add_parser("uci")
    uci.add_argument("--checkpoint", type=Path, required=True)
    args = parser.parse_args(argv)

    try:
        if args.command == "train":
            config = TrainConfig(args.epochs, args.batch_size, args.learning_rate, args.seed, args.threads)
            report = train(args.dataset, args.output, config)
            best = report["history"][report["best_epoch"] - 1]
            print(json.dumps(best, indent=2))
        elif args.command == "predict":
            board = parse_fen(args.fen)
            torch.set_num_threads(1)
            player = ModelPlayer(load_policy(args.checkpoint))
            ranks = player.rank_moves(board, tuple(board.legal_moves)) if not board.is_game_over() else []
            print(json.dumps([{"move": move.uci(), "score": score} for move, score in ranks[:5]], indent=2))
        else:
            torch.set_num_threads(1)
            player = ModelPlayer(load_policy(args.checkpoint))
            engine = Engine(
                player, lambda line: print(line, flush=True),
                lambda line: print(line, file=sys.stderr, flush=True),
                name="Jonathan",
            )
            for line in sys.stdin:
                if not engine.command(line):
                    break
            engine.finish(report=False)
    except (OSError, ValueError, RuntimeError, KeyError) as error:
        parser.error(str(error))
    return 0
