// One drill hand, step by step. Pure functions: each returns a new DrillHand.
//   prepareSpot()  random board + solve (can run in the background before the hand)
//   startHand()    deal, pick hero's seat, let the opponent act until it's hero's turn
//   heroAct()      grade hero's action, apply it, let the opponent respond
// Math (dealing, sampling, grading, payoffs) lives in src/engine/drill (+ Python mirror).

import { cardStr, type Card, type Combo } from '@/engine/cards';
import { dealHands, grade, handResult, randomBoard, sampleAction, type Grade } from '@/engine/drill';
import type { Rng } from '@/engine/rng';
import { actionLabel, type TreeNode } from '@/engine/solver';
import { solveRiver, type RiverSpot, type SolvedRiver } from '@/strategy/solved/river';
import type { DrillTemplate } from './templates';

export interface PreparedSpot { template: DrillTemplate; spot: RiverSpot; solved: SolvedRiver }

export interface LogEntry { player: number; action: string; text: string }

export interface Decision {
  nodeId: number;
  path: string[];
  pot: number; // bb in the middle at this decision
  actions: string[]; // action labels, e.g. "Bet 75% (9)"
  freqs: number[]; // solver mix for hero's hand
  evs: number[]; // EV of each action for hero's hand, bb
  chosen: number;
  grade: Grade;
}

export interface DrillHand {
  prep: PreparedSpot;
  board: Card[];
  hero: number; // 0 = OOP, 1 = IP
  combos: [Combo, Combo]; // [OOP hand, IP hand]
  idx: [number, number]; // index of each hand in its range
  nodeId: number; // current decision (meaningless once `end` is set)
  log: LogEntry[];
  decisions: Decision[];
  end?: { kind: 'fold' | 'showdown'; folder: number; result: number; contrib: [number, number] };
}

export const seatName = (p: number) => (p === 0 ? 'OOP' : 'IP');

export async function prepareSpot(template: DrillTemplate, rng: Rng): Promise<PreparedSpot> {
  const board = randomBoard(rng);
  const spot: RiverSpot = { board: board.map(cardStr).join(''), oop: template.oop, ip: template.ip, tree: template.tree };
  const solved = await solveRiver(spot);
  return { template, spot, solved };
}

export function startHand(prep: PreparedSpot, rng: Rng): DrillHand {
  const { solver } = prep.solved;
  const [i, j] = dealHands(rng, solver.ranges[0], solver.ranges[1]);
  const hand: DrillHand = {
    prep,
    board: solver.board,
    hero: rng() < 0.5 ? 0 : 1,
    combos: [solver.ranges[0].combos[i], solver.ranges[1].combos[j]],
    idx: [i, j],
    nodeId: 0,
    log: [],
    decisions: [],
  };
  return advance(hand, solver.root, rng);
}

/** Hero's current options with the solver's numbers for hero's hand (for the feedback card). */
export function heroView(hand: DrillHand) {
  const { solver, report } = hand.prep.solved;
  const node = solver.nodes[hand.nodeId];
  const rep = report.get(node.id)!;
  const A = node.actions.length, h = hand.idx[hand.hero];
  return {
    node,
    pot: solver.cfg.pot + node.contrib[0] + node.contrib[1],
    toCall: node.contrib[1 - hand.hero] - node.contrib[hand.hero],
    labels: node.actions.map((a, k) => describe(a, node.children[k], node.player)),
    freqs: node.actions.map((_, a) => rep.strategy[h * A + a]),
    evs: node.actions.map((_, a) => rep.ev[h * A + a]),
  };
}

export function heroAct(hand: DrillHand, action: number, rng: Rng): DrillHand {
  const v = heroView(hand);
  const decision: Decision = {
    nodeId: v.node.id, path: v.node.path, pot: v.pot, actions: v.labels, freqs: v.freqs, evs: v.evs,
    chosen: action, grade: grade(v.evs, action, v.pot),
  };
  const next: DrillHand = {
    ...hand,
    decisions: [...hand.decisions, decision],
    log: [...hand.log, { player: hand.hero, action: v.node.actions[action], text: v.labels[action] }],
  };
  return advance(next, v.node.children[action], rng);
}

/** Move to `node`; while it's the opponent's turn, sample its action from the solver. */
function advance(hand: DrillHand, node: TreeNode, rng: Rng): DrillHand {
  const { solver, report } = hand.prep.solved;
  const log = [...hand.log];
  while (node.kind === 'action' && node.player !== hand.hero) {
    const rep = report.get(node.id)!;
    const A = node.actions.length, h = hand.idx[node.player];
    const a = sampleAction(rng, Array.from({ length: A }, (_, k) => rep.strategy[h * A + k]));
    log.push({ player: node.player, action: node.actions[a], text: describe(node.actions[a], node.children[a], node.player) });
    node = node.children[a];
  }
  if (node.kind === 'action') return { ...hand, log, nodeId: node.id };
  const result = handResult(node.kind, node.player, node.contrib, solver.cfg.pot, hand.hero,
    hand.combos[hand.hero], hand.combos[1 - hand.hero], hand.board);
  return { ...hand, log, end: { kind: node.kind, folder: node.player, result, contrib: node.contrib } };
}

function describe(action: string, child: TreeNode, player: number): string {
  if (action === 'x' || action === 'f' || action === 'c') return actionLabel(action);
  const amt = Math.round(child.contrib[player] * 10) / 10;
  return action === 'allin' ? `All-in (${amt})` : `${actionLabel(action)} (${amt})`;
}
