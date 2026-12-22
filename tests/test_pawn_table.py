"""Cross-check the generated pawn table against python-chess legal moves."""

from pathlib import Path
import base64, json, random, unittest
import chess, zstandard


class PawnTable(unittest.TestCase):
    def test_retrograde_consistency(self):
        encoded = json.loads(Path("src/endingData.json").read_text())["data"]
        data = zstandard.ZstdDecompressor().decompress(base64.b64decode(encoded))
        span = 64**3 * 2
        self.assertEqual(len(data), 3 * span)
        self.assertEqual(sum(0 < x < 255 for x in data[2 * span :]), 222564)

        def probe(b):
            for index, kind in enumerate([chess.ROOK, chess.QUEEN, chess.PAWN]):
                for piece in b.pieces(kind, chess.WHITE):
                    return data[
                        index * span
                        + (
                            (b.king(chess.WHITE) * 64 + b.king(chess.BLACK)) * 64
                            + piece
                        )
                        * 2
                        + int(not b.turn)
                    ]
            return 0

        rng = random.Random(332)
        for _ in range(2000):
            b = chess.Board(None)
            a, k, p = rng.sample(range(64), 3)
            b.set_piece_at(a, chess.Piece(chess.KING, chess.WHITE))
            b.set_piece_at(k, chess.Piece(chess.KING, chess.BLACK))
            b.set_piece_at(p, chess.Piece(chess.PAWN, chess.WHITE))
            b.turn = rng.choice([chess.WHITE, chess.BLACK])
            if not b.is_valid():
                self.assertEqual(probe(b), 255)
                continue
            outcomes = []
            for m in list(b.legal_moves):
                b.push(m)
                score = probe(b)
                b.pop()
                self.assertNotEqual(score, 255)
                outcomes.append(
                    0 if not score else 2 if m.from_square == p else 1 + score
                )
            expected = (
                min((n for n in outcomes if n), default=0)
                if b.turn
                else (max(outcomes) if outcomes and all(outcomes) else 0)
            )
            self.assertEqual(probe(b), expected, b.fen())
