import { hospApi } from './hospApi';
import { useHospitalityReport } from './useHospitalityReport';
import { HospitalityReportFrame, ReportControls, hospitalityMoney } from './HospitalityReportFrame';
import { ReportMetrics } from '../../../packages/design/reports';
export function HospitalityAnalyticsView() {
  const report = useHospitalityReport(hospApi.analytics, 15000);
  const { data } = report;
  return (
    <HospitalityReportFrame
      title="Service overview"
      description="Period sales alongside the current floor, kitchen and guest queue."
      controls={<ReportControls {...report} />}
      notice={
        <>
          {report.loading && <p role="status">Refreshing service overview…</p>}
          {report.error && (
            <p role="alert">
              Could not refresh. {report.error}{' '}
              {data ? 'Showing the last successful snapshot.' : 'No figures available.'} Use Refresh report to retry.
            </p>
          )}
        </>
      }
      summary={
        data && (
          <ReportMetrics
            items={[
              {
                label: 'Revenue',
                value: hospitalityMoney(data.orders.revenue),
                hint: `${data.orders.total} billed / closed orders`,
              },
              { label: 'Dine-in orders', value: data.orders.dineIn },
              { label: 'Parcel orders', value: data.orders.parcel },
            ]}
          />
        )
      }
    >
      {data && (
        <>
          <p>Sales period starts {data.periodStart.slice(0, 10)}. Live service counts refresh every 15 seconds.</p>
          <section aria-label="Live service">
            <h2>Live service</h2>
            <ReportMetrics
              items={[
                {
                  label: 'Busy tables',
                  value: `${data.tables.occupied + data.tables.billing}/${data.tables.total}`,
                  hint: `${data.tables.billing} billing`,
                },
                { label: 'Available tables', value: data.tables.available },
                { label: 'Cleaning', value: data.tables.cleaning },
                { label: 'Kitchen queue', value: data.kitchenQueueDepth, hint: 'Open kitchen items' },
                { label: 'Open parcels', value: data.parcelsOpen },
                { label: 'Waiting parties', value: data.queueWaiting },
              ]}
            />
          </section>
        </>
      )}
    </HospitalityReportFrame>
  );
}
