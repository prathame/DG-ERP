import type { HospitalityParcelsLayoutProps } from '../../../../packages/design/hospitalityParcels';
export function WebParcelsLayout(p: HospitalityParcelsLayoutProps) {
  return (
    <div className="parcel-layout parcel-web" data-active={p.active || undefined}>
      <section aria-label="Pickup orders" className="parcel-list">
        {p.list}
      </section>
      <section aria-label="Parcel details" className="parcel-detail">
        {p.detail}
      </section>
    </div>
  );
}
