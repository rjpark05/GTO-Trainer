// Drill templates: ranges + bet sizes. Each hand deals a new random river board for them.
// The ranges are hand-written examples of where each spot tends to end up by the river,
// not derived from earlier streets. The solver's answer is exact for these ranges.
import type { TreeConfig } from '@/engine/solver';

export interface DrillTemplate { id: string; name: string; note: string; oop: string; ip: string; tree: TreeConfig }

export const TEMPLATES: DrillTemplate[] = [
  {
    id: 'srp-btn-bb',
    name: 'Single-raised pot, BB vs BTN',
    note: 'Wide ranges, 12 bb pot, 40 bb behind. OOP can bet half pot; IP can bet a third or three quarters.',
    oop: '22+,A2s+,K5s+,Q8s+,J8s+,T8s+,97s+,86s+,75s+,65s,54s,A8o+,KTo+,QTo+,JTo',
    ip: '22+,A2s+,K8s+,Q9s+,J9s+,T8s+,98s,87s,76s,65s,ATo+,KJo+,QJo',
    tree: { pot: 12, stack: 40, oop_bets: [0.5], ip_bets: [0.33, 0.75], raises: [0.75], max_raises: 1, allin: true },
  },
  {
    id: '3bet-pot',
    name: '3-bet pot, low stack-to-pot',
    note: 'Tighter ranges, 40 bb pot, 60 bb behind: bets get you close to all-in.',
    oop: '77+,A9s+,KTs+,QTs+,JTs,T9s,98s,AQo+,KQo',
    ip: '99+,ATs+,KJs+,QJs,A5s,A4s,AKo,AQo',
    tree: { pot: 40, stack: 60, oop_bets: [0.33], ip_bets: [0.33, 0.75], raises: [], max_raises: 0, allin: true },
  },
  {
    id: 'deep-overbet',
    name: 'Deep stacks with overbets',
    note: '10 bb pot, 100 bb behind. IP can bet 75% or 150% of the pot, so polar hands get big.',
    oop: '22+,A2s+,K9s+,QTs+,JTs,T9s,98s,87s,ATo+,KJo+',
    ip: '22+,A2s+,KTs+,QTs+,J9s+,T9s,98s,87s,76s,AJo+,KQo',
    tree: { pot: 10, stack: 100, oop_bets: [0.5], ip_bets: [0.75, 1.5], raises: [1.0], max_raises: 1, allin: false },
  },
];
