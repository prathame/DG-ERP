import { useId, type FormEvent } from 'react';
import { AppModal } from '../../../components/ui/AppModal';
import { isMobileAppShell } from '../../../lib/mobileAppShell';
import { formatDate } from '../../../lib/utils';
import type { VendorPaymentBatch, VendorPaymentForm } from '../../../../packages/design/financeDialogs';

type Props = {
  vendorName: string;
  balance: number;
  form: VendorPaymentForm;
  batches: VendorPaymentBatch[];
  batchesLoading: boolean;
  saving: boolean;
  onChange: (patch: Partial<VendorPaymentForm>) => void;
  onSubmit: (event: FormEvent) => void;
  onClose: () => void;
};

export function VendorPaymentDialog(p: Props) {
  const id = useId();
  const formId = `${id}-payment`;
  const mobile = isMobileAppShell();
  const totalDue = p.batches.reduce((sum, b) => sum + b.balanceRemaining, 0);
  const selectBatch = (batchId: string) => {
    if (batchId === '__ALL__') p.onChange({ batchId });
    else p.onChange({ batchId, amount: String(p.batches.find(b => b.batchId === batchId)?.balanceRemaining ?? '') });
  };
  const close = () => {
    if (!p.saving) p.onClose();
  };
  return (
    <AppModal
      title={`Record Payment — ${p.vendorName}`}
      subtitle="Choose the allocation, then record the payment details."
      size="lg"
      zIndex={100}
      className="finance-dialog"
      onClose={close}
      closeDisabled={p.saving}
      footer={
        <div className="business-actions finance-dialog-actions">
          <button type="button" onClick={close} disabled={p.saving}>
            Cancel
          </button>
          <button type="submit" form={formId} className="business-primary" disabled={p.saving || p.batchesLoading}>
            {p.saving ? 'Saving…' : 'Record Payment'}
          </button>
        </div>
      }
    >
      <div className="finance-dialog-balance">
        <span>Outstanding balance</span>
        <strong>₹{p.balance.toLocaleString('en-IN')}</strong>
      </div>
      <form id={formId} onSubmit={p.onSubmit}>
        <fieldset disabled={p.saving} className="finance-editor-grid">
          {p.batchesLoading ? (
            <p role="status" className="finance-editor-wide">
              Loading payment allocations…
            </p>
          ) : (
            p.batches.length > 0 && (
              <div className="finance-editor-wide">
                {mobile ? (
                  <fieldset className="finance-allocation-options">
                    <legend>Apply payment</legend>
                    <label>
                      <input
                        type="radio"
                        name={`${id}-allocation`}
                        checked={p.form.batchId === '__ALL__'}
                        onChange={() => selectBatch('__ALL__')}
                      />
                      <span>
                        <strong>Pay toward total due</strong>
                        <small>₹{totalDue.toLocaleString('en-IN')} · oldest distributions first</small>
                      </span>
                    </label>
                    {p.batches.map(b => (
                      <label key={b.batchId}>
                        <input
                          type="radio"
                          name={`${id}-allocation`}
                          checked={p.form.batchId === b.batchId}
                          onChange={() => selectBatch(b.batchId)}
                        />
                        <span>
                          <strong>{b.productNames.join(', ') || `Batch ${b.batchId.slice(-6)}`}</strong>
                          <small>
                            {formatDate(b.distributionDate)} · ₹{b.balanceRemaining.toLocaleString('en-IN')} due
                          </small>
                        </span>
                      </label>
                    ))}
                  </fieldset>
                ) : (
                  <div className="business-field">
                    <label htmlFor={`${id}-allocation`}>Apply payment</label>
                    <select
                      id={`${id}-allocation`}
                      required
                      value={p.form.batchId}
                      onChange={e => selectBatch(e.target.value)}
                    >
                      <option value="__ALL__">
                        Pay toward total due — ₹{totalDue.toLocaleString('en-IN')} (oldest first)
                      </option>
                      {p.batches.map(b => (
                        <option key={b.batchId} value={b.batchId}>
                          Specific: {formatDate(b.distributionDate)} — {b.productNames.join(', ')} — ₹
                          {b.balanceRemaining.toLocaleString('en-IN')} due
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {p.form.batchId === '__ALL__' && (
                  <p className="finance-field-hint">Any amount is split across open distributions, oldest first.</p>
                )}
              </div>
            )
          )}
          <div className="business-field">
            <label htmlFor={`${id}-amount`}>Amount (₹)</label>
            <input
              id={`${id}-amount`}
              type="number"
              inputMode="decimal"
              min={1}
              step={0.01}
              required
              value={p.form.amount}
              onChange={e => p.onChange({ amount: e.target.value })}
              placeholder="e.g. 10000"
            />
            {p.form.batchId === '__ALL__' && p.batches.length > 0 && (
              <button
                type="button"
                className="finance-inline-action"
                onClick={() => p.onChange({ amount: String(totalDue) })}
              >
                Use full due (₹{totalDue.toLocaleString('en-IN')})
              </button>
            )}
          </div>
          <div className="business-field">
            <label htmlFor={`${id}-date`}>Payment date</label>
            <input
              id={`${id}-date`}
              type="date"
              value={p.form.paymentDate}
              onChange={e => p.onChange({ paymentDate: e.target.value })}
            />
          </div>
          <div className="business-field">
            <label htmlFor={`${id}-method`}>Payment method</label>
            <select
              id={`${id}-method`}
              value={p.form.paymentMethod}
              onChange={e => p.onChange({ paymentMethod: e.target.value })}
            >
              {['Cash', 'Bank Transfer', 'UPI', 'Cheque', 'Other'].map(method => (
                <option key={method}>{method}</option>
              ))}
            </select>
          </div>
          <div className="business-field">
            <label htmlFor={`${id}-reference`}>Reference / Transaction ID</label>
            <input
              id={`${id}-reference`}
              value={p.form.referenceNumber}
              onChange={e => p.onChange({ referenceNumber: e.target.value })}
              placeholder="Optional"
            />
          </div>
          <div className="business-field finance-editor-wide">
            <label htmlFor={`${id}-notes`}>Notes</label>
            <textarea
              id={`${id}-notes`}
              rows={3}
              value={p.form.notes}
              onChange={e => p.onChange({ notes: e.target.value })}
              placeholder="Optional"
            />
          </div>
        </fieldset>
      </form>
    </AppModal>
  );
}
