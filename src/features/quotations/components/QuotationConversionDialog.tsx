import { useId } from 'react';
import { AppModal } from '../../../components/ui/AppModal';
export function QuotationConversionDialog(p: {
  title: string;
  number: string;
  lines: { lineIndex: number; productName: string; remaining: number; qty: number }[];
  busy: boolean;
  onClose: () => void;
  onQuantity: (index: number, value: string) => void;
  onSubmit: (full: boolean) => void;
}) {
  const id = useId();
  const close = () => {
    if (!p.busy) p.onClose();
  };
  return (
    <AppModal
      title={p.title}
      subtitle={`${p.number} · Choose quantities or convert all remaining items.`}
      size="lg"
      zIndex={100}
      onClose={close}
      closeDisabled={p.busy}
      footer={
        <div className="business-actions record-editor-actions">
          <button type="button" disabled={p.busy} onClick={close}>
            Cancel
          </button>
          <button type="button" disabled={p.busy} onClick={() => p.onSubmit(false)}>
            Convert selected
          </button>
          <button type="button" className="business-primary" disabled={p.busy} onClick={() => p.onSubmit(true)}>
            {p.busy ? 'Converting…' : 'Convert all remaining'}
          </button>
        </div>
      }
    >
      <fieldset disabled={p.busy} className="document-editor-fields quotation-conversion-lines">
        {p.lines.map((line, index) => (
          <div className="business-sheet quotation-conversion-line" key={line.lineIndex}>
            <div>
              <h3>{line.productName}</h3>
              <p id={`${id}-${line.lineIndex}-hint`}>Remaining: {line.remaining}</p>
            </div>
            <div className="business-field">
              <label htmlFor={`${id}-${line.lineIndex}`}>Quantity for line {line.lineIndex + 1}</label>
              <input
                id={`${id}-${line.lineIndex}`}
                aria-describedby={`${id}-${line.lineIndex}-hint`}
                type="number"
                min={0}
                max={line.remaining}
                step="any"
                inputMode="decimal"
                value={line.qty || ''}
                onChange={event => p.onQuantity(index, event.target.value)}
              />
            </div>
          </div>
        ))}
      </fieldset>
    </AppModal>
  );
}
