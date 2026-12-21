import {
  InvoiceControlsHeading,
  InvoiceMetrics,
  InvoiceSearch,
  InvoiceDateControls,
  InvoiceTemplateControl,
  InvoiceStatusControls,
  type InvoiceControlsProps,
} from '../../../../packages/design/invoiceControls';
export function WebInvoiceControls(p: InvoiceControlsProps) {
  return (
    <div className="invoice-controls web-invoice-controls">
      <InvoiceControlsHeading {...p} />
      <InvoiceMetrics metrics={p.metrics} />
      <section className="business-sheet invoice-filter-panel" aria-label="Invoice filters">
        <div className="invoice-filter-row">
          <InvoiceSearch {...p} />
          <InvoiceDateControls {...p} />
          <InvoiceTemplateControl {...p} />
        </div>
        <InvoiceStatusControls {...p} />
      </section>
    </div>
  );
}
