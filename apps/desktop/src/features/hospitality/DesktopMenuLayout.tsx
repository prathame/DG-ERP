import type { HospitalityMenuLayoutProps } from '../../../../../packages/design/hospitalityMenu';
export function DesktopMenuLayout(p: HospitalityMenuLayoutProps) {
  return (
    <div className="menu-layout menu-desktop">
      <div className="menu-category-rail">{p.categories}</div>
      <div className="menu-catalog">{p.catalog}</div>
    </div>
  );
}
