import { useState } from 'react';
import type { HospitalityTicketsLayoutProps } from '../../../../../packages/design/hospitalityTickets';
export function MobileTicketsLayout(p: HospitalityTicketsLayoutProps) {
  const [stage, setStage] = useState('queued');
  const lane = p.lanes.find(item => item.id === stage)!;
  return (
    <div className="ticket-workspace ticket-mobile">
      <header className="care-heading">
        <h1>Kitchen tickets</h1>
        <p>One preparation stage at a time.</p>
      </header>
      {p.toolbar}
      {p.notice}
      <nav className="ticket-stage-picker" aria-label="Preparation stage">
        {p.lanes.map(item => (
          <button key={item.id} type="button" aria-pressed={stage === item.id} onClick={() => setStage(item.id)}>
            {item.label} ({item.count})
          </button>
        ))}
      </nav>
      <section aria-label={lane.label}>
        <h2>{lane.label}</h2>
        {lane.content}
      </section>
    </div>
  );
}
