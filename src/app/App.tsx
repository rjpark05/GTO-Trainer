import { useState } from 'preact/hooks';
import { MatrixView, type SolverRequest } from '@/features/matrix/MatrixView';
import { PlayView } from '@/features/play/PlayView';

const TABS = [
  { id: 'matrix', label: 'Solver' },
  { id: 'play', label: 'Play' },
] as const;
type TabId = (typeof TABS)[number]['id'];

export function App() {
  const [tab, setTab] = useState<TabId>('matrix');
  // Set by "Review in Solver" in the drill: opens that exact spot and decision.
  const [request, setRequest] = useState<SolverRequest | null>(null);

  return (
    <div class="app">
      <nav class="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
      {/* Both views stay mounted so switching tabs keeps a hand or a solve in progress. */}
      <main hidden={tab !== 'matrix'}>
        <MatrixView request={request} />
      </main>
      <main hidden={tab !== 'play'}>
        <PlayView
          onReview={(r) => {
            setRequest({ ...r, id: Date.now() });
            setTab('matrix');
            window.scrollTo(0, 0);
          }}
        />
      </main>
    </div>
  );
}
