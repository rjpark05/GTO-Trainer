// Play-drill logic. Mirror: python/gto/drill.py (its docstring walks through a drill hand).

import type { Card, Combo } from '@/engine/cards';
import { score } from '@/engine/eval';
import type { WeightedRange } from '@/engine/ranges';
import { randInt, type Rng } from '@/engine/rng';

export type TierId = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

/** A loss (in % of pot) below `under` gets this tier. */
export const TIERS: { under: number; id: TierId; label: string }[] = [
  { under: 0.5, id: 'best', label: 'Best' },
  { under: 2, id: 'good', label: 'Good' },
  { under: 5, id: 'inaccuracy', label: 'Inaccuracy' },
  { under: 15, id: 'mistake', label: 'Mistake' },
  { under: Infinity, id: 'blunder', label: 'Blunder' },
];

export function randomBoard(rng: Rng, dead: Iterable<Card> = []): Card[] {
  const used = new Set(dead);
  const board: Card[] = [];
  while (board.length < 5) {
    const c = randInt(rng, 52);
    if (!used.has(c)) { used.add(c); board.push(c); }
  }
  return board;
}

/** Index i with probability weights[i] / sum. */
export function pickWeighted(rng: Rng, weights: ArrayLike<number>): number {
  let total = 0;
  for (let i = 0; i < weights.length; i++) total += weights[i];
  const r = rng() * total;
  let cum = 0, last = -1;
  for (let i = 0; i < weights.length; i++) {
    if (weights[i] <= 0) continue;
    cum += weights[i];
    last = i;
    if (r < cum) return i;
  }
  return last;
}

const shares = (a: Combo, b: Combo) => a[0] === b[0] || a[0] === b[1] || a[1] === b[0] || a[1] === b[1];

/** One hand each at realistic frequency (pairs weighted by w_oop x w_ip, no shared cards). */
export function dealHands(rng: Rng, oop: WeightedRange, ip: WeightedRange): [number, number] {
  const mass = oop.combos.map((h, i) => {
    let free = 0;
    ip.combos.forEach((v, j) => { if (!shares(h, v)) free += ip.weights[j]; });
    return oop.weights[i] * free;
  });
  const i = pickWeighted(rng, mass);
  const h = oop.combos[i];
  const j = pickWeighted(rng, ip.combos.map((v, k) => (shares(h, v) ? 0 : ip.weights[k])));
  return [i, j];
}

export const sampleAction = (rng: Rng, probs: ArrayLike<number>) => pickWeighted(rng, probs);

export interface Grade {
  best: number;
  loss: number; // bb
  lossPct: number; // % of pot
  tier: TierId;
}

export function tierOf(lossPct: number): TierId {
  return TIERS.find((t) => lossPct < t.under)?.id ?? 'blunder';
}

export function grade(evs: ArrayLike<number>, chosen: number, pot: number): Grade {
  let best = 0;
  for (let a = 1; a < evs.length; a++) if (evs[a] > evs[best]) best = a;
  const loss = Math.max(0, evs[best] - evs[chosen]);
  const lossPct = (100 * loss) / pot;
  return { best, loss, lossPct, tier: tierOf(lossPct) };
}

/** Hero's result in bb (solver convention: winner collects pot + opponent's river chips). */
export function handResult(
  kind: 'fold' | 'showdown', folder: number, contrib: [number, number], pot: number, hero: number,
  heroCombo: Combo, villainCombo: Combo, board: Card[],
): number {
  const mine = contrib[hero];
  if (kind === 'fold') return folder === hero ? -mine : pot + contrib[folder];
  const potTotal = pot + contrib[0] + contrib[1];
  const hs = score([...heroCombo, ...board]), vs = score([...villainCombo, ...board]);
  if (hs > vs) return potTotal - mine;
  if (hs === vs) return potTotal / 2 - mine;
  return -mine;
}
