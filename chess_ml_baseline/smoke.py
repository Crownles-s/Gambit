"""Run a small end-to-end match against the adapter's bundled players."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from statistics import median, quantiles
import sys
from time import perf_counter

import chess
import chess.engine
import chess.pgn


def run_smoke(checkpoint: Path, output: Path) -> dict:
    output.mkdir(parents=True, exist_ok=False)
    checkpoint = checkpoint.resolve()
    model_command = [sys.executable, "-m", "chess_ml_baseline", "uci", "--checkpoint", str(checkpoint)]
    move_seconds = 0.5
    max_plies = 350
    opening = ("e2e4", "e7e5")
    games = []
    latencies_ms = []
    with (
        chess.engine.SimpleEngine.popen_uci(model_command, timeout=12) as model,
        (output / "games.pgn").open("w", encoding="utf-8") as pgn,
    ):
        for opponent_name in ("random", "material"):
            opponent_command = [sys.executable, "-m", "chess_uci_adapter", "--strategy", opponent_name]
            if opponent_name == "random":
                opponent_command.extend(("--seed", "42"))
            for model_color in (chess.WHITE, chess.BLACK):
                with chess.engine.SimpleEngine.popen_uci(opponent_command, timeout=12) as opponent:
                    board = chess.Board()
                    for move in opening:
                        board.push_uci(move)
                    game_token = object()
                    for _ in range(max_plies):
                        if board.is_game_over():
                            break
                        is_model_turn = board.turn == model_color
                        engine = model if is_model_turn else opponent
                        start = perf_counter()
                        result = engine.play(board, chess.engine.Limit(time=move_seconds), game=game_token)
                        if is_model_turn:
                            latencies_ms.append((perf_counter() - start) * 1000)
                        if result.move not in board.legal_moves:
                            raise RuntimeError(f"invalid UCI move at {board.fen()}: {result.move}")
                        board.push(result.move)
                outcome = board.outcome()
                game = chess.pgn.Game.from_board(board)
                game.headers["Date"] = "????.??.??"
                game.headers["Event"] = "Gambit compatibility smoke game"
                game.headers["White"] = "Jonathan" if model_color == chess.WHITE else opponent_name
                game.headers["Black"] = opponent_name if model_color == chess.WHITE else "Jonathan"
                print(game, end="\n\n", file=pgn)
                games.append({
                    "opponent": opponent_name,
                    "model_color": chess.COLOR_NAMES[model_color],
                    "plies": len(board.move_stack),
                    "result": outcome.result() if outcome else "*",
                    "termination": outcome.termination.name.lower() if outcome else "ply_cap",
                })
    summary = {
        "purpose": "Compatibility smoke test",
        "opening_uci": list(opening),
        "move_budget_seconds": move_seconds,
        "ply_cap_after_opening": max_plies,
        "games": games,
        "model_uci_latency_ms": {
            "samples": len(latencies_ms),
            "median": round(median(latencies_ms), 2),
            "p95": round(quantiles(latencies_ms, n=20)[18], 2),
        },
    }
    (output / "report.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description="Play four UCI compatibility smoke games.")
    parser.add_argument("--checkpoint", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(run_smoke(args.checkpoint, args.output), indent=2))


if __name__ == "__main__":
    main()
