import {
  BillingDocumentActions,
  documentLabels,
  BillingDocumentEmpty,
  type BillingDocumentListProps,
} from '../../../../packages/design/billingDocuments';

export function WebBillingDocumentList({
  rows,
  emptyTitle,
  emptyDescription,
  kind = 'invoice',
}: BillingDocumentListProps) {
  const labels = documentLabels[kind];
  const hasActions = rows.some(row => row.actions.length > 0);
  if (!rows.length) return <BillingDocumentEmpty title={emptyTitle} description={emptyDescription} />;
  return (
    <section className="web-invoice-ledger business-sheet" aria-label={`${labels.singular} ledger`}>
      <div className="document-ledger-scroll" tabIndex={0} aria-label={`${labels.singular} table`}>
        <table>
          <thead>
            <tr>
              {[
                `${labels.singular} / customer`,
                'Issued',
                labels.due,
                'Total',
                ...(kind === 'invoice' ? ['Balance'] : []),
                'Status',
                ...(hasActions ? ['Actions'] : []),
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
                {hasActions && (
                  <td>
                    <BillingDocumentActions actions={row.actions} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
