import {
  InvoiceControlsHeading,
  InvoiceMetrics,
  InvoiceSearch,
  InvoiceDateControls,
  InvoiceTemplateControl,
  InvoiceStatusControls,
  type InvoiceControlsProps,
} from '../../../../../packages/design/invoiceControls';
export function DesktopInvoiceControls(p: InvoiceControlsProps) {
  return (
    <div className="invoice-controls desktop-invoice-controls">
      <InvoiceControlsHeading {...p} />
      <div className="desktop-invoice-controls-grid">
        <section className="business-sheet invoice-filter-panel" aria-label="Invoice filters">
          <InvoiceSearch {...p} />
          <InvoiceDateControls {...p} />
          <InvoiceTemplateControl {...p} />
        </section>
        <div>
          <InvoiceMetrics metrics={p.metrics} />
          <InvoiceStatusControls {...p} />
        </div>
      </div>
    </div>
  );
}
