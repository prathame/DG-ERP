import { AppModal } from '../../../components/ui/AppModal';
import type { BankStatementPreview } from '../../../../packages/design/financeDialogs';

type Props = { preview: BankStatementPreview; applying: boolean; onApply: () => void; onClose: () => void };
export function BankStatementDialog({ preview, applying, onApply, onClose }: Props) {
  const close = () => {
    if (!applying) onClose();
  };
  return (
    <AppModal
      title="Bank Statement Preview"
      subtitle={`${preview.matched.length} matched · ${preview.unmatched.length} unmatched · ₹${preview.totalAmount.toLocaleString('en-IN')} total`}
      size="xl"
      zIndex={100}
      className="finance-dialog finance-bank-dialog"
      onClose={close}
      closeDisabled={applying}
      footer={
        <div className="business-actions finance-dialog-actions">
          <button type="button" onClick={close} disabled={applying}>
            Cancel
          </button>
          {preview.matched.length > 0 && (
            <button type="button" onClick={onApply} disabled={applying} className="business-primary">
              {applying
                ? 'Applying…'
                : `Apply ${preview.matched.length} Payments (₹${preview.totalAmount.toLocaleString('en-IN')})`}
            </button>
          )}
        </div>
      }
    >
      <div className="finance-bank-review">
        {preview.matched.length > 0 && (
          <section aria-label="Matched transactions">
            <h4>Matched ({preview.matched.length})</h4>
            <div className="finance-review-scroll" tabIndex={0} aria-label="Matched transactions table">
              <table>
                <thead>
                  <tr>
                    {['Date', 'Description', 'Amount', 'Vendor', 'Batch allocation'].map(t => (
                      <th key={t} scope="col">
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.matched.map((m, i) => (
                    <tr key={`${m.txIdx}-${i}`}>
                      <td>{m.date || '—'}</td>
                      <td>{m.description}</td>
                      <td>₹{m.amount.toLocaleString('en-IN')}</td>
                      <td>
                        <strong>{m.vendorName}</strong>
                        <small>{m.matchedBy}</small>
                      </td>
                      <td>
                        {m.suggestedBatches.length
                          ? m.suggestedBatches.map((b, j) => (
                              <small key={j}>
                                {b.batchId.slice(-6)} · ₹{b.applyAmount.toLocaleString('en-IN')}
                              </small>
                            ))
                          : 'No outstanding batch'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        {preview.unmatched.length > 0 && (
          <section aria-label="Unmatched transactions">
            <h4>Unmatched ({preview.unmatched.length})</h4>
            <p className="finance-field-hint">
              Unmatched transactions won’t be applied. Add vendors with matching phone/name to auto-match.
            </p>
            <div className="finance-review-scroll" tabIndex={0} aria-label="Unmatched transactions table">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Description</th>
                    <th scope="col">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.unmatched.map((u, i) => (
                    <tr key={`${u.txIdx}-${i}`}>
                      <td>{u.date || '—'}</td>
                      <td>{u.description}</td>
                      <td>₹{u.amount.toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        {!preview.matched.length && (
          <div className="business-empty">
            <h4>No transactions matched any vendor</h4>
            <p>Make sure vendor phone numbers or names appear in the bank statement description.</p>
          </div>
        )}
      </div>
    </AppModal>
  );
}
