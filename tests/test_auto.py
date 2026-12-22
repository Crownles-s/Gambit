from unittest import TestCase
from chess_ml_baseline.auto import improves, next_month


class AutoTests(TestCase):
    def test_progression(self):
        self.assertEqual(next_month("2013-12"), "2014-01")
        self.assertEqual(next_month("2013-08"), "2013-09")

    def test_gate(self):
        old = dict(top1=.37, top5=.74, loss=2.1)
        better = dict(top1=.38, top5=.75, loss=2.05)
        self.assertTrue(improves(dict(candidate=better, previous=old)))
        for change in (dict(loss=2.1),dict(top1=.37),dict(top5=.73),dict(loss=float("nan"))):
            self.assertFalse(improves(dict(candidate={**better, **change}, previous=old)))

    def test_archive_with_skippable_frame(self):
        from io import BytesIO
        from pathlib import Path
        from tempfile import TemporaryDirectory
        from unittest.mock import patch
        import zstandard
        from chess_ml_baseline.auto import download
        frame = bytes.fromhex("50 2a 4d 18 04 00 00 00 01 02 03 04")
        response = BytesIO(frame + zstandard.compress(b'[Event "Rated Rapid game"]\n'))
        response.headers = {}
        with TemporaryDirectory() as tmp, patch("chess_ml_baseline.auto.urlopen", return_value=response), \
                patch("chess_ml_baseline.auto.Path", return_value=Path(tmp)):
            self.assertTrue(download("2013-08").is_file())
