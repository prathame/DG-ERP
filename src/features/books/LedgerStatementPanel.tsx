import { ReportLedger } from '../../../packages/design/reports';
import React, { useEffect, useState } from 'react';
import { fetchApi } from '../../api';
import { LoadingSpinner } from '../../components/ui';
import { ArrowLeft } from 'lucide-react';
import { defaultDateRangeFromReportingPeriod } from '../../lib/reportingPeriod';

function money(n: number) {
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

function fyDefaults() {
  return defaultDateRangeFromReportingPeriod();
}

interface StatementResponse {
  ledger: { id: string; name: string; groupName?: string; ledgerType?: string; nature?: string };
  from: string | null;
  to: string | null;
  opening: { debit: number; credit: number; balanceLabel: string };
  lines: Array<{
    voucherId: string;
    date: string;
    voucherNumber?: string;
    voucherType: string;
    narration?: string;
    debit: number;
    credit: number;
    balanceLabel: string;
  }>;
  totals: { debit: number; credit: number };
  closing: { debit: number; credit: number; balanceLabel: string };
  count: number;
}

export function LedgerStatementPanel({
  ledgerId,
  ledgerName,
  onBack,
  onOpenVoucher,
}: {
  ledgerId: string;
  ledgerName?: string;
  onBack: () => void;
  onOpenVoucher: (voucherId: string) => void;
}) {
  const defaults = fyDefaults();
  const [from, setFrom] = useState(defaults.from);
  const [to, setTo] = useState(defaults.to);
  const [data, setData] = useState<StatementResponse | null>(null);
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
        const qs = new URLSearchParams();
        if (from) qs.set('from', from);
        if (to) qs.set('to', to);
        const row = await fetchApi<StatementResponse>(`/books/ledgers/${ledgerId}/statement?${qs}`);
        if (!cancelled) setData(row);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load statement');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ledgerId, from, to, retry]);

  return (
    <div className="report-body">
      <header className="business-sheet accounts-register-controls">
        <div className="business-actions">
          <button type="button" onClick={onBack}>
            <ArrowLeft size={16} aria-hidden="true" />
            Back to ledgers
          </button>
        </div>
        <h3>{data?.ledger.name || ledgerName || 'Ledger'}</h3>
        <p className="record-field-hint">
          Ledger statement — opening, voucher movements and closing balance
          {data?.ledger.groupName ? ` · ${data.ledger.groupName}` : ''}
        </p>
        <div className="catalog-toolbar">
          <label className="business-field">
            <span>From date</span>
            <input type="date" value={from} onChange={event => setFrom(event.target.value)} />
          </label>
          <label className="business-field">
            <span>To date</span>
            <input type="date" value={to} onChange={event => setTo(event.target.value)} />
          </label>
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
        <div role="status" className="business-empty">
          <LoadingSpinner />
          <span>Loading statement…</span>
        </div>
      ) : !error && data ? (
        <ReportLedger
          title="Ledger movements"
          summary={`${data.count} entries${data.lines.length ? '' : ' — no voucher entries in this period'}`}
          columns={[
            { key: 'voucher', label: 'Voucher' },
            { key: 'date', label: 'Date' },
            { key: 'type', label: 'Type' },
            { key: 'narration', label: 'Particulars' },
            { key: 'debit', label: 'Debit', numeric: true },
            { key: 'credit', label: 'Credit', numeric: true },
            { key: 'balance', label: 'Balance', numeric: true },
          ]}
          rows={[
            {
              id: 'opening',
              cells: {
                voucher: 'Opening balance',
                debit: data.opening.debit ? money(data.opening.debit) : '—',
                credit: data.opening.credit ? money(data.opening.credit) : '—',
                balance: data.opening.balanceLabel,
              },
            },
            ...data.lines.map((line, index) => ({
              id: `${line.voucherId}-${index}`,
              cells: {
                voucher: (
                  <div className="business-actions">
                    <button
                      type="button"
                      onClick={() => onOpenVoucher(line.voucherId)}
                      aria-label={`Open voucher ${line.voucherNumber || line.voucherType}`}
                    >
                      {line.voucherNumber || line.voucherType}
                    </button>
                  </div>
                ),
                date: line.date,
                type: line.voucherType,
                narration: line.narration || '—',
                debit: line.debit ? money(line.debit) : '—',
                credit: line.credit ? money(line.credit) : '—',
                balance: line.balanceLabel,
              },
            })),
          ]}
          footer={{
            voucher: 'Period totals / Closing',
            debit: money(data.totals.debit),
            credit: money(data.totals.credit),
            balance: data.closing.balanceLabel,
          }}
        />
      ) : null}
    </div>
  );
}
