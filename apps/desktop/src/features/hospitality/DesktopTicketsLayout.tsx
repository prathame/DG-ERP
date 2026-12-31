import type { HospitalityTicketsLayoutProps } from '../../../../../packages/design/hospitalityTickets';
export function DesktopTicketsLayout(p: HospitalityTicketsLayoutProps) {
  return (
    <div className="ticket-workspace ticket-desktop">
      <header className="care-heading">
        <h1>Kitchen dispatch</h1>
        <p>A live preparation board for the service team.</p>
      </header>
      <div className="ticket-desktop-columns">
        <aside aria-label="Dispatch controls">
          {p.toolbar}
          <dl>
            {p.lanes.map(lane => (
              <div key={lane.id}>
                <dt>{lane.label}</dt>
                <dd>{lane.count}</dd>
              </div>
            ))}
          </dl>
          {p.notice}
        </aside>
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
    </div>
  );
}
