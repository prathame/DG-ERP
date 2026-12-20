import { useId, type FormEvent, type ReactNode } from 'react';
import { AppModal } from '../../../components/ui/AppModal';

export type PartyEditorValues = {
  name: string;
  phone: string;
  email: string;
  address: string;
  creditLimit: string;
  creditPeriodDays: string;
  contactPerson?: string;
  gstNumber?: string;
};
type Props = {
  title: string;
  values: PartyEditorValues;
  saving: boolean;
  onChange: (patch: Partial<PartyEditorValues>) => void;
  onSubmit: (event: FormEvent) => void;
  onClose: () => void;
  relationship?: ReactNode;
  emailHint?: ReactNode;
  gstError?: string;
};
export function PartyEditorDialog(p: Props) {
  const id = useId();
  const close = () => {
    if (!p.saving) p.onClose();
  };
  return (
    <AppModal
      title={p.title}
      subtitle="Contact details, linked records and credit terms."
      size="lg"
      zIndex={100}
      onClose={close}
      closeDisabled={p.saving}
      className="record-editor"
      footer={
        <div className="business-actions record-editor-actions">
          <button type="button" onClick={close} disabled={p.saving}>
            Cancel
          </button>
          <button type="submit" form={id} disabled={p.saving} className="business-primary">
            {p.saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      }
    >
      <form id={id} onSubmit={p.onSubmit}>
        <fieldset disabled={p.saving} className="record-editor-grid">
          <div className="business-field">
            <label htmlFor={`${id}-name`}>Name</label>
            <input
              id={`${id}-name`}
              required
              value={p.values.name}
              onChange={e => p.onChange({ name: e.target.value })}
            />
          </div>
          {p.values.contactPerson !== undefined && (
            <div className="business-field">
              <label htmlFor={`${id}-contact`}>Contact person</label>
              <input
                id={`${id}-contact`}
                value={p.values.contactPerson}
                onChange={e => p.onChange({ contactPerson: e.target.value })}
              />
            </div>
          )}
          <div className="business-field">
            <label htmlFor={`${id}-phone`}>Phone</label>
            <input
              id={`${id}-phone`}
              type="tel"
              value={p.values.phone}
              onChange={e => p.onChange({ phone: e.target.value })}
            />
          </div>
          <div className="business-field">
            <label htmlFor={`${id}-email`}>Email</label>
            <input
              id={`${id}-email`}
              type="email"
              value={p.values.email}
              onChange={e => p.onChange({ email: e.target.value })}
              aria-describedby={p.emailHint ? `${id}-email-hint` : undefined}
            />
            {p.emailHint && (
              <p id={`${id}-email-hint`} className="record-field-hint">
                {p.emailHint}
              </p>
            )}
          </div>
          <div className="business-field record-editor-wide">
            <label htmlFor={`${id}-address`}>Address</label>
            <textarea
              id={`${id}-address`}
              rows={3}
              value={p.values.address}
              onChange={e => p.onChange({ address: e.target.value })}
            />
          </div>
          {p.relationship && <div className="record-editor-wide">{p.relationship}</div>}
          {p.values.gstNumber !== undefined && (
            <div className="business-field record-editor-wide">
              <label htmlFor={`${id}-gst`}>GSTIN (optional)</label>
              <input
                id={`${id}-gst`}
                maxLength={15}
                value={p.values.gstNumber}
                onChange={e => p.onChange({ gstNumber: e.target.value.toUpperCase() })}
                aria-invalid={!!p.gstError}
                aria-describedby={p.gstError ? `${id}-gst-error` : undefined}
              />
              {p.gstError && (
                <p id={`${id}-gst-error`} className="record-field-error">
                  {p.gstError}
                </p>
              )}
            </div>
          )}
          <div className="business-field">
            <label htmlFor={`${id}-period`}>Credit period (days)</label>
            <input
              id={`${id}-period`}
              type="number"
              min={0}
              max={3650}
              step={1}
              value={p.values.creditPeriodDays}
              onChange={e => p.onChange({ creditPeriodDays: e.target.value })}
              placeholder="e.g. 30"
            />
          </div>
          <div className="business-field">
            <label htmlFor={`${id}-limit`}>Credit limit (₹)</label>
            <input
              id={`${id}-limit`}
              type="number"
              min={0}
              step={0.01}
              value={p.values.creditLimit}
              onChange={e => p.onChange({ creditLimit: e.target.value })}
              placeholder="Optional"
            />
          </div>
        </fieldset>
      </form>
    </AppModal>
  );
}
