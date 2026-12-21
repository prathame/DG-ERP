import {
  PurchaseDetailHeader,
  PurchaseDetailSummary,
  PurchaseDetailProducts,
  type PurchaseDetailProps,
} from '../../../../../packages/design/purchaseDetail';
export function DesktopPurchaseDetail(p: PurchaseDetailProps) {
  return (
    <section className="business-sheet purchase-detail purchase-detail-desktop">
      <PurchaseDetailHeader {...p} />
      <div className="purchase-desktop-columns">
        <PurchaseDetailProducts items={p.items} />
        <aside aria-label="Purchase summary and actions">
          <PurchaseDetailSummary {...p} />
          <div className="business-actions purchase-detail-actions">{p.actions}</div>
        </aside>
      </div>
    </section>
  );
}
