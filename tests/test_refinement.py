import json
from pathlib import Path
import unittest

import chess

from chess_ml_baseline.refine import examples
from chess_position_inspector import move_to_index


class RefinementTests(unittest.TestCase):
    def test_shipped_selfplay_games_and_splits(self):
        folder = Path(__file__).resolve().parents[1] / "docs"
        games = [json.loads(line) for line in (folder / "selfplay.jsonl").read_text().splitlines()]
        report = json.loads((folder / "refinement.json").read_text())
        self.assertEqual(len(games), report["games"])
        seen = set()
        n = report["reserved_per_split"]
        for split, size in zip((games[:-2*n], games[-2*n:-n], games[-n:]), report["positions"]):
            (boards, ids, labels), keys = examples(split, seen)
            self.assertFalse(keys & seen)
            self.assertEqual(len(boards), size)
            self.assertEqual(len(keys), size)
            self.assertTrue((ids.gather(1, labels[:, None]) >= 0).all())
            seen.update(keys)

    def test_transpositions_removed_and_underpromotion_kept(self):
        start = chess.STARTING_FEN
        first = dict(start=start, moves="g1f3 g8f6 b1c3 b8c6 e2e4".split())
        second = dict(start=start, moves="b1c3 b8c6 g1f3 g8f6 d2d4".split())
        _, seen = examples([first], set())
        _, unique = examples([second], seen)
        self.assertEqual(len(unique), 3)
        promotion = dict(start="7k/P7/8/8/8/8/8/7K w - - 0 1", moves=["a7a8n"])
        (_, ids, labels), _ = examples([promotion], set())
        self.assertEqual(ids[0, labels[0]], move_to_index(chess.Move.from_uci("a7a8n")))
