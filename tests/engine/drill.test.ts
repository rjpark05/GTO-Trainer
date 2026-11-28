// Mirror of python/tests/test_drill.py. Replays the seeds in tests/fixtures/drill.json
// (written by python/record_drill_fixture.py) and must get identical results.
import { describe, expect, it } from 'vitest';
import { parseCard, type Card } from '@/engine/cards';
import { dealHands, grade, handResult, randomBoard, sampleAction, tierOf } from '@/engine/drill';
import { rangeCombos } from '@/engine/ranges';
import { mulberry32 } from '@/engine/rng';
import drillJson from '../fixtures/drill.json';

const cards = (s: string): Card[] => s.match(/../g)!.map(parseCard);
const fx = drillJson as {
  oop: string; ip: string;
  cases: { seed: number; board: number[]; deal: number[]; actions: number[] }[];
  grades: { evs: number[]; chosen: number; pot: number; best: number; loss_pct: number; tier: string }[];
};

describe('drill matches Python', () => {
  it('boards, deals and action samples', () => {
    for (const c of fx.cases) {
      const rng = mulberry32(c.seed);
      const board = randomBoard(rng);
      expect(board).toEqual(c.board);
      expect(dealHands(rng, rangeCombos(fx.oop, board), rangeCombos(fx.ip, board))).toEqual(c.deal);
      expect(Array.from({ length: 6 }, () => sampleAction(rng, [0.2, 0, 0.5, 0.3]))).toEqual(c.actions);
    }
  });

  it('grades', () => {
    for (const g of fx.grades) {
      const got = grade(g.evs, g.chosen, g.pot);
      expect([got.best, got.tier]).toEqual([g.best, g.tier]);
      expect(got.lossPct).toBeCloseTo(g.loss_pct, 12);
    }
  });
});

describe('drill logic', () => {
  it('tiers', () => {
    expect([0, 0.49, 0.5, 1.9, 2, 4.9, 5, 14.9, 15, 80].map(tierOf)).toEqual([
      'best', 'best', 'good', 'good', 'inaccuracy', 'inaccuracy', 'mistake', 'mistake', 'blunder', 'blunder',
    ]);
  });

  it('hand results', () => {
    const board = cards('KsQd7h4c2s'), kk = cards('KcKd') as [Card, Card], qj = cards('QhJh') as [Card, Card];
    expect(handResult('fold', 0, [0, 10], 10, 1, kk, qj, board)).toBe(10);
    expect(handResult('showdown', -1, [10, 10], 10, 1, kk, qj, board)).toBe(20);
    expect(handResult('showdown', -1, [10, 10], 10, 0, qj, kk, board)).toBe(-10);
    expect(handResult('showdown', -1, [5, 5], 10, 0, kk, qj, cards('AsKsQsJsTs'))).toBe(5);
  });

  it('never deals overlapping hands', () => {
    const board = cards('2c3d7h9sJc');
    const oop = rangeCombos('AK,AA', board), ip = rangeCombos('AhKh,KK', board);
    const rng = mulberry32(4);
    for (let n = 0; n < 500; n++) {
      const [i, j] = dealHands(rng, oop, ip);
      const h = oop.combos[i], v = ip.combos[j];
      expect(h.some((c) => v.includes(c))).toBe(false);
    }
  });
});
