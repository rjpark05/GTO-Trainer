import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { cardStr } from '@/engine/cards';
import { CATEGORY_NAMES, categoryOf, score } from '@/engine/eval';
import { mulberry32 } from '@/engine/rng';
import type { RiverSpot } from '@/strategy/solved/river';
import { PlayingCard } from '@/ui/Card';
import { Feedback } from './Feedback';
import { heroAct, heroView, prepareSpot, seatName, startHand, type DrillHand, type PreparedSpot } from './hand';
import { addDecision, addHand, addMistake, emptyTally, isReviewable, loadSaved, save, type MistakeRecord, type Saved } from './stats';
import { StatsPanel } from './StatsPanel';
import { TEMPLATES } from './templates';

export interface ReviewRequest { spot: RiverSpot; path: string[]; hand?: string }

/**
 * River drill against the Nash equilibrium. Each hand: random board, solved in the
 * background; you get a random seat and a hand dealt at realistic frequency; the
 * opponent plays the solver's mix; every one of your actions is graded by EV loss.
 */
export function PlayView({ onReview }: { onReview: (r: ReviewRequest) => void }) {
  const rng = useMemo(() => mulberry32(Date.now() & 0x7fffffff), []);
  const [templateId, setTemplateId] = useState(TEMPLATES[0].id);
  const template = TEMPLATES.find((t) => t.id === templateId)!;
  const [hand, setHand] = useState<DrillHand | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [session, setSession] = useState(emptyTally);
  const [saved, setSaved] = useState<Saved>(loadSaved);
  // The next spot is solved while you play the current one, so "Next hand" is instant.
  const nextSpot = useRef<{ id: string; prep: Promise<PreparedSpot> } | null>(null);

  const prefetch = (id: string) => {
    const t = TEMPLATES.find((x) => x.id === id)!;
    nextSpot.current = { id, prep: prepareSpot(t, rng) };
    nextSpot.current.prep.catch(() => { nextSpot.current = null; });
  };

  const nextHand = async () => {
    setLoading(true);
    setError('');
    try {
      const queued = nextSpot.current?.id === templateId ? nextSpot.current.prep : null;
      nextSpot.current = null;
      const prep = await (queued ?? prepareSpot(template, rng));
      setHand(startHand(prep, rng));
      prefetch(templateId);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const act = (a: number) => {
    if (!hand || hand.end) return;
    const next = heroAct(hand, a, rng);
    const d = next.decisions[next.decisions.length - 1];
    let s = addDecision(session, d.grade.loss, d.grade.lossPct, d.grade.tier);
    let life = addDecision(saved.lifetime, d.grade.loss, d.grade.lossPct, d.grade.tier);
    let mistakes = saved.mistakes;
    if (isReviewable(d.grade.tier)) {
      mistakes = addMistake(mistakes, {
        at: Date.now(), template: hand.prep.template.name, spot: hand.prep.spot, path: d.path,
        seat: seatName(hand.hero) as 'OOP' | 'IP', hand: hand.combos[hand.hero].map(cardStr).join(''),
        chosen: d.actions[d.chosen], best: d.actions[d.grade.best], loss: d.grade.loss, lossPct: d.grade.lossPct, tier: d.grade.tier,
      });
    }
    if (next.end) {
      s = addHand(s, next.end.result);
      life = addHand(life, next.end.result);
    }
    const newSaved = { lifetime: life, mistakes };
    setSession(s);
    setSaved(newSaved);
    save(newSaved);
    setHand(next);
  };

  const resetSaved = () => {
    if (!confirm('Clear all-time stats and the mistake list?')) return;
    const fresh = { lifetime: emptyTally(), mistakes: [] };
    setSaved(fresh);
    save(fresh);
  };

  // Keyboard: 1-4 pick an action, Enter / Space deals the next hand.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select')) return;
      if (!hand || hand.end) {
        if ((e.key === 'Enter' || e.key === ' ') && !loading) { e.preventDefault(); nextHand(); }
        return;
      }
      const n = Number(e.key);
      if (n >= 1 && n <= heroView(hand).labels.length) act(n - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const lastDecision = hand?.decisions[hand.decisions.length - 1];
  const view = hand && !hand.end ? heroView(hand) : null;
  const review = (m: { spot: RiverSpot; path: string[]; hand?: string }) => onReview({ spot: m.spot, path: m.path, hand: m.hand });

  return (
    <section class="play">
      <h2>River drill</h2>
      <p class="muted">
        Play river spots against the Nash equilibrium. Each hand gets a new random board, solved in your browser.
        Every action is graded by how much EV it gives up versus the solver's best play.
      </p>

      <div class="play-controls">
        <label>
          Spot
          <select value={templateId} onChange={(e) => { setTemplateId((e.target as HTMLSelectElement).value); nextSpot.current = null; }}>
            {TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <button class="primary" disabled={loading || (!!hand && !hand.end)} onClick={nextHand}>
          {loading ? 'Solving board…' : hand ? 'Next hand' : 'Deal'}
        </button>
        <span class="muted small">{template.note}</span>
      </div>
      {error && <p class="error" role="alert">{error}</p>}

      <div class="play-layout">
        <div class="play-main">
          {hand ? <Table hand={hand} /> : <p class="muted table-empty">Press Deal to start. Keys: 1-4 choose an action, Enter deals.</p>}

          {view && (
            <div class="action-bar">
              <span class="muted">
                Your move{view.toCall > 0 ? `: ${view.toCall.toFixed(1)} bb to call` : ''}
              </span>
              {view.labels.map((label, a) => (
                <button key={a} class="act" onClick={() => act(a)}>
                  <kbd>{a + 1}</kbd> {label}
                </button>
              ))}
            </div>
          )}

          {hand?.end && <Result hand={hand} />}
          {lastDecision && hand && (
            <Feedback d={lastDecision} onReview={() => review({ spot: hand.prep.spot, path: lastDecision.path, hand: hand.combos[hand.hero].map(cardStr).join('') })} />
          )}
          {hand && hand.decisions.length > 1 && hand.end && (
            <p class="muted small">
              This hand: {hand.decisions.map((d) => `${d.actions[d.chosen]} (−${d.grade.loss.toFixed(2)} bb)`).join(' → ')}
            </p>
          )}
        </div>
        <StatsPanel session={session} lifetime={saved.lifetime} mistakes={saved.mistakes} onReview={review} onReset={resetSaved} />
      </div>
    </section>
  );
}

function Table({ hand }: { hand: DrillHand }) {
  const { solver } = hand.prep.solved;
  const villain = 1 - hand.hero;
  const contrib = hand.end ? hand.end.contrib : solver.nodes[hand.nodeId].contrib;
  // After a fold the unmatched part of the last bet goes back, so show only what was won.
  const pot = hand.end?.kind === 'fold'
    ? solver.cfg.pot + 2 * Math.min(contrib[0], contrib[1])
    : solver.cfg.pot + contrib[0] + contrib[1];
  const show = !!hand.end;
  return (
    <div class="felt">
      <div class="seat">
        <span class="seat-name">Opponent · {seatName(villain)}</span>
        <span class="cards">
          <PlayingCard card={show ? hand.combos[villain][0] : null} small />
          <PlayingCard card={show ? hand.combos[villain][1] : null} small />
        </span>
        {contrib[villain] > 0 && <span class="bet">{contrib[villain].toFixed(1)}</span>}
      </div>
      <div class="board-row">
        {hand.board.map((c) => <PlayingCard key={c} card={c} />)}
        <span class="pot">Pot {pot.toFixed(1)} bb</span>
      </div>
      <div class="seat">
        <span class="seat-name">You · {seatName(hand.hero)}</span>
        <span class="cards">
          <PlayingCard card={hand.combos[hand.hero][0]} />
          <PlayingCard card={hand.combos[hand.hero][1]} />
        </span>
        {contrib[hand.hero] > 0 && <span class="bet">{contrib[hand.hero].toFixed(1)}</span>}
      </div>
      <ol class="action-log">
        {hand.log.map((e, i) => (
          <li key={i} class={e.player === hand.hero ? 'mine' : ''}>
            {e.player === hand.hero ? 'You' : 'Opponent'} ({seatName(e.player)}): {e.text}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Result({ hand }: { hand: DrillHand }) {
  const end = hand.end!;
  const name = (p: number) => CATEGORY_NAMES[categoryOf(score([...hand.combos[p], ...hand.board]))];
  const how = end.kind === 'fold'
    ? end.folder === hand.hero ? 'You folded.' : 'Opponent folded.'
    : `Showdown: your ${name(hand.hero)} vs ${name(1 - hand.hero)}.`;
  const r = end.result;
  return (
    <p class={`result ${r > 0 ? 'win' : r < 0 ? 'lose' : ''}`}>
      {how} {r > 0 ? `You win ${r.toFixed(1)} bb.` : r < 0 ? `You lose ${(-r).toFixed(1)} bb.` : 'You break even.'}
      <span class="muted small"> (Counting from the start of the river: winning collects the pot.)</span>
    </p>
  );
}
