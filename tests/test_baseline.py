from importlib.resources import files
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

import chess
import chess.engine
import torch

from chess_dataset_builder.builder import Options, build_dataset

from chess_ml_baseline.model import ModelPlayer, load_policy
from chess_ml_baseline.training import TrainConfig, train


class BaselineTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        directory = TemporaryDirectory()
        cls.addClassCleanup(directory.cleanup)
        cls.root = Path(directory.name)
        cls.dataset = cls.root / "data"
        with files("chess_dataset_builder").joinpath("sample.pgn").open("r", encoding="utf-8") as pgn:
            build_dataset(pgn, cls.dataset, Options())
        cls.output = cls.root / "trained"
        cls.summary = train(cls.dataset, cls.output, TrainConfig(epochs=80))
        cls.checkpoint = cls.output / "policy.pt"

    def test_fits_tiny_batch_and_keeps_held_out_metrics(self):
        history = self.summary["history"]
        self.assertEqual(history[-1]["train"]["top1"], 1.0)
        self.assertLess(history[-1]["train"]["loss"], history[0]["train"]["loss"])
        self.assertEqual(history[-1]["validation"]["examples"], 7)
        self.assertTrue((self.output / "dataset_manifest.json").exists())

    def test_rank_respects_candidates_and_reloads_checkpoint(self):
        board = chess.Board()
        only_move = chess.Move.from_uci("b1a3")
        player = ModelPlayer(load_policy(self.checkpoint))
        self.assertEqual(player(board, (only_move,)), only_move)
        self.assertIn(player(board, tuple(board.legal_moves)), board.legal_moves)

    def test_rejects_mismatched_encoding(self):
        contents = torch.load(self.checkpoint, weights_only=True, map_location="cpu")
        contents["encoding_version"] += 1
        invalid = self.root / "bad.pt"
        torch.save(contents, invalid)
        with self.assertRaisesRegex(ValueError, "encoding_version"):
            load_policy(invalid)

    def test_trained_checkpoint_plays_on_uci(self):
        command = [
            sys.executable, "-m", "chess_ml_baseline", "uci",
            "--checkpoint", str(self.checkpoint),
        ]
        board = chess.Board()
        with chess.engine.SimpleEngine.popen_uci(command, timeout=10) as engine:
            self.assertEqual(engine.id["name"], "Jonathan")
            engine.ping()
            for _ in range(4):
                result = engine.play(board, chess.engine.Limit(time=0.5))
                self.assertIn(result.move, board.legal_moves)
                board.push(result.move)
