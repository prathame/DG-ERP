import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { fetchApi } from '../../api';
import { AppModal, LoadingSpinner } from '../../components/ui';
import { BooksVoucherEditor, VoucherSelect } from './BooksVoucherEditor';
import { BooksReportSurface } from './BooksReportSurface';
import { ReportLedger, ReportMetrics } from '../../../packages/design/reports';

function money(n: number) {
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

type PdcKind = 'pdc_receipt' | 'pdc_payment';
type MemoFilter = 'open' | 'realised' | 'cancelled' | 'all';

interface LedgerOption {
  id: string;
  name: string;
  ledgerType?: string;
  groupName?: string;
}

interface PdcRow {
  id: string;
  voucherType: string;
  voucherDate: string;
  voucherNumber?: string | null;
  partyName?: string | null;
  contraName?: string | null;
  amount: number;
  narration?: string | null;
  instrumentRef?: string | null;
  maturityDate?: string | null;
  memoStatus?: string | null;
  realisedVoucherId?: string | null;
}

function typeLabel(t: string) {
  if (t === 'pdc_receipt') return 'PDC receipt';
  if (t === 'pdc_payment') return 'PDC payment';
  return t;
}

function isBankish(l: LedgerOption) {
  const t = (l.ledgerType || '').toUpperCase();
  const g = `${l.groupName || ''} ${l.name}`.toLowerCase();
  return t === 'BK' || t === 'BN' || t === 'CS' || /bank|cash/.test(g);
}

export function BooksPdcPanel({ onOpenVoucher }: { onOpenVoucher: (voucherId: string) => void }) {
  const [rows, setRows] = useState<PdcRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<MemoFilter>('open');
  const [createKind, setCreateKind] = useState<PdcKind | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<PdcRow | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const pending = useRef(false);
  const version = useRef(0);

  const load = useCallback(async () => {
    const request = ++version.current;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ types: 'pdc_receipt,pdc_payment' });
      if (filter !== 'all') qs.set('memoStatus', filter);
      const data = await fetchApi<PdcRow[]>(`/books/vouchers?${qs}`);
      if (request === version.current) setRows(Array.isArray(data) ? data : []);
    } catch (e) {
      if (request === version.current) setError(e instanceof Error ? e.message : 'Failed to load PDC register');
    } finally {
      if (request === version.current) setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void load();
    return () => {
      version.current += 1;
    };
  }, [load]);

  async function realise(id: string) {
    if (pending.current || loading || error) return;
    pending.current = true;
    setBusyId(id);
    setMutationError(null);
    try {
      const result = await fetchApi<{ realisedId: string }>(`/books/vouchers/${id}/realise`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await load();
      if (result?.realisedId) onOpenVoucher(result.realisedId);
    } catch (e) {
      setMutationError(e instanceof Error ? e.message : 'Failed to realise PDC');
    } finally {
      pending.current = false;
      setBusyId(null);
    }
  }

  async function cancel(id: string) {
    if (pending.current || loading || error) return;
    pending.current = true;
    setBusyId(id);
    setMutationError(null);
    try {
      await fetchApi(`/books/vouchers/${id}/cancel-memo`, { method: 'POST', body: '{}' });
      setCancelTarget(null);
      await load();
    } catch (e) {
      setMutationError(e instanceof Error ? e.message : 'Failed to cancel PDC');
    } finally {
      pending.current = false;
      setBusyId(null);
    }
  }

  const total = rows.reduce((s, r) => s + (r.amount || 0), 0);

  const busy = !!busyId || loading || !!error;
  return (
    <BooksReportSurface>
      <header className="business-sheet accounts-register-controls">
        <h3>Post-dated cheques</h3>
        <p className="record-field-hint">
          Memorandum until realised into a receipt or payment. Open cheques do not affect trial balance, day book or
          cash/bank books.
        </p>
        <div className="catalog-toolbar">
          <label className="business-field">
            <span>Status</span>
            <select value={filter} disabled={!!busyId} onChange={e => setFilter(e.target.value as MemoFilter)}>
              <option value="open">Open</option>
              <option value="realised">Realised</option>
              <option value="cancelled">Cancelled</option>
              <option value="all">All</option>
            </select>
          </label>
          <div className="business-actions">
            <button type="button" disabled={busy} onClick={() => setCreateKind('pdc_receipt')}>
              <Plus size={16} /> PDC receipt
            </button>
            <button type="button" disabled={busy} onClick={() => setCreateKind('pdc_payment')}>
              <Plus size={16} /> PDC payment
            </button>
          </div>
        </div>
      </header>
      {error && (
        <div className="business-sheet accounts-register-controls" role="alert">
          <p className="record-field-error">{error}</p>
          <div className="business-actions">
            <button type="button" disabled={loading || !!busyId} onClick={() => void load()}>
              Retry loading
            </button>
          </div>
        </div>
      )}
      {mutationError && !cancelTarget && (
        <p className="record-field-error" role="alert">
          {mutationError}
        </p>
      )}
      {loading ? (
        <div className="business-empty" role="status">
          <LoadingSpinner /> Loading cheques…
        </div>
      ) : (
        !error && (
          <>
            <ReportMetrics
              items={[
                { label: 'Cheques', value: rows.length },
                { label: 'Total amount', value: money(total) },
              ]}
            />
            <ReportLedger
              title="Cheque register"
              columns={[
                { key: 'party', label: 'Party' },
                { key: 'date', label: 'Date' },
                { key: 'maturity', label: 'Maturity' },
                { key: 'type', label: 'Type' },
                { key: 'cheque', label: 'Cheque' },
                { key: 'bank', label: 'Bank' },
                { key: 'amount', label: 'Amount', numeric: true },
                { key: 'status', label: 'Status' },
                { key: 'actions', label: 'Actions' },
              ]}
              rows={rows.map(row => ({
                id: row.id,
                cells: {
                  party: (
                    <div className="business-actions">
                      <button type="button" disabled={!!busyId} onClick={() => onOpenVoucher(row.id)}>
                        {row.partyName || 'View cheque'}
                      </button>
                    </div>
                  ),
                  date: String(row.voucherDate).slice(0, 10),
                  maturity: row.maturityDate ? String(row.maturityDate).slice(0, 10) : '—',
                  type: typeLabel(row.voucherType),
                  cheque: row.instrumentRef || '—',
                  bank: row.contraName || '—',
                  amount: money(row.amount),
                  status: row.memoStatus || '—',
                  actions: (
                    <div className="business-actions">
                      {row.memoStatus === 'open' && (
                        <>
                          <button type="button" disabled={busy} onClick={() => void realise(row.id)}>
                            {busyId === row.id ? 'Working…' : 'Realise'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setMutationError(null);
                              setCancelTarget(row);
                            }}
                          >
                            Cancel
                          </button>
                        </>
                      )}
                      {row.realisedVoucherId && (
                        <button type="button" disabled={!!busyId} onClick={() => onOpenVoucher(row.realisedVoucherId!)}>
                          Posted voucher
                        </button>
                      )}
                    </div>
                  ),
                },
              }))}
              empty="No PDC vouchers in this filter"
            />
          </>
        )
      )}
      {cancelTarget && (
        <AppModal
          title="Cancel post-dated cheque"
          subtitle="The cheque will stay off the books."
          onClose={() => {
            if (!pending.current) setCancelTarget(null);
          }}
          closeDisabled={!!busyId}
          footer={
            <div className="business-actions">
              <button type="button" disabled={!!busyId} onClick={() => setCancelTarget(null)}>
                Keep cheque
              </button>
              <button type="button" disabled={busy} onClick={() => void cancel(cancelTarget.id)}>
                {busyId ? 'Cancelling…' : 'Cancel cheque'}
              </button>
            </div>
          }
        >
          <p>
            {cancelTarget.instrumentRef || 'Cheque'} · {cancelTarget.partyName || 'Party'} ·{' '}
            {money(cancelTarget.amount)}
          </p>
          {mutationError && (
            <p className="record-field-error" role="alert">
              {mutationError}
            </p>
          )}
        </AppModal>
      )}
      {createKind && (
        <CreatePdcModal
          kind={createKind}
          onClose={() => setCreateKind(null)}
          onCreated={() => {
            setCreateKind(null);
            void load();
          }}
        />
      )}
    </BooksReportSurface>
  );
}

