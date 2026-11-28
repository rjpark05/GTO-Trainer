"""Writes tests/fixtures/drill.json: seeded boards, deals, opponent action picks and grades.
The TypeScript tests replay the same seeds and must get identical results.
Run from the repo root:  python3 python/record_drill_fixture.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from gto.drill import deal_hands, grade, random_board, sample_action  # noqa: E402
from gto.ranges import range_combos  # noqa: E402
from gto.rng import mulberry32  # noqa: E402

OOP = "22+,A2s+,K9s+,QTs+,JTs,T9s,98s,ATo+,KJo+"
IP = "55+,A8s+,KTs+,QJs,JTs,AJo+,KQo"

if __name__ == "__main__":
    cases = []
    for seed in range(1, 9):
        rng = mulberry32(seed)
        board = random_board(rng)
        oop, ip = range_combos(OOP, board), range_combos(IP, board)
        i, j = deal_hands(rng, oop, ip)
        probs = [0.2, 0.0, 0.5, 0.3]
        actions = [sample_action(rng, probs) for _ in range(6)]
        cases.append({"seed": seed, "board": board, "deal": [i, j], "actions": actions})
    grades = []
    for evs, chosen, pot in [([1.0, 1.0, 0.2], 1, 10), ([2.0, 1.9, 0.0], 1, 10), ([3.0, 2.0], 1, 10),
                             ([0.0, 5.0, 4.7], 0, 20), ([4.0, 3.9, 3.0], 2, 8)]:
        g = grade(evs, chosen, pot)
        grades.append({"evs": evs, "chosen": chosen, "pot": pot, "best": g.best, "loss": g.loss,
                       "loss_pct": g.loss_pct, "tier": g.tier})
    path = Path(__file__).resolve().parents[1] / "tests" / "fixtures" / "drill.json"
    path.write_text(json.dumps({"oop": OOP, "ip": IP, "cases": cases, "grades": grades}) + "\n")
    print(f"{len(cases)} deals, {len(grades)} grades -> {path}")
