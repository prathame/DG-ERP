import {
  PurchaseDetailHeader,
  PurchaseDetailSummary,
  PurchaseDetailProducts,
  type PurchaseDetailProps,
} from '../../../../../packages/design/purchaseDetail';
export function MobilePurchaseDetail(p: PurchaseDetailProps) {
  return (
    <section className="business-sheet purchase-detail purchase-detail-mobile">
      <PurchaseDetailHeader {...p} />
      <PurchaseDetailSummary {...p} />
      <div className="business-actions purchase-detail-actions">{p.actions}</div>
      <PurchaseDetailProducts items={p.items} cards />
    </section>
  );
}
