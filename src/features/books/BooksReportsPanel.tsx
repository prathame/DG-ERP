import {
  ReportLayoutContext,
  ReportLedger,
  ReportMetrics,
  ReportStatements,
  ReportOutcome,
  signTone,
} from '../../../packages/design/reports';
import { isMobileAppShell, isElectronAppShell } from '../../lib/mobileAppShell';
import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { fetchApi } from '../../api';
import { LoadingSpinner, PeriodPresetChips, FinancialYearSelect, useToast } from '../../components/ui';
import { downloadApiCsv } from '../../lib/downloadApiCsv';
import { useTranslation } from '../../i18n';
import {
  applyFinancialYear,
  applyReportingPreset,
  defaultDateRangeFromReportingPeriod,
  indianLastFyRange,
  matchFyStartYear,
  readReportingPeriod,
  type ReportingPeriodPreset,
} from '../../lib/reportingPeriod';

function money(n: number) {
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

function fyDefaults() {
  return defaultDateRangeFromReportingPeriod();
}

type ReportKind = 'tb' | 'trading' | 'pnl' | 'bs';

interface TbResponse {
  from: string | null;
  to: string | null;
  balanced: boolean;
  totals: {
    openingDebit: number;
    openingCredit: number;
    periodDebit: number;
    periodCredit: number;
    closingDebit: number;
    closingCredit: number;
  };
  rows: Array<{
    ledgerId: string;
    name: string;
    groupName?: string | null;
    openingDebit: number;
    openingCredit: number;
    periodDebit: number;
    periodCredit: number;
    closingDebit: number;
    closingCredit: number;
  }>;
}

interface TradingResponse {
  from: string | null;
  to: string | null;
  debit: Array<{ name: string; amount: number }>;
  credit: Array<{ name: string; amount: number }>;
  totalDebit: number;
  totalCredit: number;
  grossProfit: number;
  grossLabel: string;
}

interface PnlResponse {
  from: string | null;
  to: string | null;
  income: Array<{ name: string; amount: number }>;
  expenses: Array<{ name: string; amount: number }>;
  totalIncome: number;
  totalExpenses: number;
  netProfit: number;
  netLabel: string;
}

interface BsResponse {
  asOf: string | null;
  assets: Array<{ name: string; amount: number }>;
  liabilities: Array<{ name: string; amount: number }>;
  capital: Array<{ name: string; amount: number }>;
  totalAssets: number;
  totalLiabilities: number;
  totalCapital: number;
  totalLiabilitiesAndCapital: number;
  netProfit: number;
  balanced: boolean;
  difference: number;
}

export function BooksReportsPanel({
  lockedKind,
  hideSourceNote = false,
}: {
  /** When set, show only this report (used from Accounts — no duplicate P&L/BS switcher). */
  lockedKind?: ReportKind;
  hideSourceNote?: boolean;
} = {}) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const defaults = fyDefaults();
  const [selectedKind, setKind] = useState<ReportKind>(lockedKind || 'tb');
  const kind = lockedKind || selectedKind;
  const [from, setFrom] = useState(defaults.from);
  const [to, setTo] = useState(defaults.to);
  const [periodPreset, setPeriodPreset] = useState<ReportingPeriodPreset | null>(
    () => readReportingPeriod()?.preset ?? null,
  );
  const [fyStartYear, setFyStartYear] = useState<number | null>(
    () =>
      readReportingPeriod()?.fyStartYear ?? matchFyStartYear(readReportingPeriod()?.from, readReportingPeriod()?.to),
  );
  const [compareLastFy, setCompareLastFy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [exporting, setExporting] = useState(false);
  const exportPending = React.useRef(false);
  const [tb, setTb] = useState<TbResponse | null>(null);
  const [trading, setTrading] = useState<TradingResponse | null>(null);
  const [pnl, setPnl] = useState<PnlResponse | null>(null);
  const [pnlPrev, setPnlPrev] = useState<PnlResponse | null>(null);
  const [bs, setBs] = useState<BsResponse | null>(null);

  const periodPresets = [
    { id: 'quarter' as const, label: t('common.thisQuarter') },
    { id: 'month' as const, label: t('common.thisMonth') },
  ];

  const applyPeriod = (id: ReportingPeriodPreset) => {
    const applied = applyReportingPreset(id);
    if (!applied) return;
    setFrom(applied.from);
    setTo(applied.to);
    setPeriodPreset(id);
    if (id !== 'fy' && id !== 'lastFy') setFyStartYear(null);
  };

  const applyFyYear = (startYear: number) => {
    const fy = applyFinancialYear(startYear);
    setFrom(fy.from);
    setTo(fy.to);
    setPeriodPreset('fy');
    setFyStartYear(fy.startYear);
  };

  useEffect(() => {
    if (lockedKind) setKind(lockedKind);
  }, [lockedKind]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      setTb(null);
      setTrading(null);
      setPnl(null);
      setPnlPrev(null);
      setBs(null);
      try {
        const qs = new URLSearchParams();
        if (from) qs.set('from', from);
        if (to) qs.set('to', to);
        if (kind === 'tb') {
          const data = await fetchApi<TbResponse>(`/books/trial-balance?${qs}`);
          if (!cancelled) {
            setTb(data);
            setTrading(null);
            setPnl(null);
            setPnlPrev(null);
            setBs(null);
          }
        } else if (kind === 'trading') {
          const data = await fetchApi<TradingResponse>(`/books/trading-account?${qs}`);
          if (!cancelled) {
            setTrading(data);
            setTb(null);
            setPnl(null);
            setPnlPrev(null);
            setBs(null);
          }
        } else if (kind === 'pnl') {
          const data = await fetchApi<PnlResponse>(`/books/profit-loss?${qs}`);
          let prev: PnlResponse | null = null;
          if (compareLastFy) {
            const last = indianLastFyRange();
            const prevQs = new URLSearchParams({ from: last.from, to: last.to });
            prev = await fetchApi<PnlResponse>(`/books/profit-loss?${prevQs}`);
          }
          if (!cancelled) {
            setPnl(data);
            setPnlPrev(prev);
            setTb(null);
            setTrading(null);
            setBs(null);
          }
        } else {
          const data = await fetchApi<BsResponse>(`/books/balance-sheet?asOf=${encodeURIComponent(to)}`);
          if (!cancelled) {
            setBs(data);
            setTb(null);
            setTrading(null);
            setPnl(null);
            setPnlPrev(null);
          }
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load report');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [kind, from, to, compareLastFy, retry]);

  const tabs: { id: ReportKind; label: string }[] = [
    { id: 'tb', label: 'Trial balance' },
    { id: 'trading', label: 'Trading A/c' },
    { id: 'pnl', label: 'Profit & loss' },
    { id: 'bs', label: 'Balance sheet' },
  ];

  const hasReportData =
    (kind === 'tb' && tb) || (kind === 'trading' && trading) || (kind === 'pnl' && pnl) || (kind === 'bs' && bs);

  const exportCsv = async () => {
    if (loading || error || !hasReportData || exportPending.current) return;
    exportPending.current = true;
    setExporting(true);
    try {
      const qs = new URLSearchParams({ format: 'csv' });
      if (kind === 'bs') {
        if (to) qs.set('asOf', to);
        await downloadApiCsv(`/api/books/balance-sheet?${qs}`, `balance-sheet-${to || 'today'}.csv`);
        return;
      }
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      const endpoints: Record<Exclude<ReportKind, 'bs'>, string> = {
        tb: '/api/books/trial-balance',
        trading: '/api/books/trading-account',
        pnl: '/api/books/profit-loss',
      };
      const names: Record<Exclude<ReportKind, 'bs'>, string> = {
        tb: 'trial-balance',
        trading: 'trading-account',
        pnl: 'profit-loss',
      };
      const k = kind as Exclude<ReportKind, 'bs'>;
      await downloadApiCsv(`${endpoints[k]}?${qs}`, `${names[k]}-${from || 'all'}-to-${to || 'all'}.csv`);
    } catch {
      toast('CSV download failed', 'error');
    } finally {
      exportPending.current = false;
      setExporting(false);
    }
  };

  const tbColumns = [
    { key: 'openingDebit', label: 'Opening debit', numeric: true },
    { key: 'openingCredit', label: 'Opening credit', numeric: true },
    { key: 'periodDebit', label: 'Period debit', numeric: true },
    { key: 'periodCredit', label: 'Period credit', numeric: true },
    { key: 'closingDebit', label: 'Closing debit', numeric: true },
    { key: 'closingCredit', label: 'Closing credit', numeric: true },
  ] as const;
  const statementLines = (rows: Array<{ name: string; amount: number }>, empty: string) =>
    rows.length ? rows.map(row => ({ label: row.name, value: money(row.amount) })) : [{ label: empty, value: '—' }];

  return (
    <ReportLayoutContext.Provider value={isMobileAppShell() ? 'mobile' : isElectronAppShell() ? 'desktop' : 'web'}>
      <div className="report-body">
        <header className="business-sheet accounts-register-controls">
          <h3>{tabs.find(tab => tab.id === kind)?.label}</h3>
          {!hideSourceNote && <p className="record-field-hint">From double-entry ledgers and vouchers.</p>}
          {!lockedKind && (
            <div className="business-actions" role="group" aria-label="Books report">
              {tabs.map(tab => (
                <button key={tab.id} type="button" aria-pressed={kind === tab.id} onClick={() => setKind(tab.id)}>
                  {tab.label}
                </button>
              ))}
            </div>
          )}
          <div className="catalog-toolbar">
            {kind !== 'bs' && (
              <label className="business-field">
                <span>From date</span>
                <input
                  type="date"
                  value={from}
                  onChange={event => {
                    setFrom(event.target.value);
                    setPeriodPreset('custom');
                  }}
                />
              </label>
            )}
            <label className="business-field">
              <span>{kind === 'bs' ? 'As of' : 'To date'}</span>
              <input
                type="date"
                value={to}
                onChange={event => {
                  setTo(event.target.value);
                  setPeriodPreset('custom');
                }}
              />
            </label>
            <FinancialYearSelect
              value={fyStartYear}
              from={from}
              to={to}
              onChange={applyFyYear}
              label={t('common.financialYear')}
            />
            <PeriodPresetChips presets={periodPresets} activeId={periodPreset} onSelect={applyPeriod} />
          </div>
          {kind === 'pnl' && (
            <label className="business-filter">
              <input
                type="checkbox"
                checked={compareLastFy}
                onChange={event => setCompareLastFy(event.target.checked)}
              />
              Compare vs last FY
            </label>
          )}
          <div className="business-actions">
            <button
              type="button"
              disabled={loading || !!error || !hasReportData || exporting}
              onClick={() => void exportCsv()}
            >
              <Download size={16} aria-hidden="true" />
              {exporting ? 'Exporting…' : 'Export CSV'}
            </button>
          </div>
        </header>
        {error && (
          <div className="business-sheet accounts-register-controls" role="alert">
            <p className="record-field-error">{error}</p>
            <div className="business-actions">
              <button type="button" onClick={() => setRetry(value => value + 1)}>
                Retry loading
              </button>
            </div>
          </div>
        )}
        {loading ? (
          <div className="business-empty" role="status">
            <LoadingSpinner />
            <span>Loading report…</span>
          </div>
        ) : error ? null : kind === 'tb' && tb ? (
          <>
            <ReportOutcome
              label={tb.balanced ? 'Trial balance balanced' : 'Out of balance'}
              value={`Closing Dr ₹${money(tb.totals.closingDebit)} ${tb.balanced ? '=' : 'vs'} Cr ₹${money(tb.totals.closingCredit)}`}
              tone={tb.balanced ? 'positive' : 'negative'}
            />
            <ReportLedger
              title="Trial balance ledgers"
              columns={[{ key: 'name', label: 'Ledger' }, { key: 'group', label: 'Group' }, ...tbColumns]}
              rows={tb.rows.map(row => ({
                id: row.ledgerId,
                cells: {
                  name: row.name,
                  group: row.groupName || '—',
                  ...Object.fromEntries(
                    tbColumns.map(column => [column.key, row[column.key] ? money(row[column.key]) : '—']),
                  ),
                },
              }))}
              footer={{
                name: 'Totals',
                ...Object.fromEntries(tbColumns.map(column => [column.key, money(tb.totals[column.key])])),
              }}
            />
            {!tb.rows.length && (
              <ReportMetrics
                items={tbColumns.map(column => ({ label: column.label, value: money(tb.totals[column.key]) }))}
              />
            )}
          </>
        ) : kind === 'trading' && trading ? (
          <>
            <ReportStatements
              sides={[
                {
                  title: 'Debit',
                  lines: statementLines(trading.debit, 'No debit lines'),
                  total: { label: 'Total debit', value: money(trading.totalDebit) },
                },
                {
                  title: 'Credit',
                  lines: statementLines(trading.credit, 'No credit lines'),
                  total: { label: 'Total credit', value: money(trading.totalCredit) },
                },
              ]}
            />
            <ReportOutcome
              label={trading.grossLabel}
              value={`₹${money(Math.abs(trading.grossProfit))}`}
              tone={signTone(trading.grossProfit)}
              detail="Carries to Profit & Loss"
            />
          </>
        ) : kind === 'pnl' && pnl ? (
          <>
            {pnlPrev && (
              <section aria-label="This period vs last financial year">
                <ReportMetrics
                  items={[
                    { label: 'Current net', value: `₹${money(pnl.netProfit)}` },
                    { label: 'Last FY net', value: `₹${money(pnlPrev.netProfit)}` },
                    {
                      label: 'Change',
                      value: `₹${money(pnl.netProfit - pnlPrev.netProfit)}`,
                      tone: signTone(pnl.netProfit - pnlPrev.netProfit),
                    },
                  ]}
                />
              </section>
            )}
            <ReportStatements
              sides={[
                {
                  title: 'Income',
                  lines: statementLines(pnl.income, 'No income in period'),
                  total: { label: 'Total income', value: money(pnl.totalIncome) },
                },
                {
                  title: 'Expenses',
                  lines: statementLines(pnl.expenses, 'No expenses in period'),
                  total: { label: 'Total expenses', value: money(pnl.totalExpenses) },
                },
              ]}
            />
            <ReportOutcome
              label={pnl.netLabel}
              value={`₹${money(Math.abs(pnl.netProfit))}`}
              tone={signTone(pnl.netProfit)}
            />
          </>
        ) : kind === 'bs' && bs ? (
          <>
            <ReportOutcome
              label={bs.balanced ? 'Balance sheet tallies' : `Difference ₹${money(bs.difference)}`}
              value={`Assets ₹${money(bs.totalAssets)} ${bs.balanced ? '=' : 'vs'} Liabilities + Capital ₹${money(bs.totalLiabilitiesAndCapital)}`}
              tone={bs.balanced ? 'positive' : 'negative'}
            />
            <ReportStatements
              sides={[
                {
                  title: 'Assets',
                  lines: statementLines(bs.assets, 'None'),
                  total: { label: 'Total assets', value: money(bs.totalAssets) },
                },
                {
                  title: 'Liabilities',
                  lines: statementLines(bs.liabilities, 'None'),
                  total: { label: 'Total liabilities', value: money(bs.totalLiabilities) },
                },
                {
                  title: 'Capital',
                  lines: statementLines(bs.capital, 'None'),
                  total: { label: 'Total capital', value: money(bs.totalCapital) },
                },
              ]}
            />
          </>
        ) : null}
      </div>
    </ReportLayoutContext.Provider>
  );
}
