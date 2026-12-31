import type { HospitalityTicketsLayoutProps } from '../../../../packages/design/hospitalityTickets';
export function WebTicketsLayout(p: HospitalityTicketsLayoutProps) {
  return (
    <div className="ticket-workspace ticket-web">
      <header className="care-heading">
        <h1>Kitchen tickets</h1>
        <p>Prepare, finish and hand over each item. Oldest tickets appear first in each stage.</p>
      </header>
      {p.toolbar}
      {p.notice}
      <div className="ticket-board">
        {p.lanes.map(lane => (
          <section key={lane.id} aria-label={lane.label}>
            <h2>
              {lane.label} <span>{lane.count}</span>
            </h2>
            {lane.content}
          </section>
        ))}
      </div>
    </div>
  );
}
