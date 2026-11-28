import { TIERS } from '@/engine/drill';
import type { MistakeRecord, Tally } from './stats';
import { tierLabel } from './Feedback';

function TallyRow({ title, t }: { title: string; t: Tally }) {
  const avg = t.decisions ? t.totalLoss / t.decisions : 0;
  const avgPct = t.decisions ? t.totalLossPct / t.decisions : 0;
  return (
    <div class="tally">
      <h4>{title}</h4>
      <p>
        {t.hands} hands · {t.decisions} decisions · avg loss <strong>{avg.toFixed(2)} bb</strong> ({avgPct.toFixed(1)}% pot)
        · net {t.net >= 0 ? '+' : ''}{t.net.toFixed(1)} bb
      </p>
      <ul class="tier-counts">
        {TIERS.map((x) => (
          <li key={x.id}><span class={`tier-badge tier-${x.id}`}>{x.label}</span> {t.tiers[x.id] ?? 0}</li>
        ))}
      </ul>
    </div>
  );
}

interface Props {
  session: Tally;
  lifetime: Tally;
  mistakes: MistakeRecord[];
  onReview: (m: MistakeRecord) => void;
  onReset: () => void;
}

export function StatsPanel({ session, lifetime, mistakes, onReview, onReset }: Props) {
  return (
    <aside class="stats-panel">
      <TallyRow title="This session" t={session} />
      <TallyRow title="All time (this browser)" t={lifetime} />
      <h4>Recent mistakes</h4>
      {mistakes.length === 0 ? (
        <p class="muted small">Inaccuracies and worse show up here so you can study them.</p>
      ) : (
        <ul class="mistakes">
          {mistakes.map((m) => (
            <li key={m.at}>
              <span class={`tier-badge tier-${m.tier}`}>{tierLabel(m.tier)}</span>{' '}
              <span class="mono">{m.hand}</span> on <span class="mono">{m.spot.board}</span> as {m.seat}: {m.chosen}, best {m.best}{' '}
              <span class="muted">(−{m.loss.toFixed(2)} bb)</span>{' '}
              <button class="link" onClick={() => onReview(m)}>Review</button>
            </li>
          ))}
        </ul>
      )}
      <button class="link small" onClick={onReset}>Reset saved stats</button>
    </aside>
  );
}
