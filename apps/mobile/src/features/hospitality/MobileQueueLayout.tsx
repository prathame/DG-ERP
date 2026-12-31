import { useState } from 'react';
import type { HospitalityQueueLayoutProps } from '../../../../../packages/design/hospitalityQueue';
export function MobileQueueLayout(p: HospitalityQueueLayoutProps) {
  const [view, setView] = useState<'called' | 'waiting'>('called');
  return (
    <div className="queue-workspace queue-mobile">
      <header className="care-heading">
        <h1>Guest queue</h1>
        <p>Arrivals and seating</p>
      </header>
      {p.summary}
      {p.toolbar}
      {p.notice}
      <details className="queue-mobile-arrival">
        <summary>Add arriving guests</summary>
        {p.intake}
      </details>
      <nav className="communications-nav" aria-label="Queue lists">
        <button type="button" aria-pressed={view === 'called'} onClick={() => setView('called')}>
          Called ({p.calledCount})
        </button>
        <button type="button" aria-pressed={view === 'waiting'} onClick={() => setView('waiting')}>
          Waiting ({p.waitingCount})
        </button>
      </nav>
      {view === 'called' ? p.called : p.waiting}
    </div>
  );
}
