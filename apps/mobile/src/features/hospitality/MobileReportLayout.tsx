import type { HospitalityReportLayoutProps } from '../../../../../packages/design/hospitalityReports';
export function MobileReportLayout(p: HospitalityReportLayoutProps) {
  return (
    <div className="hospitality-report hospitality-report-mobile">
      <header>
        <h1>{p.title}</h1>
        <p>{p.description}</p>
      </header>
      {p.controls}
      {p.notice}
      {p.summary}
      <div className="hospitality-report-body">{p.children}</div>
    </div>
  );
}
