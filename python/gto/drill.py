"""Play-drill logic: random boards, dealing, opponent actions, grading, hand results.
Mirror of src/engine/drill/index.ts.

A drill hand goes like this (the UI drives it, these functions do the math):
  1. random_board()  deal 5 river cards
  2. (solve that spot with the Nash solver)
  3. deal_hands()    give OOP and IP one hand each from their ranges
  4. at each decision: if it's the opponent, sample_action() from the solver's mix
                       for its hand; if it's you, grade() your choice
  5. hand_result()   bb won or lost when someone folds or at showdown
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from typing import List, Sequence, Tuple

from .cards import Card, Combo
from .evaluator import score
from .rng import Rng, rand_int

# (upper bound in % of pot, id, label). A loss below the bound gets that tier.
TIERS: List[Tuple[float, str, str]] = [
    (0.5, "best", "Best"),
    (2.0, "good", "Good"),
    (5.0, "inaccuracy", "Inaccuracy"),
    (15.0, "mistake", "Mistake"),
    (math.inf, "blunder", "Blunder"),
]


def random_board(rng: Rng, dead: Sequence[Card] = ()) -> List[Card]:
    """5 distinct random cards, avoiding `dead`."""
    used = set(dead)
    board: List[Card] = []
    while len(board) < 5:
        c = rand_int(rng, 52)
        if c not in used:
            used.add(c)
            board.append(c)
    return board


def pick_weighted(rng: Rng, weights: Sequence[float]) -> int:
    """Index i with probability weights[i] / sum(weights)."""
    total = sum(weights)
    r = rng() * total
    cum = 0.0
    last = -1
    for i, w in enumerate(weights):
        if w <= 0:
            continue
        cum += w
        last = i
        if r < cum:
            return i
    return last  # only reached through float rounding at the very end


def deal_hands(rng: Rng, oop: Tuple[Sequence[Combo], Sequence[float]],
               ip: Tuple[Sequence[Combo], Sequence[float]]) -> Tuple[int, int]:
    """Deal one hand to each player at realistic frequency: the pair (oop hand, ip hand)
    is drawn with probability proportional to weight_oop x weight_ip, and pairs that share
    a card are impossible. Done in two steps:
      1. pick the OOP hand, weighted by its weight times the IP weight it doesn't block
      2. pick the IP hand among those that don't share a card with it
    Returns indices into each range."""
    oop_c, oop_w = oop
    ip_c, ip_w = ip
    mass = []
    for h, wh in zip(oop_c, oop_w):
        free = sum(wv for v, wv in zip(ip_c, ip_w) if v[0] not in h and v[1] not in h)
        mass.append(wh * free)
    i = pick_weighted(rng, mass)
    h = oop_c[i]
    j = pick_weighted(rng, [wv if v[0] not in h and v[1] not in h else 0.0 for v, wv in zip(ip_c, ip_w)])
    return i, j


def sample_action(rng: Rng, probs: Sequence[float]) -> int:
    """Opponent picks an action with the solver's probabilities for its hand."""
    return pick_weighted(rng, probs)


@dataclass
class Grade:
    best: int  # index of the highest-EV action
    loss: float  # bb given up versus the best action (>= 0)
    loss_pct: float  # loss as % of the pot at this decision
    tier: str  # "best" | "good" | "inaccuracy" | "mistake" | "blunder"


def tier_of(loss_pct: float) -> str:
    for bound, tid, _ in TIERS:
        if loss_pct < bound:
            return tid
    return TIERS[-1][1]


def grade(evs: Sequence[float], chosen: int, pot: float) -> Grade:
    """Compare the chosen action's EV with the best one. When the solver mixes two
    actions their EVs are (nearly) equal, so either choice loses ~0."""
    best = max(range(len(evs)), key=lambda a: (evs[a], -a))  # first action with the top EV
    loss = max(0.0, evs[best] - evs[chosen])
    pct = 100 * loss / pot
    return Grade(best, loss, pct, tier_of(pct))


def hand_result(kind: str, folder: int, contrib: Tuple[float, float], pot: float, hero: int,
                hero_combo: Combo, villain_combo: Combo, board: Sequence[Card]) -> float:
    """Hero's result in bb, same convention as the solver: winning collects the starting
    pot plus the opponent's river chips; losing costs what hero put in on the river.
    kind is "fold" (folder = who folded) or "showdown". hero is 0 (OOP) or 1 (IP)."""
    mine = contrib[hero]
    if kind == "fold":
        return -mine if folder == hero else pot + contrib[folder]
    pot_total = pot + contrib[0] + contrib[1]
    hs, vs = score([*hero_combo, *board]), score([*villain_combo, *board])
    if hs > vs:
        return pot_total - mine
    if hs == vs:
        return pot_total / 2 - mine
    return -mine

