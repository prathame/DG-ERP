import { ArrowUpRight } from 'lucide-react';
import { getTabLabel } from '../../../../src/lib/utils';
import { useTranslation } from '../../../../src/i18n';
import type { Tab } from '../../../../src/types';
import type { GlobalSearchNavigate } from '../../../../src/lib/globalSearch';
import { MetricInfoTip } from '../../../../src/features/analytics/MetricInfoTip';
import { TransactionCalendar } from '../../../../src/features/analytics/TransactionCalendar';
import {
  formatAnalyticsMoney as fmt,
  isOutflowActivity,
  type AnalyticsDashboardProps,
} from '../../../../packages/design/analytics';

const TONE: Record<string, 'positive' | 'negative' | 'accent' | undefined> = {
  green: 'positive',
  rose: 'negative',
  amber: 'accent',
};

/** Browser reporting layout: period bar, KPI strip, calendar, ranked ledgers. Data stays in AnalyticsView. */
export function WebAnalyticsDashboard(p: AnalyticsDashboardProps) {
  const { t } = useTranslation();
  const presets = p.rangePresets
    .filter(r => r.id !== 'custom' && r.id !== 'overall')
    .concat(p.rangePresets.filter(r => r.id === 'overall' || r.id === 'custom'));
  const masters: { label: string; count: number; nav: GlobalSearchNavigate }[] = p.counts
    ? [
        ...(!p.hideCustomerMaster
          ? [
              {
                label: t('masters.customers'),
                count: p.counts.customerMaster,
                nav: { tab: 'masters' as Tab, master: 'customer' as const },
              },
            ]
          : []),
        {
          label: p.vendorsLabel || t('masters.vendors'),
          count: p.counts.vendorMaster,
          nav: { tab: 'masters' as Tab, master: 'vendor' as const },
        },
        // Same destination as the Masters hub Products tile.
        { label: t('dashboard.products'), count: p.counts.itemMaster, nav: { tab: 'inventory' as Tab } },
        {
          label: t('masters.banks'),
          count: p.counts.bankMaster,
          nav: { tab: 'masters' as Tab, master: 'bank' as const },
        },
      ]
    : [];

  return (
    <div className="web-analytics">
      <header className="web-analytics-hero">
        <div>
          <p className="business-eyebrow">Business overview</p>
          <h2>{getTabLabel('analytics', t('nav.analytics'))}</h2>
          <p>{t('dashboard.subtitle')}</p>
        </div>
        <div className="web-analytics-period" role="group" aria-label="Reporting period">
          {presets.map(r => (
            <button key={r.id} type="button" aria-pressed={p.range === r.id} onClick={() => p.onRange(r.id)}>
              {r.label}
            </button>
          ))}
        </div>
      </header>

      {p.customSlot && <div className="business-sheet web-analytics-custom">{p.customSlot}</div>}

      <section className="business-sheet" aria-label={t('dashboard.moneyOverview')} aria-busy={p.moneyLoading}>
        <dl className="web-analytics-kpis">
          {p.moneyLoading
            ? Array.from({ length: 6 }).map((_, i) => (
                <div key={i} aria-hidden="true">
                  <dt>&nbsp;</dt>
                  <dd className="web-analytics-skeleton" />
                </div>
              ))
            : p.moneyTiles.map(tile => (
                <div key={tile.id} data-tone={TONE[tile.accent]}>
                  <dt>
                    <span>{tile.label}</span>
                    {tile.info ? <MetricInfoTip text={tile.info} /> : null}
                  </dt>
                  <dd>{fmt(tile.value)}</dd>
                  {tile.hint ? <dd className="web-analytics-hint">{tile.hint}</dd> : null}
                </div>
              ))}
        </dl>
      </section>

      <div className="web-analytics-columns">
        <section className="business-sheet web-analytics-calendar" aria-labelledby="web-analytics-calendar">
          <div className="finance-section-title">
            <h3 id="web-analytics-calendar">{t('dashboard.moneyOverview')}</h3>
            <span className="document-money">{fmt(p.revenueHighlight)}</span>
          </div>
          <TransactionCalendar variant="desktop" activityLabel={p.activityLabel} onOpenActivity={p.onOpenActivity} />
        </section>

        <div className="web-analytics-side">
          <section
            className="business-sheet web-invoice-ledger web-analytics-ledger"
            aria-labelledby="web-analytics-due"
          >
            <div className="finance-section-title">
              <h3 id="web-analytics-due">
                {p.outstandingLabel} {p.vendorsLabel}
              </h3>
              <button type="button" className="workspace-link-button" onClick={() => p.setActiveTab('finance')}>
                {t('common.viewAll')} <ArrowUpRight size={14} aria-hidden="true" />
              </button>
            </div>
            {p.vendors.length === 0 ? (
              <p className="business-empty">{t('dashboard.noOutstanding')}</p>
            ) : (
              <div className="document-ledger-scroll" role="region" aria-label="Outstanding parties" tabIndex={0}>
                <table>
                  <thead>
                    <tr>
                      <th scope="col">#</th>
                      <th scope="col">{t('dashboard.partySpotlight')}</th>
                      <th scope="col" className="document-money">
                        {t('dashboard.outstanding')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.vendors.slice(0, 6).map((v, i) => (
                      <tr key={v.vendorId}>
                        <td>{i + 1}</td>
                        <th scope="row">
                          <button
                            type="button"
                            className="document-ledger-open"
                            onClick={() => p.onOpenOutstandingParty(v)}
                          >
                            <strong>{v.vendorName}</strong>
                          </button>
                        </th>
                        <td className="document-money" data-tone="negative">
                          {fmt(v.balance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section
            className="business-sheet web-invoice-ledger web-analytics-ledger"
            aria-labelledby="web-analytics-activity"
          >
            <div className="finance-section-title">
              <h3 id="web-analytics-activity">{t('dashboard.recentActivity')}</h3>
              <button type="button" className="workspace-link-button" onClick={() => p.setActiveTab('accounts')}>
                Full ledger <ArrowUpRight size={14} aria-hidden="true" />
              </button>
            </div>
            {p.activity.length === 0 ? (
              <p className="business-empty">{t('dashboard.noActivity')}</p>
            ) : (
              <div className="document-ledger-scroll" role="region" aria-label="Recent activity" tabIndex={0}>
                <table>
                  <tbody>
                    {p.activity.slice(0, 8).map(a => {
                      const out = isOutflowActivity(a);
                      return (
                        <tr key={a.id + a.type}>
                          <th scope="row">
                            <button type="button" className="document-ledger-open" onClick={() => p.onOpenActivity(a)}>
                              <strong>{a.label}</strong>
                              <small>
                                {p.activityLabel(a.type)} · {p.relativeTime(a.date)}
                              </small>
                            </button>
                          </th>
                          <td className="document-money" data-tone={out ? 'negative' : 'positive'}>
                            {out ? '−' : '+'}
                            {fmt(a.amount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>

      {p.payroll && (
        <section
          className="business-sheet web-invoice-ledger web-analytics-ledger"
          aria-labelledby="web-analytics-payroll"
        >
          <div className="finance-section-title">
            <h3 id="web-analytics-payroll">
              {t('dashboard.staffPayroll')}
              {p.payrollPeriodLabel ? ` — ${p.payrollPeriodLabel}` : ''}
            </h3>
            <button
              type="button"
              className="workspace-link-button"
              onClick={() => p.onNavigateEntity({ tab: 'masters', master: 'staff' })}
            >
              {t('dashboard.manageStaff')}
            </button>
          </div>
          <dl className="finance-summary">
            <div>
              <dt>{t('dashboard.totalPaid')}</dt>
              <dd>{fmt(p.payroll.grandTotal)}</dd>
            </div>
            <div>
              <dt>{t('dashboard.staff')}</dt>
              <dd>{p.payroll.byStaff.length}</dd>
            </div>
            <div>
              <dt>{t('dashboard.advances')}</dt>
              <dd>{fmt(p.payroll.advanceOutstanding)}</dd>
            </div>
          </dl>
          {p.payroll.byStaff.length > 0 && (
            <div className="document-ledger-scroll" role="region" aria-label="Staff payroll" tabIndex={0}>
              <table aria-label={t('dashboard.topStaffByPayment')}>
                <thead>
                  <tr>
                    <th scope="col">{t('dashboard.topStaffByPayment')}</th>
                    <th scope="col">{t('dashboard.payments')}</th>
                    <th scope="col" className="document-money">
                      {t('dashboard.totalPaid')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {p.payroll.byStaff.slice(0, 5).map(s => (
                    <tr key={s.name}>
                      <th scope="row">{s.name}</th>
                      <td>{s.payments}</td>
                      <td className="document-money">{fmt(s.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {masters.length > 0 && (
        <nav className="web-analytics-masters" aria-label="Master records">
          {masters.map(m => (
            <button key={m.label} type="button" className="business-sheet" onClick={() => p.onNavigateEntity(m.nav)}>
              <strong>{m.count}</strong>
              <span>{m.label}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
