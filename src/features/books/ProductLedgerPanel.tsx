import { ReportLedger } from '../../../packages/design/reports';
import React, { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { fetchApi } from '../../api';
import { LoadingSpinner } from '../../components/ui';
import { defaultDateRangeFromReportingPeriod } from '../../lib/reportingPeriod';

function qtyFmt(n: number) {
  return n.toLocaleString('en-IN', { maximumFractionDigits: 4 });
}

function money(n: number) {
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
}

function fyDefaults() {
  return defaultDateRangeFromReportingPeriod();
}

interface ProductLedgerResponse {
  product: { id: string; name: string; code?: string | null; unit?: string | null; hsnCode?: string | null };
  from: string | null;
  to: string | null;
  openingQty: number;
  lines: Array<{
    voucherId: string;
    date: string;
    voucherNumber?: string | null;
    voucherType: string;
    partyName?: string | null;
    narration?: string | null;
    qtyIn: number;
    qtyOut: number;
    rate: number;
    amount: number;
    balanceQty: number;
  }>;
  totals: { qtyIn: number; qtyOut: number; amount: number };
  closingQty: number;
  count: number;
}

export function ProductLedgerPanel({
  productId,
  productName,
  onBack,
  onOpenVoucher,
}: {
  productId: string;
  productName?: string;
  onBack: () => void;
  onOpenVoucher: (voucherId: string) => void;
}) {
  const defaults = fyDefaults();
  const [from, setFrom] = useState(defaults.from);
  const [to, setTo] = useState(defaults.to);
  const [data, setData] = useState<ProductLedgerResponse | null>(null);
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
        const row = await fetchApi<ProductLedgerResponse>(`/books/products/${productId}/ledger?${qs}`);
        if (!cancelled) setData(row);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load product ledger');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [productId, from, to, retry]);

  return (
    <div className="report-body">
      <header className="business-sheet accounts-register-controls">
        <div className="business-actions">
          <button type="button" onClick={onBack}>
            <ArrowLeft size={16} aria-hidden="true" />
            Back to products
          </button>
        </div>
        <h3>{data?.product.name || productName || 'Product ledger'}</h3>
        <p className="record-field-hint">
          Item-wise stock ledger from Books voucher lines{data?.product.unit ? ` · ${data.product.unit}` : ''}
          {data?.product.hsnCode ? ` · HSN ${data.product.hsnCode}` : ''}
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
          title="Stock movements"
          summary={`${data.count} lines${data.lines.length ? '' : ' — no stock movements in this period'}`}
          columns={[
            { key: 'voucher', label: 'Voucher' },
            { key: 'date', label: 'Date' },
            { key: 'type', label: 'Type' },
            { key: 'party', label: 'Party' },
            { key: 'in', label: 'In', numeric: true },
            { key: 'out', label: 'Out', numeric: true },
            { key: 'rate', label: 'Rate', numeric: true },
            { key: 'amount', label: 'Amount', numeric: true },
            { key: 'balance', label: 'Balance quantity', numeric: true },
          ]}
          rows={[
            { id: 'opening', cells: { voucher: 'Opening quantity', balance: qtyFmt(data.openingQty) } },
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
                      {line.voucherNumber || 'View voucher'}
                    </button>
                  </div>
                ),
                date: line.date,
                type: line.voucherType.toUpperCase(),
                party: line.partyName || '—',
                in: line.qtyIn ? qtyFmt(line.qtyIn) : '—',
                out: line.qtyOut ? qtyFmt(line.qtyOut) : '—',
                rate: money(line.rate),
                amount: money(line.amount),
                balance: qtyFmt(line.balanceQty),
              },
            })),
          ]}
          footer={{
            voucher: 'Period totals / Closing',
            in: qtyFmt(data.totals.qtyIn),
            out: qtyFmt(data.totals.qtyOut),
            amount: money(data.totals.amount),
            balance: qtyFmt(data.closingQty),
          }}
        />
      ) : null}
    </div>
  );
}
