import unittest
from ml.main import Request, evaluate


class Baseline(unittest.TestCase):
    def test_flat(self):
        for h in (1, 5, 10, 21, 63, 126, 252):
            result = evaluate(Request(closes=[10]*800, days=h))
            self.assertEqual(result["mae"], 0)
            self.assertIsNone(result["target"])

    def test_future_isolated(self):
        prices = [20+i/100 for i in range(800)]
        before = evaluate(Request(closes=prices, days=5))
        prices[-1] = 1000
        after = evaluate(Request(closes=prices, days=5))
        self.assertEqual(before["history"][-1][0], after["history"][-1][0])
        self.assertNotEqual(before["mae"], after["mae"])
