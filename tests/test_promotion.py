import unittest
from pathlib import Path
import sys
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from promote import compare


class PromotionTests(unittest.TestCase):
    def test_tie_and_uncertainty_keep_champion(self):
        a = np.full((5, 50, 2), 0.5)
        self.assertFalse(compare(a, a)["promoted"])
        b = a.copy()
        b[:, 0, :] = 1
        self.assertFalse(compare(a, b)["promoted"])

    def test_breadth_and_positive_lower_bound_required(self):
        a = np.full((5, 50, 2), 0.5)
        b = a.copy()
        b[:2, :, :] = 1
        self.assertFalse(compare(a, b)["promoted"])
        b[2, :, :] = 1
        self.assertTrue(compare(a, b)["promoted"])
        self.assertFalse(compare(b, a)["promoted"])
