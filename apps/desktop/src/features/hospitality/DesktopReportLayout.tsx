import type { HospitalityReportLayoutProps } from '../../../../../packages/design/hospitalityReports';
export function DesktopReportLayout(p: HospitalityReportLayoutProps) {
  return (
    <div className="hospitality-report hospitality-report-desktop">
      <header>
        <h1>{p.title}</h1>
        <p>{p.description}</p>
      </header>
      <div className="hospitality-report-columns">
        <aside aria-label="Report controls">
          {p.controls}
          {p.summary}
        </aside>
        <div className="hospitality-report-body">
          {p.notice}
          {p.children}
        </div>
      </div>
    </div>
  );
}
