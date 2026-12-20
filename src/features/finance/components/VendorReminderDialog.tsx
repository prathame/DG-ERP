import { useId } from 'react';
import { AppModal } from '../../../components/ui/AppModal';
import type { VendorReminderForm } from '../../../../packages/design/financeDialogs';

type Props = {
  form: VendorReminderForm;
  saving: boolean;
  onChange: (patch: Partial<VendorReminderForm>) => void;
  onSave: () => void;
  onClose: () => void;
};
export function VendorReminderDialog(p: Props) {
  const id = useId();
  const close = () => {
    if (!p.saving) p.onClose();
  };
  return (
    <AppModal
      title={`Reminder — ${p.form.vendorName}`}
      subtitle="Set this vendor’s automatic reminder schedule."
      size="sm"
      zIndex={100}
      className="finance-dialog"
      onClose={close}
      closeDisabled={p.saving}
      footer={
        <div className="business-actions finance-dialog-actions">
          <button type="button" onClick={close} disabled={p.saving}>
            Cancel
          </button>
          <button type="submit" form={id} disabled={p.saving} className="business-primary">
            {p.saving ? 'Saving…' : 'Save schedule'}
          </button>
        </div>
      }
    >
      <form
        id={id}
        onSubmit={e => {
          e.preventDefault();
          p.onSave();
        }}
      >
        <fieldset disabled={p.saving} className="finance-editor-grid">
          <label className="finance-toggle finance-editor-wide">
            <input
              type="checkbox"
              role="switch"
              checked={p.form.enabled}
              onChange={e => p.onChange({ enabled: e.target.checked })}
            />
            <span>Enable auto-reminder</span>
          </label>
          {p.form.enabled && (
            <div className="business-field finance-editor-wide">
              <label htmlFor={`${id}-days`}>Send reminder every (days)</label>
              <input
                id={`${id}-days`}
                type="number"
                min={1}
                step={1}
                required
                value={p.form.days || ''}
                onChange={e => p.onChange({ days: e.target.value === '' ? 0 : Number(e.target.value) })}
                aria-describedby={`${id}-hint`}
              />
            </div>
          )}
          <p id={`${id}-hint`} className="finance-field-hint finance-editor-wide">
            Company reminder settings and eligibility rules still apply. Saving this schedule does not send a reminder.
          </p>
        </fieldset>
      </form>
    </AppModal>
  );
}
