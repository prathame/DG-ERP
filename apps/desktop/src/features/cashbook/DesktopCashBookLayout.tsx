import type { CashBookLayoutProps } from '../../../../../packages/design/cashbook';
export function DesktopCashBookLayout(p: CashBookLayoutProps) {
  return (
    <div className="cashbook-workspace cashbook-desktop">
      <header>
        <div>
          <h1>Cash Book</h1>
          <p>Money received and spent for the selected period.</p>
        </div>
        {p.actions}
      </header>
      <div className="cashbook-columns">
        <aside aria-label="Cash Book controls">
          {p.controls}
          {p.summary}
        </aside>
        <div className="cashbook-body">
          {p.notice}
          {p.children}
        </div>
      </div>
    </div>
  );
}
