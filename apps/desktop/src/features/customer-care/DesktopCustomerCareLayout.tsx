import React from 'react';
import type { CustomerCareLayoutProps } from '../../../../../packages/design/customerCare';
export function DesktopCustomerCareLayout({
  title,
  description,
  summary,
  controls,
  children,
}: CustomerCareLayoutProps) {
  return (
    <div className="care-workspace care-desktop">
      <header className="care-heading">
        <h2>{title}</h2>
        <p>{description}</p>
      </header>
      <div className="care-desktop-columns">
        <aside aria-label={`${title} overview`}>{summary}</aside>
        <section className="care-records">
          <div className="business-sheet accounts-register-controls">{controls}</div>
          {children}
        </section>
      </div>
    </div>
  );
}
