"""Drill logic: dealing frequencies, grading tiers, hand results.
Run from the repo root:  python3 -m unittest discover -s python
"""
import json
import unittest
from collections import Counter
from pathlib import Path

from gto.cards import parse_cards
from gto.drill import deal_hands, grade, hand_result, random_board, sample_action, tier_of
from gto.ranges import range_combos
from gto.rng import mulberry32

FIXTURES = Path(__file__).resolve().parents[2] / "tests" / "fixtures"


class TestDealing(unittest.TestCase):
    def test_board_is_five_distinct_cards(self):
        rng = mulberry32(3)
        for _ in range(200):
            b = random_board(rng, dead=[0, 1])
            self.assertEqual(len(set(b)), 5)
            self.assertNotIn(0, b)

    def test_no_shared_cards_and_weights_respected(self):
        board = parse_cards("2c3d7h9sJc")
        oop = range_combos("AA,KK:0.25", board)  # AA should come up 4x as often as KK
        ip = range_combos("QQ", board)
        rng = mulberry32(11)
        counts = Counter()
        for _ in range(4000):
            i, j = deal_hands(rng, oop, ip)
            h, v = oop[0][i], ip[0][j]
            self.assertFalse(set(h) & set(v))
            counts[h[0] >> 2] += 1
        ratio = counts[12] / counts[11]
        self.assertAlmostEqual(ratio, 4.0, delta=0.5)

    def test_blockers_shift_frequencies(self):
        # IP only has AhKh. OOP hands holding Ah or Kh can never be dealt.
        board = parse_cards("2c3d7h9sJc")
        oop = range_combos("AK", board)
        ip = range_combos("AhKh", board)
        rng = mulberry32(2)
        for _ in range(500):
            i, _ = deal_hands(rng, oop, ip)
            self.assertFalse({parse_cards("Ah")[0], parse_cards("Kh")[0]} & set(oop[0][i]))

    def test_sample_action_frequencies(self):
        rng = mulberry32(9)
        counts = Counter(sample_action(rng, [0.25, 0.0, 0.75]) for _ in range(8000))
        self.assertEqual(counts[1], 0)
        self.assertAlmostEqual(counts[2] / 8000, 0.75, delta=0.02)


class TestGrading(unittest.TestCase):
    def test_mixed_actions_are_both_best(self):
        g = grade([2.0, 2.0, 0.5], 1, 10)
        self.assertEqual(g.tier, "best")
        self.assertEqual(g.loss, 0.0)

    def test_tiers(self):
        self.assertEqual([tier_of(x) for x in [0, 0.49, 0.5, 1.9, 2, 4.9, 5, 14.9, 15, 80]],
                         ["best", "best", "good", "good", "inaccuracy", "inaccuracy",
                          "mistake", "mistake", "blunder", "blunder"])

    def test_loss_in_pct_of_pot(self):
        g = grade([3.0, 2.0], 1, 10)
        self.assertEqual((g.best, g.loss, g.loss_pct, g.tier), (0, 1.0, 10.0, "mistake"))


class TestHandResult(unittest.TestCase):
    board = parse_cards("KsQd7h4c2s")
    kk, qj = (parse_cards("KcKd"), parse_cards("QhJh"))

    def test_fold(self):
        # IP bet 10 into 10, OOP folded: IP (hero=1) wins the 10 bb pot
        self.assertEqual(hand_result("fold", 0, (0, 10), 10, 1, self.kk, self.qj, self.board), 10)
        self.assertEqual(hand_result("fold", 0, (0, 10), 10, 0, self.qj, self.kk, self.board), 0)

    def test_showdown(self):
        self.assertEqual(hand_result("showdown", -1, (10, 10), 10, 1, self.kk, self.qj, self.board), 20)
        self.assertEqual(hand_result("showdown", -1, (10, 10), 10, 0, self.qj, self.kk, self.board), -10)

    def test_split(self):
        board = parse_cards("AsKsQsJsTs")  # royal flush on board: everyone splits
        self.assertEqual(hand_result("showdown", -1, (5, 5), 10, 0, self.kk, self.qj, board), 5)


class TestFixture(unittest.TestCase):
    """Same seeds as tests/engine/drill.test.ts."""

    def test_matches_fixture(self):
        fx = json.loads((FIXTURES / "drill.json").read_text())
        for case in fx["cases"]:
            rng = mulberry32(case["seed"])
            board = random_board(rng)
            self.assertEqual(board, case["board"])
            oop, ip = range_combos(fx["oop"], board), range_combos(fx["ip"], board)
            self.assertEqual(list(deal_hands(rng, oop, ip)), case["deal"])
            self.assertEqual([sample_action(rng, [0.2, 0.0, 0.5, 0.3]) for _ in range(6)], case["actions"])
        for g in fx["grades"]:
            got = grade(g["evs"], g["chosen"], g["pot"])
            self.assertEqual((got.best, got.tier), (g["best"], g["tier"]))
            self.assertAlmostEqual(got.loss_pct, g["loss_pct"], places=12)


if __name__ == "__main__":
    unittest.main()
