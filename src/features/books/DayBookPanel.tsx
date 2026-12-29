import { ReportLedger } from '../../../packages/design/reports';
import React, { useEffect, useState } from 'react';
import { fetchApi } from '../../api';
import { LoadingSpinner } from '../../components/ui';

function money(n: number) {
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

interface DayBookRow {
  voucherId: string;
  date: string;
  voucherNumber?: string;
  voucherType: string;
  ledgerName: string;
  debit: number;
  credit: number;
  narration?: string;
}

export function DayBookPanel({ onOpenVoucher }: { onOpenVoucher: (voucherId: string) => void }) {
  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [rows, setRows] = useState<DayBookRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      setRows([]);
      try {
        const qs = new URLSearchParams();
        if (from) qs.set('from', from);
        if (to) qs.set('to', to);
        const data = await fetchApi<DayBookRow[]>(`/books/day-book?${qs}`);
        if (!cancelled) setRows(data);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load day book');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [from, to, retry]);

  const totalDebit = rows.reduce((sum, row) => sum + (row.debit || 0), 0);
  const totalCredit = rows.reduce((sum, row) => sum + (row.credit || 0), 0);

  return (
    <div className="report-body">
      <header className="business-sheet accounts-register-controls">
        <h3>Books day book</h3>
        <p className="record-field-hint">
          Every debit and credit line from Books vouchers. This is separate from the Ops Accounts day book.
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
        <div className="business-empty" role="status">
          <LoadingSpinner />
          <span>Loading day book…</span>
        </div>
      ) : (
        !error && (
          <ReportLedger
            title="Voucher entries"
            summary={`${rows.length} lines`}
            empty="No entries in this date range."
            columns={[
              { key: 'voucher', label: 'Voucher' },
              { key: 'date', label: 'Date' },
              { key: 'type', label: 'Type' },
              { key: 'ledger', label: 'Ledger' },
              { key: 'narration', label: 'Narration' },
              { key: 'debit', label: 'Debit', numeric: true },
              { key: 'credit', label: 'Credit', numeric: true },
            ]}
            rows={rows.map((row, index) => ({
              id: `${row.voucherId}-${index}`,
              cells: {
                voucher: (
                  <div className="business-actions">
                    <button
                      type="button"
                      onClick={() => onOpenVoucher(row.voucherId)}
                      aria-label={`Open voucher ${row.voucherNumber || row.voucherType}`}
                    >
                      {row.voucherNumber || 'View voucher'}
                    </button>
                  </div>
                ),
                date: typeof row.date === 'string' ? row.date.slice(0, 10) : String(row.date),
                type: row.voucherType.toUpperCase(),
                ledger: row.ledgerName,
                narration: row.narration || '—',
                debit: row.debit ? money(row.debit) : '—',
                credit: row.credit ? money(row.credit) : '—',
              },
            }))}
            footer={{ voucher: `Totals (${rows.length} lines)`, debit: money(totalDebit), credit: money(totalCredit) }}
          />
        )
      )}
    </div>
  );
}
