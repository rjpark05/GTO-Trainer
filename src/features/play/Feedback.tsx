import { TIERS } from '@/engine/drill';
import { pct } from '@/ui/actions';
import type { Decision } from './hand';

export const tierLabel = (id: string) => TIERS.find((t) => t.id === id)?.label ?? id;

/** Grade for the decision just made: rating, EV lost, and the solver's numbers for this hand. */
export function Feedback({ d, onReview }: { d: Decision; onReview?: () => void }) {
  const { grade: g } = d;
  return (
    <div class={`feedback tier-${g.tier}`} role="status">
      <div class="feedback-head">
        <span class={`tier-badge tier-${g.tier}`}>{tierLabel(g.tier)}</span>
        <span>
          You: <strong>{d.actions[d.chosen]}</strong>
          {g.best !== d.chosen && <> · Best: <strong>{d.actions[g.best]}</strong></>}
        </span>
        <span class="muted">
          {g.loss < 0.005 ? 'No EV lost' : `Lost ${g.loss.toFixed(2)} bb (${g.lossPct.toFixed(1)}% of pot)`}
        </span>
        {onReview && <button class="link" onClick={onReview}>Review in Solver</button>}
      </div>
      <table>
        <thead>
          <tr><th>Action</th><th>Solver plays it</th><th>EV for your hand</th></tr>
        </thead>
        <tbody>
          {d.actions.map((label, a) => (
            <tr key={a} class={a === d.chosen ? 'chosen' : ''}>
              <td>{label}{a === g.best ? ' ★' : ''}</td>
              <td>{pct(d.freqs[a], 0)}</td>
              <td>{d.evs[a].toFixed(2)} bb</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
