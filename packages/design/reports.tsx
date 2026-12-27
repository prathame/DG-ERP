import { createContext, useContext, type ReactNode } from 'react';

/**
 * Presentation kit for Accounts report bodies. Controllers pass already-formatted values;
 * no fetching, totals or tax logic lives here. Browser/desktop render ledgers as tables,
 * native mobile renders the same rows as cards.
 */
export type ReportLayout = 'web' | 'desktop' | 'mobile';
export type ReportTone = 'positive' | 'negative' | 'accent';

export const ReportLayoutContext = createContext<ReportLayout>('web');

export const signTone = (n: number): ReportTone => (n >= 0 ? 'positive' : 'negative');

export function ReportMetrics({
  items,
}: {
  items: { label: string; value: ReactNode; tone?: ReportTone; hint?: string }[];
}) {
  return (
    <dl className="report-metrics business-sheet">
      {items.map(m => (
        <div key={m.label} data-tone={m.tone}>
          <dt>{m.label}</dt>
          <dd>{m.value}</dd>
          {m.hint && <dd className="report-hint">{m.hint}</dd>}
        </div>
      ))}
    </dl>
  );
}

export type StatementLine = { label: string; value: ReactNode };

/** Two-sided statements (revenue/expenses, assets/liabilities, inflows/outflows). */
export function ReportStatements({
  sides,
}: {
  sides: { title: string; lines: StatementLine[]; total: StatementLine; tone?: ReportTone }[];
}) {
  return (
    <div className="report-statements">
      {sides.map(side => (
        <section key={side.title} className="business-sheet report-statement" aria-label={side.title}>
          <h4>{side.title}</h4>
          <dl>
            {side.lines.map(l => (
              <div key={l.label}>
                <dt>{l.label}</dt>
                <dd>{l.value}</dd>
              </div>
            ))}
            <div className="report-statement-total" data-tone={side.tone}>
              <dt>{side.total.label}</dt>
              <dd>{side.total.value}</dd>
            </div>
          </dl>
        </section>
      ))}
    </div>
  );
}

export function ReportOutcome({
  label,
  value,
  tone,
  detail,
}: {
  label: string;
  value: ReactNode;
  tone: ReportTone;
  detail?: string;
}) {
  return (
    <div className="business-sheet report-outcome" data-tone={tone} role="status">
      <span>{label}</span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </div>
  );
}

export type LedgerColumn = { key: string; label: string; numeric?: boolean };
export type LedgerRow = {
  id: string;
  cells: Record<string, ReactNode>;
  tones?: Record<string, ReportTone | undefined>;
};

export function ReportLedger({
  title,
  summary,
  columns,
  rows,
  footer,
  empty = 'No entries for this period.',
}: {
  title: string;
  summary?: ReactNode;
  columns: LedgerColumn[];
  rows: LedgerRow[];
  footer?: Record<string, ReactNode>;
  empty?: string;
}) {
  const layout = useContext(ReportLayoutContext);
  const [lead, ...rest] = columns;
  const head = (
    <div className="report-ledger-head">
      <h4>{title}</h4>
      {summary && <span>{summary}</span>}
    </div>
  );
  if (!rows.length) {
    return (
      <section className="business-sheet report-ledger" aria-label={title}>
        {head}
        <p className="business-empty">{empty}</p>
      </section>
    );
  }
  if (layout === 'mobile') {
    return (
      <section className="report-ledger report-ledger-cards" aria-label={title}>
        {head}
        <ul>
          {rows.map(r => (
            <li key={r.id} className="business-sheet">
              <strong>{r.cells[lead.key]}</strong>
              <dl>
                {rest.map(c =>
                  r.cells[c.key] == null || r.cells[c.key] === '—' ? null : (
                    <div key={c.key} data-tone={r.tones?.[c.key]}>
                      <dt>{c.label}</dt>
                      <dd>{r.cells[c.key]}</dd>
                    </div>
                  ),
                )}
              </dl>
            </li>
          ))}
        </ul>
        {footer && (
          <dl className="business-sheet report-ledger-card-total">
            {columns
              .filter(c => footer[c.key] != null)
              .map(c => (
                <div key={c.key}>
                  <dt>{c.key === lead.key ? '' : c.label}</dt>
                  <dd>{footer[c.key]}</dd>
                </div>
              ))}
          </dl>
        )}
      </section>
    );
  }
  return (
    <section className={`business-sheet report-ledger report-ledger-${layout}`} aria-label={title}>
      {head}
      <div className="document-ledger-scroll" tabIndex={0} aria-label={`${title} table`}>
        <table>
          <thead>
            <tr>
              {columns.map(c => (
                <th key={c.key} scope="col" data-numeric={c.numeric || undefined}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id}>
                {columns.map(c => (
                  <td key={c.key} data-numeric={c.numeric || undefined} data-tone={r.tones?.[c.key]}>
                    {r.cells[c.key] ?? '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {footer && (
            <tfoot>
              <tr>
                {columns.map(c => (
                  <td key={c.key} data-numeric={c.numeric || undefined}>
                    {footer[c.key] ?? ''}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </section>
  );
}

export const ReportChip = ({ children }: { children: ReactNode }) => <span className="report-chip">{children}</span>;
