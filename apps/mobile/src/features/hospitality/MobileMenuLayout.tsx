import type { HospitalityMenuLayoutProps } from '../../../../../packages/design/hospitalityMenu';
export function MobileMenuLayout(p: HospitalityMenuLayoutProps) {
  return (
    <div className="menu-layout menu-mobile">
      <details className="menu-category-picker">
        <summary>Browse and manage categories</summary>
        {p.categories}
      </details>
      <div className="menu-catalog">{p.catalog}</div>
    </div>
  );
}
