from importlib.resources import files
import io
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import chess
import numpy as np
import zstandard

from chess_dataset_builder.builder import Options, build_dataset, open_pgn


def sample_bytes():
    return files("chess_dataset_builder").joinpath("sample.pgn").read_bytes()


def read_rows(path):
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines()]


class BuilderTests(unittest.TestCase):
    def test_exports_position_before_move_and_matching_tensors(self):
        with TemporaryDirectory() as temporary:
            output = Path(temporary) / "build"
            manifest = build_dataset(
                io.StringIO(sample_bytes().decode()), output, Options(shard_size=4)
            )
            self.assertEqual(manifest["games_accepted"], 3)
            self.assertEqual(manifest["encoding_version"], 1)
            self.assertEqual(manifest["move_count"], 20480)
            games_by_split = {}
            labels = {}
            for split, stats in manifest["splits"].items():
                rows = read_rows(output / stats["jsonl"])
                games_by_split[split] = {row["game_id"] for row in rows}
                for row in rows:
                    board = chess.Board(row["fen"])
                    self.assertIn(chess.Move.from_uci(row["move_uci"]), board.legal_moves)
                    labels[row["move_uci"]] = row["move_index"]
                offset = 0
                for shard in stats["shards"]:
                    with np.load(output / shard, allow_pickle=False) as saved:
                        count = len(saved["move_indices"])
                        self.assertLessEqual(count, 4)
                        self.assertEqual(saved["boards"].shape, (count, 8, 8, 18))
                        self.assertEqual(saved["boards"].dtype, np.uint8)
                        for i, row in enumerate(rows[offset : offset + count]):
                            self.assertEqual(int(saved["move_indices"][i]), row["move_index"])
                            self.assertEqual(saved["game_ids"][i].decode(), row["game_id"])
                            self.assertEqual(int(saved["plies"][i]), row["ply"])
                            if row["move_uci"] == "e2e4":
                                self.assertEqual(row["fen"], chess.STARTING_FEN)
                                self.assertEqual(saved["boards"][i, 6, 4, 0], 1)
                                self.assertEqual(saved["boards"][i, 4, 4, 0], 0)
                            if row["move_uci"] == "e7e5":
                                self.assertTrue(row["fen"].split()[3] == "e3")
                                self.assertEqual(saved["boards"][i, 5, 4, 17], 1)
                        offset += count
                self.assertEqual(len(rows), offset)
            self.assertFalse(games_by_split["train"] & games_by_split["validation"])
            self.assertEqual(sum(s["examples"] for s in manifest["splits"].values()), 13)
            self.assertEqual(labels["e2e4"], 3980)
            self.assertEqual(labels["a7a8q"], 15644)

    def test_filters_and_concatenated_zstd_frames_match_plain_pgn(self):
        with TemporaryDirectory() as temporary:
            root = Path(temporary)
            data = sample_bytes()
            pgn = root / "sample.pgn"
            pgn.write_bytes(data)
            compressed = root / "sample.pgn.zst"
            encoder = zstandard.ZstdCompressor()
            compressed.write_bytes(encoder.compress(data[:95]) + encoder.compress(data[95:]))
            options = Options(output_format="jsonl", min_elo=1500, min_base_seconds=800)
            for i, path in enumerate((pgn, compressed)):
                with open_pgn(path) as stream:
                    manifest = build_dataset(stream, root / str(i), options)
                self.assertEqual(manifest["games_accepted"], 1)
                self.assertEqual(manifest["rejected"], {"below_min_base_seconds": 1, "outside_elo_range": 1})
            for name in ("manifest.json", "train.jsonl", "validation.jsonl"):
                self.assertEqual((root / "0" / name).read_bytes(), (root / "1" / name).read_bytes())

    def test_exact_duplicates_stay_together(self):
        text = sample_bytes().decode().split('[Event "Sample 2"]')[0]
        with TemporaryDirectory() as temporary:
            output = Path(temporary) / "build"
            manifest = build_dataset(io.StringIO(text + text), output)
            self.assertEqual(sorted(split["games"] for split in manifest["splits"].values()), [0, 2])

    def test_skips_illegal_moves_and_limits_accepted_games(self):
        broken = '[Event "Bad"]\n\n1. e4 e5 2. Ke3 *\n\n'
        with TemporaryDirectory() as temporary:
            output = Path(temporary) / "build"
            manifest = build_dataset(
                io.StringIO(broken + sample_bytes().decode()), output,
                Options(max_games=1, output_format="npz"),
            )
            self.assertEqual(manifest["games_read"], 2)
            self.assertEqual(manifest["games_accepted"], 1)
            self.assertEqual(manifest["rejected"], {"parse_error": 1})
            self.assertFalse(list(output.glob("*.jsonl")))

    def test_refuses_existing_output_directory(self):
        with TemporaryDirectory() as temporary:
            output = Path(temporary)
            keep = output / "keep.txt"
            keep.write_text("existing content")
            with self.assertRaises(FileExistsError):
                build_dataset(io.StringIO(""), output)
            self.assertEqual(keep.read_text(), "existing content")
