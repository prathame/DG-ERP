import type { ReactNode } from 'react';
import { isMobileAppShell, isElectronAppShell } from '../../lib/mobileAppShell';
import { ReportLayoutContext } from '../../../packages/design/reports';
import { WebReportLayout } from '../../../apps/web/features/hospitality/WebReportLayout';
import { DesktopReportLayout } from '../../../apps/desktop/src/features/hospitality/DesktopReportLayout';
import { MobileReportLayout } from '../../../apps/mobile/src/features/hospitality/MobileReportLayout';
import type { HospitalityReportLayoutProps } from '../../../packages/design/hospitalityReports';
import type { HospitalityPeriod } from './useHospitalityReport';
export const hospitalityMoney = (value: number) =>
  `₹${Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export function HospitalityReportFrame(p: HospitalityReportLayoutProps) {
  const mode = isMobileAppShell() ? 'mobile' : isElectronAppShell() ? 'desktop' : 'web';
  const Layout = mode === 'mobile' ? MobileReportLayout : mode === 'desktop' ? DesktopReportLayout : WebReportLayout;
  return (
    <ReportLayoutContext.Provider value={mode}>
      <Layout {...p} />
    </ReportLayoutContext.Provider>
  );
}
export function ReportControls(p: {
  period: HospitalityPeriod;
  setPeriod: (period: HospitalityPeriod) => void;
  loading: boolean;
  refresh: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="hospitality-report-controls">
      <div role="group" aria-label="Report period">
        {(['today', 'week'] as const).map(period => (
          <button key={period} type="button" aria-pressed={p.period === period} onClick={() => p.setPeriod(period)}>
            {period === 'today' ? 'Today' : 'This week'}
          </button>
        ))}
      </div>
      <button type="button" disabled={p.loading} onClick={p.refresh}>
        Refresh report
      </button>
      {p.children}
    </div>
  );
}
