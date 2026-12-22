"""Train/export regression coverage for the legal-move model."""
from pathlib import Path
import tempfile
import unittest
import chess
import torch
import zstandard

from chess_ml_baseline.corpus import filtered, process
from chess_ml_baseline.model import ModelPlayer, load_policy
from chess_ml_baseline.export import export


class SpatialTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(1)
        cls.path = Path(__file__).resolve().parents[1] / "models" / "jonathan.pt"
        cls.player = ModelPlayer(load_policy(cls.path))

    def test_spatial_scores_match_color_reflection(self):
        board = chess.Board()
        for san in "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O".split():
            board.push_san(san)
        mirror = board.mirror()
        choices = tuple(board.legal_moves)
        original = dict(self.player.rank_moves(board, choices))
        reflected = dict(self.player.rank_moves(mirror, tuple(mirror.legal_moves)))
        for move in choices:
            opposite = chess.Move(move.from_square ^ 56, move.to_square ^ 56, move.promotion)
            self.assertAlmostEqual(original[move], reflected[opposite], places=4)

    def test_checkpoint_export_matches_web(self):
        with tempfile.TemporaryDirectory() as folder:
            target = Path(folder) / "policy.bin"
            export(self.path, target)
            self.assertEqual(target.read_bytes(), (self.path.parents[1] / "public" / "policy.bin").read_bytes())

    def test_accept_only_eligible_games_and_encode_targets(self):
        moves = ("1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 "
                 "7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7 11. c4 c6 12. Nc3 Qc7 "
                 "13. a3 Bb7 14. Be3 Rfe8 15. Rc1 Bf8 1/2-1/2")
        text = ('[Event "Rated Blitz game"]\n[WhiteElo "1830"]\n[BlackElo "1902"]\n'
                '[Termination "Normal"]\n\n' + moves + '\n\n')
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'sample.zst'
            feed = text + text.replace('1830', '1550') + text.replace('Blitz','Bullet') + text.replace('Normal','Time forfeit')
            path.write_bytes(zstandard.ZstdCompressor().compress(feed.encode()))
            rows = list(filtered(path, 1800, 0))
            self.assertEqual(len(rows), 1)
            sequence, samples = process(rows[0])
            self.assertEqual(len(sequence), 30)
            for key, board, legal, label in samples:
                self.assertEqual(board.size, 144)
                self.assertTrue(0 <= label < len(legal))
