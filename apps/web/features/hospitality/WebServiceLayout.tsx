import type { HospitalityServiceLayoutProps } from '../../../../packages/design/hospitalityTickets';
export function WebServiceLayout(p: HospitalityServiceLayoutProps) {
  return (
    <div className="service-layout service-web">
      <aside aria-label="Table service controls">{p.controls}</aside>
      <div className="service-content">{p.children}</div>
    </div>
  );
}
