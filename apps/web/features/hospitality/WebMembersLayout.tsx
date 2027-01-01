import type { HospitalityMembersLayoutProps } from '../../../../packages/design/hospitalityMembers';
export function WebMembersLayout(p: HospitalityMembersLayoutProps) {
  return (
    <div className="members-layout members-web">
      {p.controls}
      {p.summary}
      <div className="members-content">{p.children}</div>
    </div>
  );
}
