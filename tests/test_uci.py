import sys
import threading
import unittest

import chess
import chess.engine

from chess_uci_adapter.protocol import Engine, parse_go, parse_position


class AdapterTests(unittest.TestCase):
    def test_engine_plays_game_through_uci_client(self):
        command = [sys.executable, "-m", "chess_uci_adapter", "--strategy", "random", "--seed", "42"]
        board = chess.Board()
        with chess.engine.SimpleEngine.popen_uci(command, timeout=3) as engine:
            self.assertEqual(engine.id["name"], "Chess UCI Adapter")
            engine.ping()
            for _ in range(24):
                result = engine.play(board, chess.engine.Limit(time=0.2))
                self.assertIn(result.move, board.legal_moves)
                board.push(result.move)
                if board.is_game_over():
                    break
        self.assertGreater(len(board.move_stack), 0)

    def test_material_strategy_mate_and_restricted_moves(self):
        command = [sys.executable, "-m", "chess_uci_adapter"]
        board = chess.Board("7k/5Q2/6K1/8/8/8/8/8 w - - 0 1")
        with chess.engine.SimpleEngine.popen_uci(command, timeout=3) as engine:
            result = engine.play(board, chess.engine.Limit(time=0.2))
            board.push(result.move)
            self.assertTrue(board.is_checkmate())

            board.reset()
            only_move = chess.Move.from_uci("h2h4")
            result = engine.play(board, chess.engine.Limit(time=0.2), root_moves=[only_move])
            self.assertEqual(result.move, only_move)

    def test_empty_candidate_list_returns_null_move(self):
        lines = []
        engine = Engine(lambda *_: self.fail("called strategy"), lines.append, self.fail)
        engine.command("position fen 7k/6Q1/6K1/8/8/8/8/8 b - - 0 1")
        engine.command("go movetime 50")
        self.assertEqual(lines, ["bestmove 0000"])

    def test_infinite_stop_and_readiness_during_strategy(self):
        started = threading.Event()
        release = threading.Event()
        lines = []
        logs = []

        def slow_strategy(board, candidates):
            started.set()
            release.wait(3)
            return candidates[-1]

        engine = Engine(slow_strategy, lines.append, logs.append)
        try:
            engine.command("go infinite")
            self.assertTrue(started.wait(2))
            engine.command("isready")
            self.assertEqual(lines, ["readyok"])
            engine.command("stop")
            engine.command("stop")
            self.assertEqual(lines, ["readyok", "bestmove a2a3"])
        finally:
            release.set()
            engine.command("quit")

    def test_time_budget_returns_fallback_with_a_slow_strategy(self):
        sent = threading.Event()
        release = threading.Event()
        lines = []

        def slow_strategy(board, candidates):
            release.wait(3)
            return candidates[-1]

        def send(line):
            lines.append(line)
            sent.set()

        engine = Engine(slow_strategy, send, self.fail)
        try:
            engine.command("go movetime 20 searchmoves e2e4 h2h4")
            self.assertTrue(sent.wait(2))
            self.assertEqual(lines, ["bestmove e2e4"])
        finally:
            release.set()
            engine.command("quit")

    def test_position_replays_history_and_budget_uses_mover_clock(self):
        board = parse_position("startpos moves e2e4 e7e5 f1c4".split())
        self.assertEqual(board.turn, chess.BLACK)
        self.assertEqual(len(board.move_stack), 3)
        moves, timeout = parse_go(board, "wtime 5000 btime 100 movestogo 10".split())
        self.assertEqual(set(moves), set(board.legal_moves))
        self.assertEqual(timeout, 0.01)
        with self.assertRaises(ValueError):
            parse_position("startpos moves 0000".split())
