import type { HospitalityMembersLayoutProps } from '../../../../../packages/design/hospitalityMembers';
export function DesktopMembersLayout(p: HospitalityMembersLayoutProps) {
  return (
    <div className="members-layout members-desktop">
      <aside aria-label="Membership controls">
        {p.controls}
        {p.summary}
      </aside>
      <div className="members-content">{p.children}</div>
    </div>
  );
}
