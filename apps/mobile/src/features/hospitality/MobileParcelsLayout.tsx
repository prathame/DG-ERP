import type { HospitalityParcelsLayoutProps } from '../../../../../packages/design/hospitalityParcels';
export function MobileParcelsLayout(p: HospitalityParcelsLayoutProps) {
  return (
    <div className="parcel-layout parcel-mobile" data-active={p.active || undefined}>
      <section aria-label="Pickup orders" className="parcel-list">
        {p.list}
      </section>
      <section aria-label="Parcel details" className="parcel-detail">
        <button type="button" className="parcel-back" disabled={p.busy} onClick={p.onBack}>
          Back to parcels
        </button>
        {p.detail}
      </section>
    </div>
  );
}
