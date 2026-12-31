import type { HospitalityServiceLayoutProps } from '../../../../../packages/design/hospitalityTickets';
export function DesktopServiceLayout(p: HospitalityServiceLayoutProps) {
  return (
    <div className="service-layout service-desktop">
      <aside aria-label="Table service controls">{p.controls}</aside>
      <div className="service-content">{p.children}</div>
    </div>
  );
}
