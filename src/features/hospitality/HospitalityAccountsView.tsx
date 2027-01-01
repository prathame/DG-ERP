import { hospApi } from './hospApi';
import { exportToCsv } from '../../lib/utils';
import { useHospitalityReport } from './useHospitalityReport';
import { HospitalityReportFrame, ReportControls, hospitalityMoney } from './HospitalityReportFrame';
import { ReportLedger, ReportMetrics } from '../../../packages/design/reports';
export function HospitalityAccountsView() {
  const report = useHospitalityReport(hospApi.accountsSummary);
  const { data } = report;
  return (
    <HospitalityReportFrame
      title="Sales summary"
      description="Billed/closed food orders and recorded expenses. Use Books for full accounts and tax statements."
      controls={
        <ReportControls {...report}>
          <button
            type="button"
            disabled={!data || report.loading || !!report.error || !data.byDay.length}
            onClick={() => {
              if (data)
                exportToCsv(
                  data.byDay.map(day => ({
                    date: day.date,
                    revenue: day.revenue,
                    orders: day.orders,
                    dineIn: day.dineIn,
                    parcel: day.parcel,
                  })),
                  `hospitality-sales-${report.period}`,
                );
            }}
          >
            Export daily sales
          </button>
        </ReportControls>
      }
      notice={
        <>
          {report.loading && <p role="status">Loading sales summary…</p>}
          {report.error && (
            <p role="alert">Could not load sales summary. {report.error} Use Refresh report to retry.</p>
          )}
        </>
      }
      summary={
        data && (
          <ReportMetrics
            items={[
              {
                label: 'Food sales',
                value: hospitalityMoney(data.sales.revenue),
                hint: `${data.sales.orderCount} billed / closed orders`,
              },
              {
                label: 'Dine-in',
                value: hospitalityMoney(data.sales.dineIn.revenue),
                hint: `${data.sales.dineIn.orders} orders`,
              },
              {
                label: 'Parcel',
                value: hospitalityMoney(data.sales.parcel.revenue),
                hint: `${data.sales.parcel.orders} orders`,
              },
              {
                label: 'Expenses',
                value: hospitalityMoney(data.expenses.total),
                hint: `${data.expenses.count} entries`,
              },
            ]}
          />
        )
      }
    >
      {data && (
        <>
          <p>Period starts {data.periodStart.slice(0, 10)}.</p>
          <ReportLedger
            title="Daily sales"
            columns={[
              { key: 'date', label: 'Date' },
              { key: 'orders', label: 'Orders', numeric: true },
              { key: 'dineIn', label: 'Dine-in', numeric: true },
              { key: 'parcel', label: 'Parcel', numeric: true },
              { key: 'revenue', label: 'Revenue', numeric: true },
            ]}
            rows={data.byDay.map(day => ({ id: day.date, cells: { ...day, revenue: hospitalityMoney(day.revenue) } }))}
            empty="No billed orders in this period."
          />
          <ReportLedger
            title="Expenses by category"
            columns={[
              { key: 'category', label: 'Category' },
              { key: 'count', label: 'Entries', numeric: true },
              { key: 'total', label: 'Amount', numeric: true },
            ]}
            rows={data.expenses.byCategory.map(category => ({
              id: category.category,
              cells: { ...category, total: hospitalityMoney(category.total) },
            }))}
            empty="No expenses recorded for this period."
          />
          <section className="business-sheet hospitality-tax-note" aria-label="GST note">
            <h2>GST note</h2>
            <p>{data.gst.note}</p>
          </section>
        </>
      )}
    </HospitalityReportFrame>
  );
}
