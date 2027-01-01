import type { CashBookLayoutProps } from '../../../../packages/design/cashbook';
export function WebCashBookLayout(p: CashBookLayoutProps) {
  return (
    <div className="cashbook-workspace cashbook-web">
      <header>
        <div>
          <h1>Cash Book</h1>
          <p>Money received and spent for the selected period.</p>
        </div>
        {p.actions}
      </header>
      {p.controls}
      {p.notice}
      {p.summary}
      <div className="cashbook-body">{p.children}</div>
    </div>
  );
}
