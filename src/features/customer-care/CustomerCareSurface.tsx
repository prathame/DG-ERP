import React from 'react';
import type { CustomerCareLayoutProps } from '../../../packages/design/customerCare';
import { ReportLayoutContext } from '../../../packages/design/reports';
import { isMobileAppShell, isElectronAppShell } from '../../lib/mobileAppShell';
import { WebCustomerCareLayout } from '../../../apps/web/features/customer-care/WebCustomerCareLayout';
import { DesktopCustomerCareLayout } from '../../../apps/desktop/src/features/customer-care/DesktopCustomerCareLayout';
import { MobileCustomerCareLayout } from '../../../apps/mobile/src/features/customer-care/MobileCustomerCareLayout';

export function CustomerCareSurface(props: CustomerCareLayoutProps) {
  const mode = isMobileAppShell() ? 'mobile' : isElectronAppShell() ? 'desktop' : 'web';
  const Layout =
    mode === 'mobile'
      ? MobileCustomerCareLayout
      : mode === 'desktop'
        ? DesktopCustomerCareLayout
        : WebCustomerCareLayout;
  return (
    <ReportLayoutContext.Provider value={mode}>
      <Layout {...props} />
    </ReportLayoutContext.Provider>
  );
}
