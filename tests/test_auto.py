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
