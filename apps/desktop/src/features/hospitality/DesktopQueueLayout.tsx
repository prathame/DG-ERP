import type { HospitalityQueueLayoutProps } from '../../../../../packages/design/hospitalityQueue';
export function DesktopQueueLayout(p: HospitalityQueueLayoutProps) {
  return (
    <div className="queue-workspace queue-desktop">
      <header className="care-heading">
        <h1>Reception desk</h1>
        <p>Manage arrivals and seating from one workspace.</p>
      </header>
      {p.toolbar}
      {p.notice}
      <div className="queue-desktop-columns">
        <aside aria-label="Reception controls">
          {p.summary}
          {p.intake}
        </aside>
        <div className="queue-desktop-board">
          {p.called}
          {p.waiting}
        </div>
      </div>
    </div>
  );
}
