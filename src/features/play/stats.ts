// Drill scorekeeping. Session stats live in memory; all-time stats and recent mistakes are
// saved in this browser (localStorage) so they survive a reload. Storage can be missing or
// blocked (private windows), so every read/write is wrapped and the drill works without it.
import { TIERS, type TierId } from '@/engine/drill';
import type { RiverSpot } from '@/strategy/solved/river';

export interface Tally { decisions: number; totalLoss: number; totalLossPct: number; hands: number; net: number; tiers: Record<TierId, number> }

export interface MistakeRecord {
  at: number; // timestamp
  template: string;
  spot: RiverSpot; // exact spot, so it can be re-solved in the Solver tab
  path: string[]; // the decision's position in the tree
  seat: 'OOP' | 'IP';
  hand: string; // e.g. "AhKd"
  chosen: string;
  best: string;
  loss: number;
  lossPct: number;
  tier: TierId;
}

export interface Saved { lifetime: Tally; mistakes: MistakeRecord[] }

const KEY = 'gto-trainer.drill.v1';
const MAX_MISTAKES = 30;

export const emptyTally = (): Tally => ({
  decisions: 0, totalLoss: 0, totalLossPct: 0, hands: 0, net: 0,
  tiers: Object.fromEntries(TIERS.map((t) => [t.id, 0])) as Record<TierId, number>,
});

export function loadSaved(): Saved {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw) as Saved;
      if (s && s.lifetime && Array.isArray(s.mistakes)) return s;
    }
  } catch { /* storage unavailable: start fresh */ }
  return { lifetime: emptyTally(), mistakes: [] };
}

export function save(s: Saved): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

export function addDecision(t: Tally, loss: number, lossPct: number, tier: TierId): Tally {
  return {
    ...t, decisions: t.decisions + 1, totalLoss: t.totalLoss + loss, totalLossPct: t.totalLossPct + lossPct,
    tiers: { ...t.tiers, [tier]: t.tiers[tier] + 1 },
  };
}

export const addHand = (t: Tally, result: number): Tally => ({ ...t, hands: t.hands + 1, net: t.net + result });

/** Inaccuracies and worse go on the review list, newest first. */
export const isReviewable = (tier: TierId) => tier === 'inaccuracy' || tier === 'mistake' || tier === 'blunder';

export const addMistake = (list: MistakeRecord[], m: MistakeRecord) => [m, ...list].slice(0, MAX_MISTAKES);
