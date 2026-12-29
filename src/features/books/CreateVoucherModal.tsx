import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { fetchApi } from '../../api';
import { AppModal } from '../../components/ui';
import { BooksVoucherEditor, VoucherSelect } from './BooksVoucherEditor';

type VoucherKind =
  | 'receipt'
  | 'payment'
  | 'journal'
  | 'contra'
  | 'sales'
  | 'purchase'
  | 'purchase_return'
  | 'credit_note'
  | 'debit_note'
  | 'memorandum';

interface LedgerOption {
  id: string;
  name: string;
  ledgerType?: string;
  groupName?: string;
}

interface JournalLine {
  key: string;
  ledgerId: string;
  debit: string;
  credit: string;
}

const TYPE_OPTIONS: { id: VoucherKind; label: string; hint: string }[] = [
  { id: 'receipt', label: 'Receipt', hint: 'Cash/Bank ← Party' },
  { id: 'payment', label: 'Payment', hint: 'Party ← Cash/Bank' },
  { id: 'sales', label: 'Sales', hint: 'Party ← Sales income' },
  { id: 'purchase', label: 'Purchase', hint: 'Purchase ← Supplier' },
  { id: 'purchase_return', label: 'Purchase return', hint: 'Supplier ← Purchase' },
  { id: 'credit_note', label: 'Credit note', hint: 'Sales/return ← Party' },
  { id: 'debit_note', label: 'Debit note', hint: 'Party ← Sales/income' },
  { id: 'contra', label: 'Contra', hint: 'Cash ↔ Bank transfer' },
  { id: 'journal', label: 'Journal', hint: 'Multi-ledger adjustment' },
  { id: 'memorandum', label: 'Memorandum', hint: 'Non-posting journal' },
];

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function newLine(): JournalLine {
  return { key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, ledgerId: '', debit: '', credit: '' };
}

