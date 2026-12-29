import React from 'react';
import type { CustomerCareLayoutProps } from '../../../../../packages/design/customerCare';
export function MobileCustomerCareLayout({ title, description, summary, controls, children }: CustomerCareLayoutProps) {
  return (
    <div className="care-workspace care-mobile">
      <header className="care-heading">
        <h2>{title}</h2>
        <p>{description}</p>
      </header>
      <section aria-label={`${title} overview`} className="care-mobile-overview">
        {summary}
      </section>
      <section className="care-records">
        <div className="business-sheet accounts-register-controls">{controls}</div>
        {children}
      </section>
    </div>
  );
}
