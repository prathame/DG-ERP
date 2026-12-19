import { useState } from 'react';
import {
  BillingDocumentActions,
  BillingDocumentEmpty,
  type BillingDocumentListProps,
} from '../../../../../packages/design/billingDocuments';

export function DesktopBillingDocumentList({
  rows,
  emptyTitle,
  emptyDescription,
  kind = 'invoice',
}: BillingDocumentListProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = rows.find(row => row.id === selectedId) || rows[0];
  if (!selected) return <BillingDocumentEmpty title={emptyTitle} description={emptyDescription} />;
  return (
    <div className="desktop-invoice-workspace business-sheet">
      <div
        className="desktop-invoice-selection"
        role="group"
        aria-label={kind === 'quotation' ? 'Quotation selection' : 'Invoice selection'}
      >
        <div className="desktop-invoice-list-heading">
          {kind === 'quotation' ? 'Quotations' : 'Invoices'} <span>{rows.length}</span>
        </div>
        {rows.map(row => (
          <button
            key={row.id}
            type="button"
            aria-pressed={row.id === selected.id}
            onClick={() => setSelectedId(row.id)}
            onDoubleClick={row.onOpen}
            className="desktop-invoice-row"
          >
            <span className="document-identity">
              <span className="document-number">{row.number}</span>
              <strong>{row.party}</strong>
              <small>{row.date}</small>
            </span>
            <span className="document-amount">
              <strong>{row.total}</strong>
              {row.status}
            </span>
          </button>
        ))}
      </div>
      <section
        className="desktop-invoice-inspector"
        aria-label={kind === 'quotation' ? 'Selected quotation' : 'Selected invoice'}
      >
        <header>
          <p className="business-eyebrow">{kind === 'quotation' ? 'Quotation details' : 'Invoice details'}</p>
          <h3>{selected.number}</h3>
          <p>{selected.party}</p>
          {selected.status}
        </header>
        <dl>
          <div>
            <dt>Issued</dt>
            <dd>{selected.date}</dd>
          </div>
          <div>
            <dt>{kind === 'quotation' ? 'Valid until' : 'Due date'}</dt>
            <dd data-overdue={selected.overdue}>{selected.dueDate || '—'}</dd>
          </div>
          <div>
            <dt>Total</dt>
            <dd>{selected.total}</dd>
          </div>
          {kind === 'invoice' && (
            <div>
              <dt>Balance due</dt>
              <dd data-overdue={selected.overdue}>{selected.balance}</dd>
            </div>
          )}
          {selected.taxId && (
            <div>
              <dt>GSTIN</dt>
              <dd>{selected.taxId}</dd>
            </div>
          )}
          {selected.advance && (
            <div>
              <dt>Advance applied</dt>
              <dd>{selected.advance}</dd>
            </div>
          )}
        </dl>
        <button type="button" onClick={selected.onOpen} className="business-primary">
          {kind === 'quotation' ? 'Open quotation' : 'Open invoice'}
        </button>
        <BillingDocumentActions actions={selected.actions} expanded />
      </section>
    </div>
  );
}
