import { BooksReportSurface } from './BooksReportSurface';
import { ReportLedger, ReportMetrics, ReportOutcome } from '../../../packages/design/reports';
import React, { useCallback, useEffect, useState } from 'react';
import { fetchApi } from '../../api';
import { LoadingSpinner } from '../../components/ui';

function money(n: number) {
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
}

interface BankAccount {
  id: string;
  name: string;
  externalRef?: string | null;
}

interface ReconLine {
  entryId: string;
  voucherId: string;
  date: string;
  voucherNumber?: string | null;
  voucherType: string;
  particulars: string;
  debit: number;
  credit: number;
  balance: number;
  balanceLabel: string;
  cleared: boolean;
  reconciledOn?: string | null;
}

interface ReconResponse {
  accounts: BankAccount[];
  ledger: { id: string; name: string; ledgerType?: string; externalRef?: string | null } | null;
  asOf: string;
  statementBalance: number;
  booksBalance: number;
  booksBalanceLabel: string;
  unclearedDeposits: number;
  unclearedCheques: number;
  adjustedBalance: number;
  difference: number;
  balanced: boolean;
  lines: ReconLine[];
}

export function BankReconPanel({ onOpenVoucher }: { onOpenVoucher: (voucherId: string) => void }) {
  const today = new Date().toISOString().slice(0, 10);
  const [asOf, setAsOf] = useState(today);
  const [ledgerId, setLedgerId] = useState('');
  const [statementInput, setStatementInput] = useState('');
  const [data, setData] = useState<ReconResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const requestVersion = React.useRef(0);
  const pending = React.useRef(false);
  const [filter, setFilter] = useState<'all' | 'uncleared' | 'cleared'>('all');

  const load = useCallback(
    async (updateStatement = true) => {
      const version = ++requestVersion.current;
      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams({ asOf });
        if (ledgerId) qs.set('ledgerId', ledgerId);
        const res = await fetchApi<ReconResponse>(`/books/bank-reconciliation?${qs}`);
        if (version !== requestVersion.current) return;
        setData(res);
        if (!ledgerId && res.ledger?.id) setLedgerId(res.ledger.id);
        if (updateStatement) setStatementInput(String(res.statementBalance ?? 0));
      } catch (error) {
        if (version === requestVersion.current)
          setError(error instanceof Error ? error.message : 'Failed to load bank reconciliation');
      } finally {
        if (version === requestVersion.current) setLoading(false);
      }
    },
    [asOf, ledgerId],
  );

  useEffect(() => {
    void load();
    return () => {
      requestVersion.current += 1;
    };
  }, [load]);

  const toggleCleared = async (line: ReconLine) => {
    if (!data?.ledger?.id || pending.current || loading || error) return;
    pending.current = true;
    setSaving(true);
    setMutationError(null);
    try {
      await fetchApi('/books/bank-reconciliation/mark', {
        method: 'POST',
        body: JSON.stringify({
          ledgerId: data.ledger.id,
          asOf,
          entryIds: [line.entryId],
          reconciled: !line.cleared,
        }),
      });
      await load(false);
    } catch (e) {
      setMutationError(e instanceof Error ? e.message : 'Failed to update mark');
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  const saveStatement = async () => {
    if (!data?.ledger?.id || pending.current || loading || error) return;
    const bal = Number(statementInput);
    if (!Number.isFinite(bal)) {
      setMutationError('Enter a valid statement balance');
      return;
    }
    pending.current = true;
    setSaving(true);
    setMutationError(null);
    try {
      const res = await fetchApi<ReconResponse>('/books/bank-reconciliation/statement', {
        method: 'PUT',
        body: JSON.stringify({
          ledgerId: data.ledger.id,
          asOf,
          statementBalance: bal,
        }),
      });
      setData(res);
      setStatementInput(String(res.statementBalance ?? 0));
    } catch (e) {
      setMutationError(e instanceof Error ? e.message : 'Failed to save statement balance');
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  const lines = (data?.lines || []).filter(l => {
    if (filter === 'uncleared') return !l.cleared;
    if (filter === 'cleared') return l.cleared;
    return true;
  });

  const busy = saving || loading || !!error;
  return (
    <BooksReportSurface>
      <header className="business-sheet accounts-register-controls">
        <h3>Bank reconciliation</h3>
        <p className="record-field-hint">
          Mark cleared bank-book lines and enter the bank statement balance to compare the difference.
        </p>
        <div className="catalog-toolbar">
          {(data?.accounts?.length || 0) > 1 && (
            <label className="business-field">
              <span>Bank</span>
              <select
                value={ledgerId || data?.ledger?.id || ''}
                disabled={saving}
                onChange={event => setLedgerId(event.target.value)}
              >
                {data?.accounts.map(account => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="business-field">
            <span>As of</span>
            <input type="date" value={asOf} disabled={saving} onChange={event => setAsOf(event.target.value)} />
          </label>
          <label className="business-field">
            <span>Show</span>
            <select value={filter} onChange={event => setFilter(event.target.value as typeof filter)}>
              <option value="all">All</option>
              <option value="uncleared">Uncleared</option>
              <option value="cleared">Cleared</option>
            </select>
          </label>
        </div>
      </header>
      {error && (
        <div className="business-sheet accounts-register-controls" role="alert">
          <p className="record-field-error">{error}</p>
          <div className="business-actions">
            <button type="button" disabled={saving || loading} onClick={() => void load()}>
              Retry loading
            </button>
          </div>
        </div>
      )}
      {mutationError && (
        <p className="record-field-error" role="alert">
          {mutationError}
        </p>
      )}
      {loading ? (
        <div className="business-empty" role="status">
          <LoadingSpinner />
          <span>Loading bank reconciliation…</span>
        </div>
      ) : error ? null : !data?.ledger ? (
        <p className="business-empty">
          No bank ledger yet. Post a bank receipt/payment or open Ledgers after Books COA seeds.
        </p>
      ) : (
        <>
          <ReportMetrics
            items={[
              { label: 'Books balance', value: data.booksBalanceLabel },
              { label: 'Uncleared deposits (Dr)', value: money(data.unclearedDeposits) },
              { label: 'Uncleared cheques (Cr)', value: money(data.unclearedCheques) },
              { label: 'Adjusted (books − Dr + Cr)', value: money(data.adjustedBalance) },
            ]}
          />
          <section className="business-sheet accounts-register-controls" aria-label="Statement balance">
            <div className="catalog-toolbar">
              <label className="business-field">
                <span>Statement balance</span>
                <input
                  type="number"
                  step="0.01"
                  value={statementInput}
                  disabled={busy}
                  onChange={event => setStatementInput(event.target.value)}
                />
              </label>
              <div className="business-actions">
                <button type="button" disabled={busy} onClick={() => void saveStatement()}>
                  {saving ? 'Saving…' : 'Save statement balance'}
                </button>
              </div>
            </div>
          </section>
          <ReportOutcome
            label="Difference (statement − adjusted)"
            value={`${money(data.difference)} · ${data.balanced ? 'balanced' : 'not balanced'}`}
            tone={data.balanced ? 'positive' : 'negative'}
          />
          <ReportLedger
            title={data.ledger.name}
            summary={`${lines.length} line(s)`}
            empty={filter === 'all' ? `No bank entries up to ${asOf}.` : `No ${filter} entries up to ${asOf}.`}
            columns={[
              { key: 'voucher', label: 'Voucher' },
              { key: 'cleared', label: 'Cleared' },
              { key: 'date', label: 'Date' },
              { key: 'type', label: 'Type' },
              { key: 'particulars', label: 'Particulars' },
              { key: 'debit', label: 'Debit', numeric: true },
              { key: 'credit', label: 'Credit', numeric: true },
              { key: 'balance', label: 'Balance', numeric: true },
            ]}
            rows={lines.map(line => ({
              id: line.entryId,
              cells: {
                voucher: (
                  <div className="business-actions">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => onOpenVoucher(line.voucherId)}
                      aria-label={`Open voucher ${line.voucherNumber || line.voucherType}`}
                    >
                      {line.voucherNumber || 'View voucher'}
                    </button>
                  </div>
                ),
                cleared: (
                  <label className="business-filter">
                    <input
                      type="checkbox"
                      checked={line.cleared}
                      disabled={busy}
                      onChange={() => void toggleCleared(line)}
                      aria-label={`${line.cleared ? 'Mark uncleared' : 'Mark cleared'} ${line.voucherNumber || line.voucherType}, ${line.particulars}`}
                    />
                    <span>{line.cleared ? 'Cleared' : 'Uncleared'}</span>
                  </label>
                ),
                date: String(line.date).slice(0, 10),
                type: line.voucherType.toUpperCase(),
                particulars: line.particulars,
                debit: line.debit ? money(line.debit) : '',
                credit: line.credit ? money(line.credit) : '',
                balance: line.balanceLabel,
              },
            }))}
          />
        </>
      )}
    </BooksReportSurface>
  );
}
