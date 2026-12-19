import {
  BillingDocumentActions,
  BillingDocumentEmpty,
  type BillingDocumentListProps,
} from '../../../../packages/design/billingDocuments';

export function WebBillingDocumentList({
  rows,
  emptyTitle,
  emptyDescription,
  kind = 'invoice',
}: BillingDocumentListProps) {
  if (!rows.length) return <BillingDocumentEmpty title={emptyTitle} description={emptyDescription} />;
  return (
    <section
      className="web-invoice-ledger business-sheet"
      aria-label={kind === 'quotation' ? 'Quotation ledger' : 'Invoice ledger'}
    >
      <div
        className="document-ledger-scroll"
        tabIndex={0}
        aria-label={kind === 'quotation' ? 'Quotation table' : 'Invoice table'}
      >
        <table>
          <thead>
            <tr>
              {[
                kind === 'quotation' ? 'Quotation / customer' : 'Invoice / customer',
                'Issued',
                kind === 'quotation' ? 'Valid until' : 'Due',
                'Total',
                ...(kind === 'invoice' ? ['Balance'] : []),
                'Status',
                'Actions',
              ].map(label => (
                <th scope="col" key={label}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.id}>
                <th scope="row">
                  <button type="button" onClick={row.onOpen} className="document-ledger-open">
                    <span className="document-number">{row.number}</span>
                    <strong>{row.party}</strong>
                  </button>
                  {row.taxId && <small>{row.taxId}</small>}
                  {row.detail && <small>{row.detail}</small>}
                </th>
                <td>{row.date}</td>
                <td data-overdue={row.overdue}>{row.dueDate || '—'}</td>
                <td className="document-money">
                  {row.total}
                  {row.advance && <small>Adv {row.advance}</small>}
                </td>
                {kind === 'invoice' && (
                  <td className="document-money" data-overdue={row.overdue}>
                    {row.balance}
                  </td>
                )}
                <td>{row.status}</td>
                <td>
                  <BillingDocumentActions actions={row.actions} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