function CreatePdcModal({ kind, onClose, onCreated }: { kind: PdcKind; onClose: () => void; onCreated: () => void }) {
  const [ledgers, setLedgers] = useState<LedgerOption[]>([]);
  const [loadingLedgers, setLoadingLedgers] = useState(true);
  const [voucherDate, setVoucherDate] = useState(todayIso);
  const [maturityDate, setMaturityDate] = useState(todayIso);
  const [voucherNumber, setVoucherNumber] = useState('');
  const [instrumentRef, setInstrumentRef] = useState('');
  const [partyLedgerId, setPartyLedgerId] = useState('');
  const [contraLedgerId, setContraLedgerId] = useState('');
  const [amount, setAmount] = useState('');
  const [narration, setNarration] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ledgerError, setLedgerError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const pending = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingLedgers(true);
      setLedgerError(null);
      try {
        const rows = await fetchApi<LedgerOption[]>('/books/ledgers');
        if (!cancelled) setLedgers(rows);
      } catch (e) {
        if (!cancelled) setLedgerError(e instanceof Error ? e.message : 'Failed to load ledgers');
      } finally {
        if (!cancelled) setLoadingLedgers(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [retry]);

  const partyOptions = useMemo(
    () =>
      ledgers.map(l => ({
        value: l.id,
        label: l.name,
        sublabel: [l.ledgerType, l.groupName].filter(Boolean).join(' · ') || undefined,
      })),
    [ledgers],
  );

  const bankOptions = useMemo(() => {
    const banks = ledgers.filter(isBankish);
    const list = banks.length ? banks : ledgers;
    return list.map(l => ({
      value: l.id,
      label: l.name,
      sublabel: [l.ledgerType, l.groupName].filter(Boolean).join(' · ') || undefined,
    }));
  }, [ledgers]);

  async function handleSave() {
    if (pending.current || loadingLedgers || ledgerError) return;
    pending.current = true;
    setError(null);
    setSaving(true);
    try {
      await fetchApi('/books/vouchers', {
        method: 'POST',
        body: JSON.stringify({
          voucherType: kind,
          voucherDate,
          maturityDate: maturityDate || null,
          voucherNumber: voucherNumber.trim() || null,
          instrumentRef: instrumentRef.trim() || null,
          partyLedgerId,
          contraLedgerId,
          amount: Number(amount),
          narration: narration.trim() || null,
        }),
      });
      onCreated();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save PDC');
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  const title = kind === 'pdc_receipt' ? 'New PDC receipt' : 'New PDC payment';

  const close = () => {
    if (!pending.current) onClose();
  };
  const blocked = saving || loadingLedgers || !!ledgerError;
  return (
    <AppModal
      title={title}
      subtitle="Memorandum cheque — realise later to post to books"
      onClose={close}
      closeDisabled={saving}
      size="lg"
      className="voucher-editor"
      footer={
        <div className="business-actions">
          <button type="button" disabled={saving} onClick={close}>
            Cancel
          </button>
          <button type="button" disabled={blocked} onClick={() => void handleSave()}>
            {saving ? 'Saving…' : 'Save PDC'}
          </button>
        </div>
      }
    >
      <div className="report-body">
        {error && (
          <p className="record-field-error" role="alert">
            {error}
          </p>
        )}
        {ledgerError && (
          <div role="alert" className="record-field-error">
            {ledgerError}
            <div className="business-actions">
              <button type="button" onClick={() => setRetry(value => value + 1)}>
                Retry ledgers
              </button>
            </div>
          </div>
        )}
        {loadingLedgers && <p role="status">Loading ledgers…</p>}
        <fieldset disabled={blocked} className="voucher-editor-fields">
          <BooksVoucherEditor
            details={
              <div className="record-editor-grid">
                <label className="business-field">
                  <span>Entry date</span>
                  <input type="date" value={voucherDate} onChange={e => setVoucherDate(e.target.value)} />
                </label>
                <label className="business-field">
                  <span>Maturity date</span>
                  <input type="date" value={maturityDate} onChange={e => setMaturityDate(e.target.value)} />
                </label>
                <label className="business-field">
                  <span>Cheque / instrument no.</span>
                  <input
                    value={instrumentRef}
                    onChange={e => setInstrumentRef(e.target.value)}
                    placeholder="e.g. 123456"
                  />
                </label>
                <label className="business-field">
                  <span>Voucher no. (optional)</span>
                  <input value={voucherNumber} onChange={e => setVoucherNumber(e.target.value)} />
                </label>
              </div>
            }
            items={
              <div className="record-editor-grid">
                <div className="business-field">
                  <span>Party</span>
                  <VoucherSelect
                    label="Party"
                    disabled={blocked}
                    options={partyOptions}
                    value={partyLedgerId}
                    onChange={setPartyLedgerId}
                    placeholder="Select party"
                  />
                </div>
                <div className="business-field">
                  <span>Bank / cash</span>
                  <VoucherSelect
                    label="Bank / cash"
                    disabled={blocked}
                    options={bankOptions}
                    value={contraLedgerId}
                    onChange={setContraLedgerId}
                    placeholder="Select bank"
                  />
                </div>
                <label className="business-field">
                  <span>Amount</span>
                  <input type="number" min="0" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} />
                </label>
              </div>
            }
            review={
              <label className="business-field">
                <span>Narration</span>
                <input value={narration} onChange={e => setNarration(e.target.value)} />
              </label>
            }
          />
        </fieldset>
      </div>
    </AppModal>
  );
}
