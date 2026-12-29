import { BooksReportSurface } from './BooksReportSurface';
import { ReportChip, ReportLedger } from '../../../packages/design/reports';
import React, { useEffect, useState } from 'react';
import { fetchApi } from '../../api';
import { LoadingSpinner } from '../../components/ui';
import { defaultDateRangeFromReportingPeriod } from '../../lib/reportingPeriod';

function money(n: number) {
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
}

type TradeKind = 'sales' | 'purchase';

interface TradeRow {
  voucherId: string;
  date: string;
  voucherNumber?: string | null;
  voucherType?: string;
  partyName?: string | null;
  contraName?: string | null;
  amount: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  narration?: string | null;
}

interface TradeResponse {
  kind: TradeKind;
  from: string | null;
  to: string | null;
  rows: TradeRow[];
  totals: { count: number; amount: number; taxable: number; cgst: number; sgst: number; igst: number };
}

export function TradeRegisterPanel({
  kind,
  onOpenVoucher,
}: {
  kind: TradeKind;
  onOpenVoucher: (voucherId: string) => void;
}) {
  const seeded = defaultDateRangeFromReportingPeriod();
  const [from, setFrom] = useState(seeded.from);
  const [to, setTo] = useState(seeded.to);
  const [data, setData] = useState<TradeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  const title = kind === 'sales' ? 'Sales register' : 'Purchase register';
  const endpoint = kind === 'sales' ? '/books/sales-register' : '/books/purchase-register';
  const partyLabel = kind === 'sales' ? 'Party / Customer' : 'Party / Supplier';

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
        const res = await fetchApi<TradeResponse>(`${endpoint}?${qs}`);
        if (!cancelled) setData(res);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : `Failed to load ${title.toLowerCase()}`);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [endpoint, from, to, title, retry]);

  const showGst = Boolean(
    data &&
    (Math.abs(data.totals.cgst) > 0 ||
      Math.abs(data.totals.sgst) > 0 ||
      Math.abs(data.totals.igst) > 0 ||
      Math.abs(data.totals.taxable) !== Math.abs(data.totals.amount)),
  );

  const gstColumns = [
    { key: 'taxable', label: 'Taxable', numeric: true },
    { key: 'cgst', label: 'CGST', numeric: true },
    { key: 'sgst', label: 'SGST', numeric: true },
    { key: 'igst', label: 'IGST', numeric: true },
  ];
  return (
    <BooksReportSurface>
      <header className="business-sheet accounts-register-controls">
        <h3>{title}</h3>
        <p className="record-field-hint">
          {kind === 'sales'
            ? 'Books sales vouchers for the period (Ops invoices and manual sales). Separate from the product Sales Register under Reports.'
            : 'Books purchase vouchers for the period (supplier bills and purchase returns).'}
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
          <span>Loading register…</span>
        </div>
      ) : (
        !error &&
        data && (
          <ReportLedger
            title={title}
            summary={`${data.totals.count || 0} voucher(s) · ₹${money(data.totals.amount || 0)}`}
            empty={`No ${kind} vouchers in this period.`}
            columns={[
              { key: 'voucher', label: 'Voucher' },
              { key: 'date', label: 'Date' },
              { key: 'party', label: partyLabel },
              ...(showGst ? gstColumns : []),
              { key: 'amount', label: 'Amount', numeric: true },
              { key: 'narration', label: 'Narration' },
            ]}
            rows={data.rows.map(row => ({
              id: row.voucherId,
              cells: {
                voucher: (
                  <div className="business-actions">
                    <button
                      type="button"
                      onClick={() => onOpenVoucher(row.voucherId)}
                      aria-label={`Open voucher ${row.voucherNumber || row.voucherType || ''}`}
                    >
                      {row.voucherNumber || 'View voucher'}
                    </button>
                    {row.voucherType === 'purchase_return' && <ReportChip>Return</ReportChip>}
                  </div>
                ),
                date: String(row.date).slice(0, 10),
                party: row.partyName || '—',
                taxable: money(row.taxable),
                cgst: row.cgst ? money(row.cgst) : '',
                sgst: row.sgst ? money(row.sgst) : '',
                igst: row.igst ? money(row.igst) : '',
                amount: money(row.amount),
                narration: row.narration || '',
              },
            }))}
            footer={{
              voucher: 'Total',
              taxable: money(data.totals.taxable),
              cgst: money(data.totals.cgst),
              sgst: money(data.totals.sgst),
              igst: money(data.totals.igst),
              amount: money(data.totals.amount),
            }}
          />
        )
      )}
    </BooksReportSurface>
  );
}
