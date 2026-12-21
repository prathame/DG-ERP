import { useId, type ReactNode } from 'react';
export type InvoiceStatusFilter = 'all' | 'draft' | 'sent' | 'paid' | 'overdue';
export type InvoiceControlsProps = {
  title: string;
  tools: ReactNode;
  query: string;
  onQuery: (value: string) => void;
  queryLabel: string;
  date: { range: string; from: string; to: string };
  onDate: (value: { range: string; from: string; to: string }) => void;
  template?: 'modern' | 'classic' | 'minimal';
  onTemplate: (value: 'modern' | 'classic' | 'minimal') => void;
  status: InvoiceStatusFilter;
  onStatus: (value: InvoiceStatusFilter) => void;
  statuses: readonly { id: InvoiceStatusFilter; label: string; count: number }[];
  metrics: { label: string; value: string; detail: string }[];
};
export function InvoiceControlsHeading(p: InvoiceControlsProps) {
  return (
    <header className="business-page-header">
      <div>
        <p className="business-eyebrow">Billing workspace</p>
        <h1>{p.title}</h1>
        <p>Create bills, follow payments and spot overdue balances.</p>
      </div>
      <div className="business-actions">{p.tools}</div>
    </header>
  );
}
export function InvoiceMetrics({ metrics }: Pick<InvoiceControlsProps, 'metrics'>) {
  return (
    <dl className="invoice-metrics">
      {metrics.map(metric => (
        <div className="business-sheet" key={metric.label}>
          <dt>{metric.label}</dt>
          <dd>{metric.value}</dd>
          <p>{metric.detail}</p>
        </div>
      ))}
    </dl>
  );
}
export function InvoiceSearch(p: InvoiceControlsProps) {
  const id = useId();
  return (
    <div className="business-field">
      <label htmlFor={id}>{p.queryLabel}</label>
      <input
        id={id}
        type="search"
        value={p.query}
        onChange={event => p.onQuery(event.target.value)}
        placeholder={p.queryLabel}
      />
    </div>
  );
}
export function InvoiceDateControls(p: InvoiceControlsProps) {
  const id = useId();
  return (
    <div className="invoice-date-controls">
      <div className="business-field">
        <label htmlFor={`${id}-range`}>Date range</label>
        <select
          id={`${id}-range`}
          value={p.date.range}
          onChange={event =>
            p.onDate(
              event.target.value === 'custom'
                ? { ...p.date, range: 'custom' }
                : { range: event.target.value, from: '', to: '' },
            )
          }
        >
          {[
            ['all', 'All dates'],
            ['today', 'Today'],
            ['week', 'This week'],
            ['month', 'This month'],
            ['custom', 'Custom range'],
          ].map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      {p.date.range === 'custom' && (
        <>
          <div className="business-field">
            <label htmlFor={`${id}-from`}>From</label>
            <input
              id={`${id}-from`}
              type="date"
              value={p.date.from}
              onChange={event => p.onDate({ ...p.date, from: event.target.value })}
            />
          </div>
          <div className="business-field">
            <label htmlFor={`${id}-to`}>To</label>
            <input
              id={`${id}-to`}
              type="date"
              value={p.date.to}
              onChange={event => p.onDate({ ...p.date, to: event.target.value })}
            />
          </div>
        </>
      )}
    </div>
  );
}
export function InvoiceTemplateControl(p: InvoiceControlsProps) {
  const id = useId();
  return p.template === undefined ? null : (
    <div className="business-field">
      <label htmlFor={id}>Invoice template</label>
      <select
        id={id}
        value={p.template}
        onChange={event => p.onTemplate(event.target.value as 'modern' | 'classic' | 'minimal')}
      >
        <option value="modern">Modern template</option>
        <option value="classic">Classic (Tally)</option>
        <option value="minimal">Minimal template</option>
      </select>
    </div>
  );
}
export function InvoiceStatusControls(p: InvoiceControlsProps) {
  return (
    <div className="business-actions invoice-status-controls" role="group" aria-label="Filter invoices by status">
      {p.statuses.map(status => (
        <button
          key={status.id}
          type="button"
          aria-pressed={p.status === status.id}
          className={p.status === status.id ? 'business-primary' : ''}
          onClick={() => p.onStatus(status.id)}
        >
          {status.label} <span>{status.count}</span>
        </button>
      ))}
    </div>
  );
}
