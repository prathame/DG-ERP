import type { ReactNode } from 'react';
import { ReportLayoutContext } from '../../../packages/design/reports';
import { isMobileAppShell, isElectronAppShell } from '../../lib/mobileAppShell';

/** Also covers report panels mounted directly by Accounts, outside BooksView. */
export function BooksReportSurface({ children }: { children: ReactNode }) {
  return (
    <ReportLayoutContext.Provider value={isMobileAppShell() ? 'mobile' : isElectronAppShell() ? 'desktop' : 'web'}>
      <div className="report-body">{children}</div>
    </ReportLayoutContext.Provider>
  );
}
