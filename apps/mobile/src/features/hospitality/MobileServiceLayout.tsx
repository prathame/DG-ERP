import type { HospitalityServiceLayoutProps } from '../../../../../packages/design/hospitalityTickets';
export function MobileServiceLayout(p: HospitalityServiceLayoutProps) {
  return (
    <div className="service-layout service-mobile">
      <aside aria-label="Table service controls">{p.controls}</aside>
      <div className="service-content">{p.children}</div>
    </div>
  );
}
