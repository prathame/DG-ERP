import { BooksReportSurface } from './BooksReportSurface';
import { ReportLedger } from '../../../packages/design/reports';
import React, { useEffect, useState } from 'react';
import { fetchApi } from '../../api';
import { LoadingSpinner } from '../../components/ui';
import { QuickFundEntryModal } from './QuickFundEntryModal';
import { defaultDateRangeFromReportingPeriod } from '../../lib/reportingPeriod';

function money(n: number) {
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

type FundKind = 'cash' | 'bank';

interface FundAccount {
  id: string;
  name: string;
  externalRef?: string | null;
}

interface FundLine {
  voucherId: string;
  date: string;
  voucherNumber?: string | null;
  voucherType: string;
  particulars: string;
  narration?: string | null;
  debit: number;
  credit: number;
  balance: number;
  balanceLabel: string;
}

interface FundBookResponse {
  kind: FundKind;
  accounts: FundAccount[];
  ledger: { id: string; name: string; ledgerType?: string; externalRef?: string | null } | null;
  from: string | null;
  to: string | null;
  opening: { balance: number; balanceLabel: string };
  lines: FundLine[];
  totals: { debit: number; credit: number };
  closing: { balance: number; balanceLabel: string };
}

export function FundBookPanel(props: { kind: FundKind; onOpenVoucher: (voucherId: string) => void }) {
  return <FundBookContent key={props.kind} {...props} />;
}

function FundBookContent({
  kind,
  onOpenVoucher,
}: {
  key?: FundKind;
  kind: FundKind;
  onOpenVoucher: (voucherId: string) => void;
}) {
  const seeded = defaultDateRangeFromReportingPeriod();
  const [from, setFrom] = useState(seeded.from);
  const [to, setTo] = useState(seeded.to);
  const [ledgerId, setLedgerId] = useState('');
  const [data, setData] = useState<FundBookResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [quickTarget, setQuickTarget] = useState<{ id: string; name?: string } | null>(null);

  const title = kind === 'cash' ? 'Cash book' : 'Bank book';
  const endpoint = kind === 'cash' ? '/books/cash-book' : '/books/bank-book';

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams();
        if (from) qs.set('from', from);
        if (to) qs.set('to', to);
        if (ledgerId) qs.set('ledgerId', ledgerId);
        const res = await fetchApi<FundBookResponse>(`${endpoint}?${qs}`);
        if (!cancelled) {
          setData(res);
          if (!ledgerId && res.ledger?.id) setLedgerId(res.ledger.id);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : `Failed to load ${title.toLowerCase()}`);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [endpoint, from, to, ledgerId, title, reloadTick]);

  const activeLedgerId = ledgerId || data?.ledger?.id || '';
  const activeLedgerName = data?.ledger?.name;

  return (
    <BooksReportSurface>
      <header className="business-sheet accounts-register-controls">
        <h3>{title}</h3>
        <p className="record-field-hint">
          {kind === 'cash'
            ? 'Receipts (Dr) and payments (Cr) on the cash ledger, with running balance.'
            : 'Deposits (Dr) and withdrawals (Cr) on the bank ledger, with running balance.'}
        </p>
        <div className="catalog-toolbar">
          {(data?.accounts?.length || 0) > 1 && (
            <label className="business-field">
              <span>Account</span>
              <select value={activeLedgerId} onChange={event => setLedgerId(event.target.value)}>
                {data?.accounts.map(account => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="business-field">
            <span>From date</span>
            <input type="date" value={from} onChange={event => setFrom(event.target.value)} />
          </label>
          <label className="business-field">
            <span>To date</span>
            <input type="date" value={to} onChange={event => setTo(event.target.value)} />
          </label>
          {activeLedgerId && (
            <div className="business-actions">
              <button
                type="button"
                disabled={loading || !!error || data?.ledger?.id !== activeLedgerId}
                onClick={() => setQuickTarget({ id: activeLedgerId, name: activeLedgerName })}
              >
                Quick entry
              </button>
            </div>
          )}
        </div>
      </header>
      {error && (
        <div className="business-sheet accounts-register-controls" role="alert">
          <p className="record-field-error">{error}</p>
          <div className="business-actions">
            <button type="button" onClick={() => setReloadTick(value => value + 1)}>
              Retry loading
            </button>
          </div>
        </div>
      )}
      {loading ? (
        <div className="business-empty" role="status">
          <LoadingSpinner />
          <span>Loading {title.toLowerCase()}…</span>
        </div>
      ) : error ? null : !data?.ledger ? (
        <p className="business-empty">No {kind} ledger yet. Create a voucher or open Ledgers after Books COA seeds.</p>
      ) : (
        <ReportLedger
          title={data.ledger.name}
          summary={`Opening ${data.opening.balanceLabel} → Closing ${data.closing.balanceLabel}${data.lines.length ? '' : ' · No movements in this period'}`}
          columns={[
            { key: 'voucher', label: 'Voucher' },
            { key: 'date', label: 'Date' },
            { key: 'type', label: 'Type' },
            { key: 'particulars', label: 'Particulars' },
            { key: 'debit', label: 'Debit', numeric: true },
            { key: 'credit', label: 'Credit', numeric: true },
            { key: 'balance', label: 'Balance', numeric: true },
          ]}
          rows={[
            {
              id: 'opening',
              cells: { voucher: 'Opening balance', debit: '—', credit: '—', balance: data.opening.balanceLabel },
            },
            ...data.lines.map((row, index) => ({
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
                date: typeof row.date === 'string' ? row.date.slice(0, 10) : row.date,
                type: row.voucherType,
                particulars: row.particulars || '—',
                debit: row.debit ? money(row.debit) : '—',
                credit: row.credit ? money(row.credit) : '—',
                balance: row.balanceLabel,
              },
            })),
          ]}
          footer={{
            voucher: 'Period total',
            debit: money(data.totals.debit),
            credit: money(data.totals.credit),
            balance: data.closing.balanceLabel,
          }}
        />
      )}
      {quickTarget && (
        <QuickFundEntryModal
          kind={kind}
          fundLedgerId={quickTarget.id}
          fundLedgerName={quickTarget.name}
          onClose={() => setQuickTarget(null)}
          onSaved={() => setReloadTick(value => value + 1)}
        />
      )}
    </BooksReportSurface>
  );
}
