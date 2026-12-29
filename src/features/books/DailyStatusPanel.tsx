import { BooksReportSurface } from './BooksReportSurface';
import { ReportLedger, ReportMetrics } from '../../../packages/design/reports';
import React, { useEffect, useState } from 'react';
import { fetchApi } from '../../api';
import { LoadingSpinner } from '../../components/ui';

function money(n: number) {
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

interface DailyStatus {
  date: string;
  voucherCount: number;
  byType: Array<{ voucherType: string; count: number; amount: number }>;
  receipts: number;
  payments: number;
  sales: number;
  purchases: number;
  dayBookLines: number;
  openPdcCount: number;
  cashBalance: number | null;
  bankBalance: number | null;
}

const SHORTCUTS: { tab: string; label: string; hint: string }[] = [
  { tab: 'daybook', label: 'Day book', hint: 'All lines for the day' },
  { tab: 'cashbook', label: 'Cash book', hint: 'Cash movements' },
  { tab: 'bankbook', label: 'Bank book', hint: 'Bank movements' },
  { tab: 'bankrecon', label: 'Bank recon', hint: 'BRS / uncleared' },
  { tab: 'pdc', label: 'PDC', hint: 'Post-dated cheques' },
  { tab: 'booksales', label: 'Sales register', hint: 'Sales vouchers' },
  { tab: 'bookpurchase', label: 'Purchase register', hint: 'Purchase vouchers' },
  { tab: 'notes', label: 'Credit / Debit notes', hint: 'CN & DN' },
  { tab: 'trial', label: 'Trial balance', hint: 'As-on balances' },
  { tab: 'trading', label: 'Trading A/c', hint: 'Gross profit' },
  { tab: 'pnl', label: 'Profit & Loss', hint: 'Net result' },
  { tab: 'balance', label: 'Balance sheet', hint: 'Position' },
  { tab: 'products', label: 'Product ledger', hint: 'Item stock' },
  { tab: 'vouchers', label: 'Vouchers', hint: 'All vouchers' },
  { tab: 'outstanding', label: 'Outstanding', hint: 'Bill-wise collect' },
  { tab: 'ledger', label: 'Ledger', hint: 'Party / ledger books' },
];

export function DailyStatusPanel({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const [date, setDate] = useState(todayIso);
  const [data, setData] = useState<DailyStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      setData(null);
      try {
        const row = await fetchApi<DailyStatus>(`/books/daily-status?date=${encodeURIComponent(date)}`);
        if (!cancelled) setData(row);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load daily status');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [date, retry]);

  return (
    <BooksReportSurface>
      <header className="business-sheet accounts-register-controls">
        <h3>Daily status</h3>
        <p className="record-field-hint">Your daily Books snapshot and shortcuts to financial reports.</p>
        <label className="business-field">
          <span>Date</span>
          <input type="date" value={date} onChange={event => setDate(event.target.value)} />
        </label>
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
          <span>Loading daily status…</span>
        </div>
      ) : !error && data ? (
        <>
          <ReportMetrics
            items={[
              { label: 'Vouchers', value: String(data.voucherCount) },
              { label: 'Day-book lines', value: String(data.dayBookLines) },
              { label: 'Receipts', value: money(data.receipts) },
              { label: 'Payments', value: money(data.payments) },
              { label: 'Sales', value: money(data.sales) },
              { label: 'Purchases', value: money(data.purchases) },
              { label: 'Cash (as on)', value: data.cashBalance == null ? '—' : money(data.cashBalance) },
              { label: 'Bank (as on)', value: data.bankBalance == null ? '—' : money(data.bankBalance) },
            ]}
          />
          {data.openPdcCount > 0 && (
            <div className="business-actions">
              <button type="button" onClick={() => onNavigate('pdc')}>
                {data.openPdcCount} open PDC cheque{data.openPdcCount === 1 ? '' : 's'} — open PDC register
              </button>
            </div>
          )}
          {!!data.byType.length && (
            <ReportLedger
              title="Vouchers by type"
              columns={[
                { key: 'type', label: 'Type' },
                { key: 'count', label: 'Count', numeric: true },
                { key: 'amount', label: 'Amount', numeric: true },
              ]}
              rows={data.byType.map(row => ({
                id: row.voucherType,
                cells: { type: row.voucherType.toUpperCase(), count: row.count, amount: money(row.amount) },
              }))}
            />
          )}
          {data.voucherCount === 0 && <p className="business-empty">No posting vouchers on this date.</p>}
        </>
      ) : null}
      <section className="business-sheet accounts-register-controls" aria-label="Report shortcuts">
        <h3>Open report</h3>
        <div className="business-actions">
          {SHORTCUTS.map(shortcut => (
            <button key={shortcut.tab} type="button" onClick={() => onNavigate(shortcut.tab)} title={shortcut.hint}>
              <span>
                {shortcut.label}
                <small className="block record-field-hint">{shortcut.hint}</small>
              </span>
            </button>
          ))}
        </div>
      </section>
    </BooksReportSurface>
  );
}
