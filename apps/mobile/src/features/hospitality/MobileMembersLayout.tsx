import type { HospitalityMembersLayoutProps } from '../../../../../packages/design/hospitalityMembers';
export function MobileMembersLayout(p: HospitalityMembersLayoutProps) {
  return (
    <div className="members-layout members-mobile">
      {p.controls}
      {p.summary}
      <div className="members-content">{p.children}</div>
    </div>
  );
}
