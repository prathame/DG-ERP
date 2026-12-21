import { useId } from 'react';
import { AppModal } from '../../../components/ui/AppModal';

type ReturnItem = { productId: string; name: string; maxQty: number; qty: number };
export function PurchaseReturnDialog(p: {
  title: string;
  items: ReturnItem[];
  saving: boolean;
  onQuantity: (index: number, quantity: number) => void;
  onSave: () => void;
  onClose: () => void;
}) {
  const id = useId();
  const close = () => {
    if (!p.saving) p.onClose();
  };
  const quantity = p.items.reduce((total, item) => total + item.qty, 0);
  return (
    <AppModal
      title={`Return — ${p.title}`}
      subtitle="Choose the units to return to the supplier."
      size="lg"
      onClose={close}
      closeDisabled={p.saving}
      footer={
        <div className="business-actions record-editor-actions">
          <button type="button" disabled={p.saving} onClick={close}>
            Cancel
          </button>
          <button type="submit" form={id} disabled={p.saving || quantity < 1} className="business-primary">
            {p.saving ? 'Saving…' : 'Save return'}
          </button>
        </div>
      }
    >
      <form
        id={id}
        onSubmit={event => {
          event.preventDefault();
          if (!p.saving) p.onSave();
        }}
      >
        <fieldset disabled={p.saving} className="record-editor-grid">
          <legend className="sr-only">Return quantities</legend>
          {p.items.map((item, index) => (
            <div className="business-field" key={`${item.productId}-${index}`}>
              <label htmlFor={`${id}-${index}`}>{item.name}</label>
              <input
                id={`${id}-${index}`}
                type="number"
                min={0}
                max={item.maxQty}
                step={1}
                value={item.qty || ''}
                aria-describedby={`${id}-${index}-hint`}
                onChange={event =>
                  p.onQuantity(index, Math.min(item.maxQty, Math.max(0, parseInt(event.target.value, 10) || 0)))
                }
              />
              <p id={`${id}-${index}-hint`} className="record-field-hint">
                Purchased: {item.maxQty} units
              </p>
            </div>
          ))}
        </fieldset>
        <p role="status" className="record-field-hint">
          {quantity} units selected for return.
        </p>
      </form>
    </AppModal>
  );
}
