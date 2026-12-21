"""Expose the adapter as a terminal command."""

import argparse
from importlib import import_module
import sys

from .protocol import Engine
from .strategies import material_strategy, random_strategy


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run a Python strategy as a UCI chess engine.")
    parser.add_argument("--strategy", default="material", help="material, random, or module:function")
    parser.add_argument("--seed", type=int, help="seed for the built-in random strategy")
    args = parser.parse_args(argv)

    if args.strategy == "material":
        strategy = material_strategy
    elif args.strategy == "random":
        strategy = random_strategy(args.seed)
    else:
        module, separator, name = args.strategy.partition(":")
        if not separator or not module or not name:
            parser.error("custom strategies must use module:function")
        try:
            strategy = getattr(import_module(module), name)
        except (ImportError, AttributeError) as error:
            parser.error(f"could not load strategy: {error}")
        if not callable(strategy):
            parser.error("strategy must be callable")

    engine = Engine(
        strategy,
        send=lambda line: print(line, flush=True),
        log=lambda line: print(line, file=sys.stderr, flush=True),
    )
    for line in sys.stdin:
        if not engine.command(line):
            break
    engine.finish(report=False)
    return 0
