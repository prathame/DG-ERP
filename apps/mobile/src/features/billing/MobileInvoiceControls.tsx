import {
  InvoiceControlsHeading,
  InvoiceMetrics,
  InvoiceSearch,
  InvoiceDateControls,
  InvoiceTemplateControl,
  InvoiceStatusControls,
  type InvoiceControlsProps,
} from '../../../../../packages/design/invoiceControls';
export function MobileInvoiceControls(p: InvoiceControlsProps) {
  return (
    <div className="invoice-controls mobile-invoice-controls">
      <InvoiceControlsHeading {...p} />
      <InvoiceMetrics metrics={p.metrics} />
      <section className="business-sheet invoice-filter-panel" aria-label="Invoice filters">
        <InvoiceSearch {...p} />
        <InvoiceStatusControls {...p} />
        <details className="invoice-filter-disclosure">
          <summary>
            Date range and template ·{' '}
            {p.date.range === 'custom' ? `${p.date.from || 'Any'} – ${p.date.to || 'Any'}` : p.date.range}
          </summary>
          <InvoiceDateControls {...p} />
          <InvoiceTemplateControl {...p} />
        </details>
      </section>
    </div>
  );
}
