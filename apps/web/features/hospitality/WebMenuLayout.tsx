import type { HospitalityMenuLayoutProps } from '../../../../packages/design/hospitalityMenu';
export function WebMenuLayout(p: HospitalityMenuLayoutProps) {
  return (
    <div className="menu-layout menu-web">
      <div className="menu-category-rail">{p.categories}</div>
      <div className="menu-catalog">{p.catalog}</div>
    </div>
  );
}
