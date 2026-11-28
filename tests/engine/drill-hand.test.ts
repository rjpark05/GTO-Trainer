// Plays many full drill hands with random hero actions and checks the rules hold.
import { describe, expect, it } from 'vitest';
import { cardStr } from '@/engine/cards';
import { handResult } from '@/engine/drill';
import { mulberry32 } from '@/engine/rng';
import { heroAct, heroView, prepareSpot, startHand } from '@/features/play/hand';
import { TEMPLATES } from '@/features/play/templates';

describe('drill hands', () => {
  it.each(TEMPLATES.map((t) => [t.name, t] as const))('%s', async (_n, template) => {
    const rng = mulberry32(42);
    const prep = await prepareSpot(template, rng);
    expect(prep.solved.exploitabilityPct).toBeLessThan(0.3);
    let seats = 0;
    for (let n = 0; n < 300; n++) {
      let hand = startHand(prep, rng);
      seats += hand.hero;
      // hands never share a card with each other or the board
      const used = [...hand.combos[0], ...hand.combos[1], ...hand.board];
      expect(new Set(used).size).toBe(9);
      expect(hand.end).toBeUndefined(); // hero always gets at least one decision on the river
      let guard = 0;
      while (!hand.end) {
        const v = heroView(hand);
        expect(v.node.player).toBe(hand.hero);
        expect(v.freqs.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
        // choosing the highest-EV action must always grade as "best"
        const best = v.evs.indexOf(Math.max(...v.evs));
        const pick = rng() < 0.5 ? best : Math.floor(rng() * v.labels.length);
        hand = heroAct(hand, pick, rng);
        const d = hand.decisions[hand.decisions.length - 1];
        if (pick === best) expect(d.grade.tier).toBe('best');
        expect(d.grade.loss).toBeGreaterThanOrEqual(0);
        expect(++guard).toBeLessThan(6);
      }
      // results are zero-sum around the pot: hero + villain = starting pot
      const e = hand.end!;
      const villain = handResult(e.kind, e.folder, e.contrib, template.tree.pot, 1 - hand.hero,
        hand.combos[1 - hand.hero], hand.combos[hand.hero], hand.board);
      expect(e.result + villain).toBeCloseTo(template.tree.pot, 9);
    }
    expect(seats).toBeGreaterThan(100); // both seats come up
    expect(seats).toBeLessThan(200);
    expect(prep.spot.board).toBe(prep.solved.solver.board.map(cardStr).join(''));
  }, 30_000);
});
