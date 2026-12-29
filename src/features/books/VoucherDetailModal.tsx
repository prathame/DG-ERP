import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchApi } from '../../api';
import { AppModal, LoadingSpinner } from '../../components/ui';
import { BooksVoucherEditor, VoucherSelect } from './BooksVoucherEditor';
import { ReportLedger, ReportMetrics } from '../../../packages/design/reports';

function money(n: number) {
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

interface LedgerOption {
  id: string;
  name: string;
  ledgerType?: string;
  groupName?: string;
}

interface VoucherDetail {
  id: string;
  voucherType: string;
  voucherDate: string;
  voucherNumber?: string;
  partyLedgerId?: string | null;
  contraLedgerId?: string | null;
  partyName?: string;
  contraName?: string;
  amount: number;
  narration?: string;
  miracleType?: string;
  externalRef?: string | null;
  editableBody?: boolean;
  entries: Array<{
    id: string;
    lineNo: number;
    ledgerId?: string;
    ledgerName: string;
    debit: number;
    credit: number;
  }>;
  items: Array<{
    id: string;
    lineNo: number;
    productName?: string;
    qty: number;
    rate: number;
    amount: number;
  }>;
}

export function VoucherDetailModal({
  voucherId,
  onClose,
  onChanged,
}: {
  voucherId: string;
  onClose: () => void;
  onChanged?: () => void | Promise<void>;
}) {
  const [data, setData] = useState<VoucherDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [ledgerError, setLedgerError] = useState<string | null>(null);
  const [ledgerRetry, setLedgerRetry] = useState(0);
  const [loadingLedgers, setLoadingLedgers] = useState(false);
  const requestVersion = React.useRef(0);
  const mutationPending = React.useRef(false);
  const deleted = React.useRef(false);
  const [ledgers, setLedgers] = useState<LedgerOption[]>([]);

  const [voucherDate, setVoucherDate] = useState('');
  const [voucherNumber, setVoucherNumber] = useState('');
  const [narration, setNarration] = useState('');
  const [partyLedgerId, setPartyLedgerId] = useState('');
  const [contraLedgerId, setContraLedgerId] = useState('');
  const [amount, setAmount] = useState('');
  const [journalLines, setJournalLines] = useState<
    Array<{ key: string; ledgerId: string; debit: string; credit: string }>
  >([]);

  const load = useCallback(async () => {
    const version = ++requestVersion.current;
    setLoading(true);
    setError(null);
    setData(null);
    try {
      const row = await fetchApi<VoucherDetail>(`/books/vouchers/${voucherId}`);
      if (version !== requestVersion.current) return;
      setData(row);
      setVoucherDate(
        typeof row.voucherDate === 'string' ? row.voucherDate.slice(0, 10) : String(row.voucherDate).slice(0, 10),
      );
      setVoucherNumber(row.voucherNumber || '');
      setNarration(row.narration || '');
      setPartyLedgerId(row.partyLedgerId || '');
      setContraLedgerId(row.contraLedgerId || '');
      setAmount(String(row.amount || ''));
      if (row.voucherType === 'journal' || row.voucherType === 'memorandum') {
        setJournalLines(
          row.entries.map(e => ({
            key: e.id,
            ledgerId: e.ledgerId || '',
            debit: e.debit ? String(e.debit) : '',
            credit: e.credit ? String(e.credit) : '',
          })),
        );
      }
    } catch (error) {
      if (version === requestVersion.current)
        setError(error instanceof Error ? error.message : 'Failed to load voucher');
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [voucherId]);

  useEffect(() => {
    setEditing(false);
    deleted.current = false;
    setConfirmingDelete(false);
    void load();
    return () => {
      requestVersion.current += 1;
    };
  }, [load]);

  useEffect(() => {
    if (!editing) return;
    setLoadingLedgers(true);
    setLedgerError(null);
    let cancelled = false;
    (async () => {
      try {
        const rows = await fetchApi<LedgerOption[]>('/books/ledgers');
        if (!cancelled) setLedgers(rows);
      } catch {
        if (!cancelled) setLedgerError('Unable to load ledgers. Retry before changing account entries.');
      } finally {
        if (!cancelled) setLoadingLedgers(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [editing, ledgerRetry]);

  const ledgerOptions = useMemo(
    () =>
      ledgers.map(l => ({
        value: l.id,
        label: l.name,
        sublabel: [l.ledgerType, l.groupName].filter(Boolean).join(' · ') || undefined,
      })),
    [ledgers],
  );

  const save = async () => {
    if (!data || data.id !== voucherId || mutationPending.current) return;
    mutationPending.current = true;
    setSaving(true);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        voucherDate,
        voucherNumber: voucherNumber || null,
        narration: narration || null,
      };
      if (data.editableBody) {
        if (data.voucherType === 'journal' || data.voucherType === 'memorandum') {
          body.entries = journalLines.map(l => ({
            ledgerId: l.ledgerId,
            debit: Number(l.debit) || 0,
            credit: Number(l.credit) || 0,
          }));
        } else {
          body.partyLedgerId = partyLedgerId || null;
          body.contraLedgerId = contraLedgerId || null;
          body.amount = Number(amount) || 0;
        }
      }
      await fetchApi(`/books/vouchers/${voucherId}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      });
      setEditing(false);
      await load();
      try {
        await onChanged?.();
      } catch {
        setError('Voucher saved, but the workspace could not refresh. Close and reload the list.');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save voucher');
    } finally {
      mutationPending.current = false;
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!data || data.id !== voucherId || mutationPending.current) return;

    mutationPending.current = true;
    setSaving(true);
    setError(null);
    try {
      if (!deleted.current) {
        await fetchApi(`/books/vouchers/${voucherId}`, { method: 'DELETE' });
        deleted.current = true;
      }
      await onChanged?.();
      onClose();
    } catch (e) {
      setError(
        deleted.current
          ? 'Voucher deleted, but the workspace could not refresh. Retry refresh or close.'
          : e instanceof Error
            ? e.message
            : 'Failed to delete voucher',
      );
      mutationPending.current = false;
      setSaving(false);
    }
  };

  const close = () => {
    if (!mutationPending.current) onClose();
  };
  const canSave = !saving && !(data?.editableBody && (loadingLedgers || ledgerError));
  return (
    <>
      <AppModal
        title={editing ? 'Edit voucher' : 'Voucher detail'}
        onClose={close}
        closeDisabled={saving}
        size="xl"
        className="voucher-editor"
        footer={
          <div className="business-actions">
            {data &&
              !loading &&
              (editing ? (
                <>
                  <button type="button" disabled={saving} onClick={() => setEditing(false)}>
                    Cancel edit
                  </button>
                  <button type="button" disabled={!canSave} onClick={() => void save()}>
                    {saving ? 'Saving…' : 'Save changes'}
                  </button>
                </>
              ) : (
                <>
                  <button type="button" disabled={saving} onClick={() => setConfirmingDelete(true)}>
                    Delete
                  </button>
                  <button type="button" disabled={saving || deleted.current} onClick={() => setEditing(true)}>
                    Edit
                  </button>
                </>
              ))}
            <button type="button" disabled={saving} onClick={close}>
              Close
            </button>
          </div>
        }
      >
        {error && (
          <div className="record-field-error" role="alert">
            {error}
            {!data && !loading && (
              <div className="business-actions">
                <button type="button" onClick={() => void load()}>
                  Retry loading
                </button>
              </div>
            )}
          </div>
        )}
        {loading && (
          <div className="business-empty" role="status">
            <LoadingSpinner />
            <span>Loading voucher…</span>
          </div>
        )}
        {data && !loading && !editing && (
          <div className="report-body">
            <ReportMetrics
              items={[
                { label: 'Number', value: data.voucherNumber || '—' },
                {
                  label: 'Date',
                  value:
                    typeof data.voucherDate === 'string' ? data.voucherDate.slice(0, 10) : String(data.voucherDate),
                },
                { label: 'Type', value: data.voucherType },
                { label: 'Amount', value: `₹${money(data.amount)}` },
              ]}
            />
            <section className="business-sheet accounts-register-controls">
              <h3>Party / contra</h3>
              <p>{[data.partyName, data.contraName].filter(Boolean).join(' · ') || '—'}</p>
              {data.narration && (
                <>
                  <h3>Narration</h3>
                  <p>{data.narration}</p>
                </>
              )}
            </section>
            <ReportLedger
              title="Entries (Debit / Credit)"
              columns={[
                { key: 'ledger', label: 'Ledger' },
                { key: 'debit', label: 'Debit', numeric: true },
                { key: 'credit', label: 'Credit', numeric: true },
              ]}
              rows={data.entries.map(entry => ({
                id: entry.id,
                cells: {
                  ledger: entry.ledgerName,
                  debit: entry.debit ? money(entry.debit) : '—',
                  credit: entry.credit ? money(entry.credit) : '—',
                },
              }))}
            />
            {!!data.items?.length && (
              <ReportLedger
                title="Items"
                columns={[
                  { key: 'product', label: 'Product' },
                  { key: 'qty', label: 'Quantity', numeric: true },
                  { key: 'rate', label: 'Rate', numeric: true },
                  { key: 'amount', label: 'Amount', numeric: true },
                ]}
                rows={data.items.map(item => ({
                  id: item.id,
                  cells: {
                    product: item.productName || '—',
                    qty: money(item.qty),
                    rate: money(item.rate),
                    amount: money(item.amount),
                  },
                }))}
              />
            )}
          </div>
        )}
        {data && !loading && editing && (
          <fieldset disabled={saving} className="voucher-editor-fields">
            <BooksVoucherEditor
              details={
                <div className="record-editor-grid">
                  <label className="business-field">
                    <span>Date</span>
                    <input type="date" value={voucherDate} onChange={event => setVoucherDate(event.target.value)} />
                  </label>
                  <label className="business-field">
                    <span>Voucher no. (renumber)</span>
                    <input value={voucherNumber} onChange={event => setVoucherNumber(event.target.value)} />
                  </label>
                </div>
              }
              review={
                <label className="business-field">
                  <span>Narration</span>
                  <input value={narration} onChange={event => setNarration(event.target.value)} />
                </label>
              }
              items={
                <>
                  {!data.editableBody ? (
                    <p className="record-field-hint">
                      Ops dual-write voucher — date, number and narration only. Amount and ledgers stay locked.
                    </p>
                  ) : (
                    <>
                      {loadingLedgers && <p role="status">Loading ledgers…</p>}
                      {ledgerError && (
                        <div role="alert" className="record-field-error">
                          {ledgerError}
                          <div className="business-actions">
                            <button type="button" onClick={() => setLedgerRetry(value => value + 1)}>
                              Retry ledgers
                            </button>
                          </div>
                        </div>
                      )}
                      {data.voucherType === 'journal' || data.voucherType === 'memorandum' ? (
                        <div className="report-body">
                          <h3>Journal lines</h3>
                          {journalLines.map((line, index) => (
                            <div key={line.key} className="voucher-line">
                              <VoucherSelect
                                label={`Ledger for line ${index + 1}`}
                                options={ledgerOptions}
                                value={line.ledgerId}
                                disabled={saving || loadingLedgers || !!ledgerError}
                                onChange={value =>
                                  setJournalLines(prev =>
                                    prev.map((entry, i) => (i === index ? { ...entry, ledgerId: value } : entry)),
                                  )
                                }
                                placeholder="Ledger"
                              />
                              <label className="business-field">
                                <span>Debit</span>
                                <input
                                  type="number"
                                  step="0.01"
                                  value={line.debit}
                                  aria-label={`Debit for line ${index + 1}`}
                                  onChange={event =>
                                    setJournalLines(prev =>
                                      prev.map((entry, i) =>
                                        i === index ? { ...entry, debit: event.target.value } : entry,
                                      ),
                                    )
                                  }
                                />
                              </label>
                              <label className="business-field">
                                <span>Credit</span>
                                <input
                                  type="number"
                                  step="0.01"
                                  value={line.credit}
                                  aria-label={`Credit for line ${index + 1}`}
                                  onChange={event =>
                                    setJournalLines(prev =>
                                      prev.map((entry, i) =>
                                        i === index ? { ...entry, credit: event.target.value } : entry,
                                      ),
                                    )
                                  }
                                />
                              </label>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="record-editor-grid">
                          <div className="business-field">
                            <span>Party / To</span>
                            <VoucherSelect
                              label="Party / To"
                              options={ledgerOptions}
                              value={partyLedgerId}
                              onChange={setPartyLedgerId}
                              disabled={saving || loadingLedgers || !!ledgerError}
                              placeholder="Select ledger"
                            />
                          </div>
                          <div className="business-field">
                            <span>Contra / From</span>
                            <VoucherSelect
                              label="Contra / From"
                              options={ledgerOptions}
                              value={contraLedgerId}
                              onChange={setContraLedgerId}
                              disabled={saving || loadingLedgers || !!ledgerError}
                              placeholder="Select ledger"
                            />
                          </div>
                          <label className="business-field">
                            <span>Amount</span>
                            <input
                              type="number"
                              step="0.01"
                              value={amount}
                              onChange={event => setAmount(event.target.value)}
                            />
                          </label>
                        </div>
                      )}
                    </>
                  )}
                </>
              }
            />
          </fieldset>
        )}
      </AppModal>
      {confirmingDelete && (
        <AppModal
          title="Delete voucher"
          size="sm"
          zIndex={110}
          closeDisabled={saving}
          onClose={() => {
            if (!mutationPending.current) setConfirmingDelete(false);
          }}
          footer={
            <div className="business-actions">
              <button type="button" disabled={saving} onClick={() => setConfirmingDelete(false)}>
                Cancel
              </button>
              <button type="button" disabled={saving} onClick={() => void remove()}>
                {saving ? 'Please wait…' : deleted.current ? 'Retry refresh' : 'Delete voucher'}
              </button>
            </div>
          }
        >
          <p>Delete voucher {data?.voucherNumber || voucherId}? This cannot be undone.</p>
          {error && (
            <p role="alert" className="record-field-error">
              {error}
            </p>
          )}
        </AppModal>
      )}
    </>
  );
}
