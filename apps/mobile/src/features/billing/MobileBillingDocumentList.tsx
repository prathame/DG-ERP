import {
  BillingDocumentActions,
  BillingDocumentEmpty,
  type BillingDocumentListProps,
} from '../../../../../packages/design/billingDocuments';

export function MobileBillingDocumentList({
  rows,
  emptyTitle,
  emptyDescription,
  kind = 'invoice',
}: BillingDocumentListProps) {
  if (!rows.length) return <BillingDocumentEmpty title={emptyTitle} description={emptyDescription} />;
  return (
    <div className="mobile-invoice-list">
      {rows.map(row => (
        <article key={row.id} className="mobile-invoice-card">
          <button type="button" className="mobile-invoice-open" onClick={row.onOpen}>
            <div className="document-identity">
              <span className="document-number">{row.number}</span>
              <strong>{row.party}</strong>
              <span className="document-date">
                {row.date}
                {row.dueDate && ` · ${kind === 'quotation' ? 'Valid until' : 'Due'} ${row.dueDate}`}
              </span>
              {row.detail && <small>{row.detail}</small>}
            </div>
            <div className="document-amount">
              <strong>{row.total}</strong>
              {row.status}
              {row.advance && <small>Adv {row.advance}</small>}
            </div>
            {row.showBalance && (
              <p className="document-balance" data-overdue={row.overdue}>
                Balance due {row.balance}
              </p>
            )}
          </button>
          <BillingDocumentActions actions={row.actions} />
        </article>
      ))}
    </div>
  );
}
