import { type InvoiceEditorProps } from '../../../../../packages/design/invoiceEditor';
export function DesktopInvoiceEditor(p: InvoiceEditorProps) {
  return (
    <div className="invoice-editor invoice-editor-desktop">
      <div className="invoice-editor-main">
        <section aria-label="Customer and invoice details">{p.party}</section>
        <section aria-label="Invoice items">{p.items}</section>
      </div>
      <aside aria-label="Invoice review">{p.review}</aside>
    </div>
  );
}
