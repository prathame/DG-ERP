import type { HospitalityQueueLayoutProps } from '../../../../packages/design/hospitalityQueue';
export function WebQueueLayout(p: HospitalityQueueLayoutProps) {
  return (
    <div className="queue-workspace queue-web">
      <header className="care-heading">
        <h1>Guest queue</h1>
        <p>Welcome guests, call the next party and assign an available table.</p>
      </header>
      {p.toolbar}
      {p.notice}
      {p.summary}
      <div className="queue-web-columns">
        <aside aria-label="Guest arrival">{p.intake}</aside>
        <div className="queue-lanes">
          {p.called}
          {p.waiting}
        </div>
      </div>
    </div>
  );
}
