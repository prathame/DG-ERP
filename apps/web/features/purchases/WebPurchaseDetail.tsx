import {
  PurchaseDetailHeader,
  PurchaseDetailSummary,
  PurchaseDetailProducts,
  type PurchaseDetailProps,
} from '../../../../packages/design/purchaseDetail';
export function WebPurchaseDetail(p: PurchaseDetailProps) {
  return (
    <section className="business-sheet purchase-detail purchase-detail-web">
      <PurchaseDetailHeader {...p} />
      <div className="business-actions purchase-detail-actions">{p.actions}</div>
      <PurchaseDetailSummary {...p} />
      <PurchaseDetailProducts items={p.items} />
    </section>
  );
}
