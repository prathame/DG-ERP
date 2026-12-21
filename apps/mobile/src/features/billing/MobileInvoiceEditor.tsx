import { InvoiceEditorSteps, type InvoiceEditorProps } from '../../../../../packages/design/invoiceEditor';
export function MobileInvoiceEditor(p: InvoiceEditorProps) {
  return (
    <div className="invoice-editor invoice-editor-mobile">
      <InvoiceEditorSteps {...p} />
      <section aria-label="Customer and invoice details" data-active={p.step === 0}>
        {p.party}
      </section>
      <section aria-label="Invoice items" data-active={p.step === 1}>
        {p.items}
      </section>
      <section aria-label="Invoice review" data-active={p.step === 2}>
        {p.review}
      </section>
    </div>
  );
}