export function CreateVoucherModal({
  onClose,
  onCreated,
  initialType = 'receipt',
}: {
  onClose: () => void;
  onCreated: () => void | Promise<void>;
  initialType?: VoucherKind;
}) {
  const [ledgers, setLedgers] = useState<LedgerOption[]>([]);
  const [loadingLedgers, setLoadingLedgers] = useState(true);
  const [voucherType, setVoucherType] = useState<VoucherKind>(initialType);
  const [voucherDate, setVoucherDate] = useState(todayIso);
  const [voucherNumber, setVoucherNumber] = useState('');
  const [narration, setNarration] = useState('');
  const [partyLedgerId, setPartyLedgerId] = useState('');
  const [contraLedgerId, setContraLedgerId] = useState('');
  const [amount, setAmount] = useState('');
  const [lines, setLines] = useState<JournalLine[]>([newLine(), newLine()]);
  const [saving, setSaving] = useState(false);
  const mutationPending = React.useRef(false);
  const posted = React.useRef(false);
  const [created, setCreated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingLedgers(true);
      try {
        const rows = await fetchApi<LedgerOption[]>('/books/ledgers');
        if (!cancelled) setLedgers(rows);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load ledgers');
      } finally {
        if (!cancelled) setLoadingLedgers(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const ledgerOptions = useMemo(
    () =>
      ledgers.map(l => ({
        value: l.id,
        label: l.name,
        sublabel: [l.ledgerType, l.groupName].filter(Boolean).join(' · ') || undefined,
      })),
    [ledgers],
  );

  const cashBankOptions = useMemo(() => {
    const cashish = ledgers.filter(l => {
      const t = (l.ledgerType || '').toUpperCase();
      const g = `${l.groupName || ''} ${l.name}`.toLowerCase();
      return t === 'CS' || t === 'BK' || t === 'BN' || /cash|bank/.test(g);
    });
    const list = cashish.length ? cashish : ledgers;
    return list.map(l => ({
      value: l.id,
      label: l.name,
      sublabel: [l.ledgerType, l.groupName].filter(Boolean).join(' · ') || undefined,
    }));
  }, [ledgers]);

  const salesIncomeOptions = useMemo(() => {
    const salesish = ledgers.filter(l => {
      const t = (l.ledgerType || '').toUpperCase();
      const g = `${l.groupName || ''} ${l.name}`.toLowerCase();
      return t === 'IN' || t === 'TS' || t === 'JP' || /sales|income|revenue|return/.test(g);
    });
    const list = salesish.length ? salesish : ledgers;
    return list.map(l => ({
      value: l.id,
      label: l.name,
      sublabel: [l.ledgerType, l.groupName].filter(Boolean).join(' · ') || undefined,
    }));
  }, [ledgers]);

  const purchaseAccountOptions = useMemo(() => {
    const purchish = ledgers.filter(l => {
      const t = (l.ledgerType || '').toUpperCase();
      const g = `${l.groupName || ''} ${l.name}`.toLowerCase();
      return t === 'EX' || t === 'PU' || t === 'TP' || /purchase|bought|expense/.test(g);
    });
    const list = purchish.length ? purchish : ledgers;
    return list.map(l => ({
      value: l.id,
      label: l.name,
      sublabel: [l.ledgerType, l.groupName].filter(Boolean).join(' · ') || undefined,
    }));
  }, [ledgers]);

  const usesSalesContra = voucherType === 'sales' || voucherType === 'credit_note' || voucherType === 'debit_note';
  const usesPurchaseContra = voucherType === 'purchase' || voucherType === 'purchase_return';

  async function handleSave() {
    if (mutationPending.current || loadingLedgers) return;
    setError(null);
    mutationPending.current = true;
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        voucherType,
        voucherDate,
        voucherNumber: voucherNumber.trim() || null,
        narration: narration.trim() || null,
      };
      if (voucherType === 'journal' || voucherType === 'memorandum') {
        body.entries = lines.map(l => ({
          ledgerId: l.ledgerId,
          debit: Number(l.debit) || 0,
          credit: Number(l.credit) || 0,
        }));
      } else {
        body.partyLedgerId = partyLedgerId;
        body.contraLedgerId = contraLedgerId;
        body.amount = Number(amount);
      }
      if (!posted.current) {
        await fetchApi('/books/vouchers', { method: 'POST', body: JSON.stringify(body) });
        posted.current = true;
        setCreated(true);
      }
      await onCreated();
      onClose();
    } catch (e) {
      setError(
        posted.current
          ? 'Voucher saved, but the workspace could not refresh. Retry refresh or close this dialog.'
          : e instanceof Error
            ? e.message
            : 'Failed to save voucher',
      );
    } finally {
      mutationPending.current = false;
      setSaving(false);
    }
  }

  const partyLabel =
    voucherType === 'contra'
      ? 'To (deposit / destination)'
      : voucherType === 'payment'
        ? 'Party (paid to)'
        : voucherType === 'purchase' || voucherType === 'purchase_return'
          ? 'Party (supplier)'
          : voucherType === 'sales' || voucherType === 'credit_note' || voucherType === 'debit_note'
            ? 'Party (customer)'
            : 'Party';
  const contraLabel =
    voucherType === 'contra'
      ? 'From (withdraw / source)'
      : voucherType === 'receipt'
        ? 'Cash / Bank (received in)'
        : voucherType === 'credit_note'
          ? 'Sales / return (debited)'
          : voucherType === 'purchase'
            ? 'Purchase account'
            : voucherType === 'purchase_return'
              ? 'Purchase / return (credited)'
              : voucherType === 'sales' || voucherType === 'debit_note'
                ? 'Sales income'
                : 'Cash / Bank (paid from)';

  const contraOptions = usesPurchaseContra
    ? purchaseAccountOptions
    : usesSalesContra
      ? salesIncomeOptions
      : cashBankOptions;
  const contraPlaceholder = usesPurchaseContra
    ? 'Select purchase account'
    : usesSalesContra
      ? 'Select sales / income'
      : 'Select cash/bank';

  return (
    <AppModal
      title="New voucher"
      subtitle="Receipt, payment, sales, purchase, notes, contra, journal, or memorandum"
      onClose={() => {
        if (!mutationPending.current) onClose();
      }}
      closeDisabled={saving}
      className="voucher-editor"
      size="lg"
      footer={
        <div className="business-actions">
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              if (!mutationPending.current) onClose();
            }}
            className="rounded-lg px-3 py-2 text-sm font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || loadingLedgers}
            onClick={() => void handleSave()}
            className="business-primary"
          >
            {saving ? 'Please wait…' : created ? 'Refresh and close' : 'Save voucher'}
          </button>
        </div>
      }
    >
      <fieldset disabled={saving || created} className="voucher-editor-fields">
        {error && (
          <div role="alert" className="record-field-error">
            {error}
          </div>
        )}

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {TYPE_OPTIONS.map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setVoucherType(opt.id)}
              aria-pressed={voucherType === opt.id}
              className="voucher-type-button"
            >
              <div className="font-semibold">{opt.label}</div>
              <div className="text-xs opacity-70">{opt.hint}</div>
            </button>
          ))}
        </div>

        {voucherType === 'memorandum' && (
          <p className="rounded-lg border px-3 py-2 text-xs">
            Memorandum lines are stored for reference and stay off trial balance, day book, and cash/bank books.
          </p>
        )}

        <BooksVoucherEditor
          details={
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="mb-1 block">Date</span>
                  <input
                    type="date"
                    value={voucherDate}
                    onChange={e => setVoucherDate(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2"
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block">Voucher no. (optional)</span>
                  <input
                    value={voucherNumber}
                    onChange={e => setVoucherNumber(e.target.value)}
                    placeholder="e.g. CR/12"
                    className="w-full rounded-lg border px-3 py-2"
                  />
                </label>
              </div>
            </>
          }
          items={
            <>
              {voucherType === 'journal' || voucherType === 'memorandum' ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">
                      {voucherType === 'memorandum' ? 'Memorandum lines' : 'Journal lines'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setLines(prev => [...prev, newLine()])}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium"
                    >
                      <Plus size={14} /> Add line
                    </button>
                  </div>
                  {lines.map((line, idx) => (
                    <div key={line.key} className="grid gap-2 rounded-lg border p-2 sm:grid-cols-12">
                      <div className="sm:col-span-6">
                        <VoucherSelect
                          disabled={saving || loadingLedgers || created}
                          options={ledgerOptions}
                          label={`Ledger for line ${idx + 1}`}
                          value={line.ledgerId}
                          onChange={v => setLines(prev => prev.map((l, i) => (i === idx ? { ...l, ledgerId: v } : l)))}
                          placeholder="Ledger"
                        />
                      </div>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        aria-label={`Debit for line ${idx + 1}`}
                        placeholder="Debit"
                        value={line.debit}
                        onChange={e =>
                          setLines(prev =>
                            prev.map((l, i) => (i === idx ? { ...l, debit: e.target.value, credit: '' } : l)),
                          )
                        }
                        className="rounded-lg border px-2 py-2 text-sm sm:col-span-2"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        aria-label={`Credit for line ${idx + 1}`}
                        placeholder="Credit"
                        value={line.credit}
                        onChange={e =>
                          setLines(prev =>
                            prev.map((l, i) => (i === idx ? { ...l, credit: e.target.value, debit: '' } : l)),
                          )
                        }
                        className="rounded-lg border px-2 py-2 text-sm sm:col-span-2"
                      />
                      <button
                        type="button"
                        disabled={lines.length <= 2}
                        onClick={() => setLines(prev => prev.filter((_, i) => i !== idx))}
                        className="inline-flex items-center justify-center rounded-lg disabled:opacity-30 sm:col-span-2"
                        aria-label="Remove line"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="business-field">
                    <span className="mb-1 block">{partyLabel}</span>
                    <VoucherSelect
                      disabled={saving || loadingLedgers || created}
                      options={voucherType === 'contra' ? cashBankOptions : ledgerOptions}
                      label={partyLabel}
                      value={partyLedgerId}
                      onChange={setPartyLedgerId}
                      placeholder="Select ledger"
                    />
                  </div>
                  <div className="business-field">
                    <span className="mb-1 block">{contraLabel}</span>
                    <VoucherSelect
                      disabled={saving || loadingLedgers || created}
                      options={contraOptions}
                      label={contraLabel}
                      value={contraLedgerId}
                      onChange={setContraLedgerId}
                      placeholder={contraPlaceholder}
                    />
                  </div>
                  <label className="block text-sm sm:col-span-2">
                    <span className="mb-1 block">Amount</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={amount}
                      onChange={e => setAmount(e.target.value)}
                      className="w-full max-w-xs rounded-lg border px-3 py-2"
                    />
                  </label>
                </div>
              )}
            </>
          }
          review={
            <>
              <label className="block text-sm">
                <span className="mb-1 block">Narration</span>
                <input
                  value={narration}
                  onChange={e => setNarration(e.target.value)}
                  placeholder="Optional note"
                  className="w-full rounded-lg border px-3 py-2"
                />
              </label>
            </>
          }
        />
        {loadingLedgers && <p className="text-xs">Loading ledgers…</p>}
        {!loadingLedgers && ledgers.length === 0 && (
          <p className="text-xs">
            No ledgers yet — open Accounts → Ledger once to set up Cash/Bank, or add a client first.
          </p>
        )}
      </fieldset>
    </AppModal>
  );
}
