import type { ReactNode } from 'react';
export type InvoiceEditorProps = {
  party: ReactNode;
  items: ReactNode;
  review: ReactNode;
  step: number;
  onStep: (step: number) => void;
  busy: boolean;
};
export function InvoiceEditorSteps(p: InvoiceEditorProps) {
  return (
    <nav className="business-actions invoice-editor-steps" aria-label="Invoice steps">
      {['Party', 'Items', 'Review'].map((label, index) => (
        <button
          type="button"
          key={label}
          disabled={index > p.step || p.busy}
          aria-current={index === p.step ? 'step' : undefined}
          className={index === p.step ? 'business-primary' : ''}
          onClick={() => p.onStep(index)}
        >
          {index + 1}. {label}
        </button>
      ))}
    </nav>
  );
}
