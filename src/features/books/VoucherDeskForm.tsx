import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api, fetchApi } from '../../api';
import { BooksVoucherEditor, VoucherSelect } from './BooksVoucherEditor';
import {
  isCashBankLedger,
  isPurchaseAccountLedger,
  isSalesIncomeLedger,
  journalDeskTotals,
  journalEntriesFromDeskLines,
} from './bookLedgerUtils';

type DeskMode =
  | 'receipt'
  | 'payment'
  | 'sales'
  | 'purchase'
  | 'purchase_return'
  | 'credit_note'
  | 'debit_note'
  | 'contra'
  | 'journal'
  | 'memorandum';

interface LedgerOption {
  id: string;
  name: string;
  ledgerType?: string;
  groupName?: string;
}

type JournalLine = { key: string; ledgerId: string; debit: string; credit: string };
type StockLine = { key: string; productId: string; qty: string; rate: string };

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function newJournalLine(): JournalLine {
  return { key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, ledgerId: '', debit: '', credit: '' };
}

function newStockLine(): StockLine {
  return { key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, productId: '', qty: '1', rate: '' };
}

const MODE_TABS: { id: DeskMode; label: string }[] = [
  { id: 'receipt', label: 'Receipt' },
  { id: 'payment', label: 'Payment' },
  { id: 'sales', label: 'Sales' },
  { id: 'purchase', label: 'Purchase' },
  { id: 'purchase_return', label: 'Purchase return' },
  { id: 'credit_note', label: 'Credit note' },
  { id: 'debit_note', label: 'Debit note' },
  { id: 'contra', label: 'Contra' },
  { id: 'journal', label: 'Journal' },
  { id: 'memorandum', label: 'Memo' },
];

/**
 * Miracle-style voucher desk: cash/bank, sales/purchase/return, CN/DN, contra, journal, memorandum.
 * Purchase / PR / sales / CN / DN optional product lines dual-write ops stock when products resolve.
 * Posts via existing POST /books/vouchers; Save & next keeps the form open.
 */
export function VoucherDeskForm({ onSaved }: { onSaved: () => void | Promise<void> }) {
  const [ledgers, setLedgers] = useState<LedgerOption[]>([]);
  const [products, setProducts] = useState<Array<{ id: string; name: string; unit?: string }>>([]);
  const [loadingLedgers, setLoadingLedgers] = useState(true);
  const [mode, setMode] = useState<DeskMode>('receipt');
  const [voucherDate, setVoucherDate] = useState(todayIso);
  const [voucherNumber, setVoucherNumber] = useState('');
  const [partyLedgerId, setPartyLedgerId] = useState('');
  const [fundLedgerId, setFundLedgerId] = useState('');
  const [salesIncomeId, setSalesIncomeId] = useState('');
  const [purchaseAccountId, setPurchaseAccountId] = useState('');
  const [fromFundId, setFromFundId] = useState('');
  const [toFundId, setToFundId] = useState('');
  const [journalLines, setJournalLines] = useState<JournalLine[]>(() => [newJournalLine(), newJournalLine()]);
  const [stockLines, setStockLines] = useState<StockLine[]>(() => [newStockLine()]);
  const [amount, setAmount] = useState('');
  const [narration, setNarration] = useState('');
  const [saving, setSaving] = useState(false);
  const mutationPending = React.useRef(false);
  const [refreshPending, setRefreshPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [openBills, setOpenBills] = useState<Array<{ invoiceNumber: string; balance: number; clientName: string }>>([]);
  const [againstBills, setAgainstBills] = useState<string[]>([]);
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingLedgers(true);
      try {
        const [rows, productRows] = await Promise.all([
          fetchApi<LedgerOption[]>('/books/ledgers'),
          fetchApi<Array<{ id: string; name: string; unit?: string }>>('/books/products').catch(() => []),
        ]);
        if (cancelled) return;
        setLedgers(rows);
        setProducts(Array.isArray(productRows) ? productRows : []);
        const funds = rows.filter(isCashBankLedger);
        if (funds.length) {
          const cash = funds.find(l => (l.ledgerType || '').toUpperCase() === 'CS' || /cash/i.test(l.name));
          const bank = funds.find(l => l.id !== (cash || funds[0])!.id);
          const primary = (cash || funds[0])!.id;
          const secondary = (bank || funds[Math.min(1, funds.length - 1)])!.id;
          setFundLedgerId(prev => prev || primary);
          setFromFundId(prev => prev || primary);
          setToFundId(prev => prev || secondary);
        }
        const sales = rows.filter(isSalesIncomeLedger);
        if (sales.length) setSalesIncomeId(prev => prev || sales[0]!.id);
        const purch = rows.filter(isPurchaseAccountLedger);
        if (purch.length) setPurchaseAccountId(prev => prev || purch[0]!.id);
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

  useEffect(() => {
    if (!loadingLedgers && !saving && mode !== 'journal' && mode !== 'memorandum') amountRef.current?.focus();
  }, [loadingLedgers, mode, lastSaved, saving]);

  useEffect(() => {
    if (mode !== 'receipt' || !partyLedgerId) {
      setOpenBills([]);
      setAgainstBills([]);
      return;
    }
    const partyName =
      ledgers
        .find(l => l.id === partyLedgerId)
        ?.name?.trim()
        .toLowerCase() || '';
    if (!partyName) return;
    let cancelled = false;
    (async () => {
      try {
        const rows = await api.invoiceFinance.openBills();
        if (cancelled) return;
        const matched = (Array.isArray(rows) ? rows : [])
          .filter(
            r =>
              String(r.clientName || '')
                .trim()
                .toLowerCase() === partyName,
          )
          .map(r => ({
            invoiceNumber: String(r.invoiceNumber || ''),
            balance: Number(r.balance) || 0,
            clientName: String(r.clientName || ''),
          }))
          .filter(r => r.invoiceNumber && r.balance > 0.009);
        setOpenBills(matched);
        setAgainstBills(prev => prev.filter(n => matched.some(m => m.invoiceNumber === n)));
      } catch {
        if (!cancelled) setOpenBills([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, partyLedgerId, ledgers]);

  const allLedgerOptions = useMemo(
    () =>
      ledgers.map(l => ({
        value: l.id,
        label: l.name,
        sublabel: [l.ledgerType, l.groupName].filter(Boolean).join(' · ') || undefined,
      })),
    [ledgers],
  );

  const fundOptions = useMemo(() => {
    const funds = ledgers.filter(isCashBankLedger);
    const list = funds.length ? funds : ledgers;
    return list.map(l => ({
      value: l.id,
      label: l.name,
      sublabel: [l.ledgerType, l.groupName].filter(Boolean).join(' · ') || undefined,
    }));
  }, [ledgers]);

  const salesIncomeOptions = useMemo(() => {
    const sales = ledgers.filter(isSalesIncomeLedger);
    const list = sales.length ? sales : ledgers;
    return list.map(l => ({
      value: l.id,
      label: l.name,
      sublabel: [l.ledgerType, l.groupName].filter(Boolean).join(' · ') || undefined,
    }));
  }, [ledgers]);

  const purchaseAccountOptions = useMemo(() => {
    const purch = ledgers.filter(isPurchaseAccountLedger);
    const list = purch.length ? purch : ledgers;
    return list.map(l => ({
      value: l.id,
      label: l.name,
      sublabel: [l.ledgerType, l.groupName].filter(Boolean).join(' · ') || undefined,
    }));
  }, [ledgers]);

  const usesSalesContra = mode === 'sales' || mode === 'credit_note' || mode === 'debit_note';
  const usesPurchaseContra = mode === 'purchase' || mode === 'purchase_return';
  const usesStockLines =
    mode === 'purchase' ||
    mode === 'purchase_return' ||
    mode === 'sales' ||
    mode === 'credit_note' ||
    mode === 'debit_note';

  const partyOptions = useMemo(() => {
    const excludeId = usesSalesContra ? salesIncomeId : usesPurchaseContra ? purchaseAccountId : fundLedgerId;
    const parties = ledgers.filter(l => {
      if (l.id === excludeId) return false;
      if (mode === 'receipt' || mode === 'payment') {
        if (isCashBankLedger(l)) return false;
      }
      return true;
    });
    const list = parties.length ? parties : ledgers.filter(l => l.id !== excludeId);
    return list.map(l => ({
      value: l.id,
      label: l.name,
      sublabel: [l.ledgerType, l.groupName].filter(Boolean).join(' · ') || undefined,
    }));
  }, [ledgers, fundLedgerId, salesIncomeId, purchaseAccountId, mode, usesSalesContra, usesPurchaseContra]);

  const productOptions = useMemo(
    () =>
      products.map(p => ({
        value: p.id,
        label: p.name,
        sublabel: p.unit || undefined,
      })),
    [products],
  );

  async function handleSave() {
    if (mutationPending.current || loadingLedgers) return;
    if (refreshPending) {
      mutationPending.current = true;
      setSaving(true);
      try {
        await onSaved();
        setRefreshPending(false);
        setError(null);
      } catch {
        setError('Voucher saved, but the list could not refresh. Retry refresh before posting another voucher.');
      } finally {
        mutationPending.current = false;
        setSaving(false);
      }
      return;
    }
    setError(null);
    setLastSaved(null);

    let body: Record<string, unknown>;
    let savedLabel: string;

    if (mode === 'journal' || mode === 'memorandum') {
      const entries = journalEntriesFromDeskLines(journalLines);
      if (entries.length < 2) {
        setError(
          mode === 'memorandum'
            ? 'Add at least two memorandum lines with amounts'
            : 'Add at least two journal lines with amounts',
        );
        return;
      }
      const totals = journalDeskTotals(entries);
      if (!totals.balanced) {
        setError(
          `${mode === 'memorandum' ? 'Memorandum' : 'Journal'} must balance (Dr ₹${totals.debit.toLocaleString('en-IN')} / Cr ₹${totals.credit.toLocaleString('en-IN')})`,
        );
        return;
      }
      body = {
        voucherType: mode,
        voucherDate,
        voucherNumber: voucherNumber.trim() || null,
        narration: narration.trim() || null,
        entries,
      };
      savedLabel = `${mode === 'memorandum' ? 'Memorandum' : 'Journal'} ₹${totals.debit.toLocaleString('en-IN')} (${entries.length} lines)`;
    } else {
      const amt = Number(amount);
      if (!(amt > 0)) {
        setError('Enter an amount greater than zero');
        return;
      }

      if (mode === 'receipt' || mode === 'payment') {
        if (!partyLedgerId) {
          setError('Select a party / ledger');
          return;
        }
        if (!fundLedgerId) {
          setError('Select a cash or bank account');
          return;
        }
        if (partyLedgerId === fundLedgerId) {
          setError('Party and cash/bank must be different ledgers');
          return;
        }
        body = {
          voucherType: mode,
          voucherDate,
          voucherNumber: voucherNumber.trim() || null,
          narration: narration.trim() || null,
          partyLedgerId,
          contraLedgerId: fundLedgerId,
          amount: amt,
        };
        if (mode === 'receipt' && againstBills.length) {
          body.preferredInvoiceNumbers = againstBills;
        }
        const fundName = ledgers.find(l => l.id === fundLedgerId)?.name || 'fund';
        const againstHint = mode === 'receipt' && againstBills.length ? ` against ${againstBills.join(', ')}` : '';
        savedLabel = `${mode === 'receipt' ? 'Receipt' : 'Payment'} ₹${amt.toLocaleString('en-IN')} via ${fundName}${againstHint}`;
      } else if (usesSalesContra || usesPurchaseContra) {
        if (!partyLedgerId) {
          setError(usesPurchaseContra ? 'Select a supplier / party' : 'Select a customer / party');
          return;
        }
        const contraId = usesPurchaseContra ? purchaseAccountId : salesIncomeId;
        if (!contraId) {
          setError(usesPurchaseContra ? 'Select a purchase account' : 'Select a sales / income account');
          return;
        }
        if (partyLedgerId === contraId) {
          setError('Party and account must be different ledgers');
          return;
        }
        body = {
          voucherType: mode,
          voucherDate,
          voucherNumber: voucherNumber.trim() || null,
          narration: narration.trim() || null,
          partyLedgerId,
          contraLedgerId: contraId,
          amount: amt,
        };
        if (usesStockLines) {
          const items = stockLines
            .filter(l => l.productId && Number(l.qty) > 0)
            .map(l => {
              const qty = Number(l.qty) || 0;
              const rate = Number(l.rate) || 0;
              return {
                productId: l.productId,
                qty,
                rate,
                amount: rate > 0 ? Math.round(rate * qty * 100) / 100 : 0,
              };
            });
          if (items.length) body.items = items;
        }
        const partyName = ledgers.find(l => l.id === partyLedgerId)?.name || 'party';
        const label =
          mode === 'sales'
            ? 'Sales'
            : mode === 'purchase'
              ? 'Purchase'
              : mode === 'purchase_return'
                ? 'Purchase return'
                : mode === 'credit_note'
                  ? 'Credit note'
                  : 'Debit note';
        const stockHint =
          usesStockLines && Array.isArray(body.items) && (body.items as unknown[]).length
            ? ` · ${(body.items as unknown[]).length} stock line(s)`
            : '';
        savedLabel = `${label} ₹${amt.toLocaleString('en-IN')} — ${partyName}${stockHint}`;
      } else if (mode === 'contra') {
        if (!fromFundId || !toFundId) {
          setError('Select from and to cash/bank accounts');
          return;
        }
        if (fromFundId === toFundId) {
          setError('From and to must be different accounts');
          return;
        }
        body = {
          voucherType: 'contra',
          voucherDate,
          voucherNumber: voucherNumber.trim() || null,
          narration: narration.trim() || null,
          partyLedgerId: toFundId,
          contraLedgerId: fromFundId,
          amount: amt,
        };
        const fromName = ledgers.find(l => l.id === fromFundId)?.name || 'from';
        const toName = ledgers.find(l => l.id === toFundId)?.name || 'to';
        savedLabel = `Contra ₹${amt.toLocaleString('en-IN')} ${fromName} → ${toName}`;
      } else {
        setError('Unknown voucher mode');
        return;
      }
    }

    mutationPending.current = true;
    setSaving(true);
    try {
      await fetchApi('/books/vouchers', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setLastSaved(savedLabel);
      setAmount('');
      setNarration('');
      setVoucherNumber('');
      setAgainstBills([]);
      if (mode === 'journal' || mode === 'memorandum') {
        setJournalLines([newJournalLine(), newJournalLine()]);
      } else {
        if (usesStockLines) setStockLines([newStockLine()]);
        amountRef.current?.focus();
      }
      try {
        await onSaved();
      } catch {
        setRefreshPending(true);
        setError('Voucher saved, but the list could not refresh. Retry refresh before posting another voucher.');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save voucher');
    } finally {
      mutationPending.current = false;
      setSaving(false);
    }
  }

  const subtitle =
    mode === 'contra'
      ? 'Cash ↔ bank transfer — Save & next for rapid posting'
      : mode === 'journal'
        ? 'Multi-line journal — lines must balance'
        : mode === 'memorandum'
          ? 'Non-posting memorandum — stored for reference, off TB / day book'
          : mode === 'sales'
            ? 'Party sale on account — optional product lines for stock-out'
            : mode === 'purchase'
              ? 'Party purchase on account — optional product lines for stock-in'
              : mode === 'purchase_return'
                ? 'Purchase return — optional product lines for stock-out'
                : mode === 'credit_note'
                  ? 'Credit note / sales return — optional product lines for stock-in'
                  : mode === 'debit_note'
                    ? 'Debit note — optional product lines for stock-out'
                    : 'Cash / bank receipt & payment — Save & next for rapid posting';

  return (
    <div className="business-sheet accounts-register-controls voucher-editor">
      <fieldset disabled={saving} className="voucher-editor-fields">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold">Voucher desk</h3>
            <p className="text-xs">{subtitle}</p>
          </div>
          <div className="business-actions">
            {MODE_TABS.map(t => (
              <button
                key={t.id}
                type="button"
                title={
                  t.id === 'credit_note'
                    ? 'Credit note / sales return'
                    : t.id === 'debit_note'
                      ? 'Debit note'
                      : t.id === 'purchase_return'
                        ? 'Purchase return'
                        : t.id === 'memorandum'
                          ? 'Memorandum (non-posting)'
                          : undefined
                }
                onClick={() => {
                  setMode(t.id);
                  setError(null);
                  setLastSaved(null);
                }}
                aria-pressed={mode === t.id}
                className="voucher-type-button"
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div role="alert" className="record-field-error">
            {error}
          </div>
        )}
        {lastSaved && !error && (
          <div role="status" className="rounded-lg px-3 py-2 text-sm">
            {lastSaved}
          </div>
        )}
        {mode === 'memorandum' && (
          <p className="rounded-lg border px-3 py-2 text-xs">
            Memorandum lines are stored for reference and stay off trial balance, day book, and cash/bank books.
          </p>
        )}

        <BooksVoucherEditor
          details={
            <>
              <div className="record-editor-grid">
                <label className="block text-sm">
                  <span className="text-xs">Date</span>
                  <input
                    type="date"
                    value={voucherDate}
                    onChange={e => setVoucherDate(e.target.value)}
                    className="mt-0.5 w-full rounded-lg border px-2 py-1.5"
                  />
                </label>
                <label className="block text-sm">
                  <span className="text-xs">Voucher no.</span>
                  <input
                    type="text"
                    value={voucherNumber}
                    onChange={e => setVoucherNumber(e.target.value)}
                    className="mt-0.5 w-full rounded-lg border px-2 py-1.5"
                    placeholder="Optional"
                  />
                </label>

                {(mode === 'receipt' || mode === 'payment') && (
                  <>
                    <div className="text-sm sm:col-span-2">
                      <span className="text-xs">{mode === 'receipt' ? 'Received from' : 'Paid to'}</span>
                      <VoucherSelect
                        disabled={saving || loadingLedgers}
                        options={partyOptions}
                        label={'Party ledger'}
                        value={partyLedgerId}
                        onChange={setPartyLedgerId}
                        placeholder={loadingLedgers ? 'Loading…' : 'Select party / ledger'}
                      />
                    </div>
                    <div className="text-sm sm:col-span-2">
                      <span className="text-xs">Cash / bank</span>
                      <VoucherSelect
                        disabled={saving || loadingLedgers}
                        options={fundOptions}
                        label={'Cash or bank account'}
                        value={fundLedgerId}
                        onChange={setFundLedgerId}
                        placeholder={loadingLedgers ? 'Loading…' : 'Select cash or bank'}
                      />
                    </div>
                    {mode === 'receipt' && openBills.length > 0 && (
                      <div className="sm:col-span-2 lg:col-span-4 rounded-lg border p-3 space-y-2">
                        <div className="text-xs font-semibold">Against bill (optional)</div>
                        <p className="text-[11px]">
                          Selected bills are settled first; any leftover amount applies FIFO to remaining open bills.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {openBills.map(b => {
                            const checked = againstBills.includes(b.invoiceNumber);
                            return (
                              <label
                                key={b.invoiceNumber}
                                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs cursor-pointer ${
                                  checked ? '  ' : '  '
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setAgainstBills(prev =>
                                      checked ? prev.filter(n => n !== b.invoiceNumber) : [...prev, b.invoiceNumber],
                                    )
                                  }
                                />
                                <span className="font-medium">{b.invoiceNumber}</span>
                                <span className="tabular-nums">
                                  ₹{b.balance.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {(mode === 'sales' || mode === 'credit_note' || mode === 'debit_note') && (
                  <>
                    <div className="text-sm sm:col-span-2">
                      <span className="text-xs">Customer / party</span>
                      <VoucherSelect
                        disabled={saving || loadingLedgers}
                        options={partyOptions}
                        label={'Party ledger'}
                        value={partyLedgerId}
                        onChange={setPartyLedgerId}
                        placeholder={loadingLedgers ? 'Loading…' : 'Select customer'}
                      />
                    </div>
                    <div className="text-sm sm:col-span-2">
                      <span className="text-xs">
                        {mode === 'credit_note' ? 'Sales / return (debited)' : 'Sales / income'}
                      </span>
                      <VoucherSelect
                        disabled={saving || loadingLedgers}
                        options={salesIncomeOptions}
                        label={'Sales or income account'}
                        value={salesIncomeId}
                        onChange={setSalesIncomeId}
                        placeholder={loadingLedgers ? 'Loading…' : 'Select sales account'}
                      />
                    </div>
                  </>
                )}

                {(mode === 'purchase' || mode === 'purchase_return') && (
                  <>
                    <div className="text-sm sm:col-span-2">
                      <span className="text-xs">Supplier / party</span>
                      <VoucherSelect
                        disabled={saving || loadingLedgers}
                        options={partyOptions}
                        label={'Party ledger'}
                        value={partyLedgerId}
                        onChange={setPartyLedgerId}
                        placeholder={loadingLedgers ? 'Loading…' : 'Select supplier'}
                      />
                    </div>
                    <div className="text-sm sm:col-span-2">
                      <span className="text-xs">
                        {mode === 'purchase_return' ? 'Purchase / return (credited)' : 'Purchase account'}
                      </span>
                      <VoucherSelect
                        disabled={saving || loadingLedgers}
                        options={purchaseAccountOptions}
                        label={'Purchase account'}
                        value={purchaseAccountId}
                        onChange={setPurchaseAccountId}
                        placeholder={loadingLedgers ? 'Loading…' : 'Select purchase account'}
                      />
                    </div>
                  </>
                )}

                {mode === 'contra' && (
                  <>
                    <div className="text-sm sm:col-span-2">
                      <span className="text-xs">From (withdraw)</span>
                      <VoucherSelect
                        disabled={saving || loadingLedgers}
                        options={fundOptions}
                        label={'From cash or bank account'}
                        value={fromFundId}
                        onChange={setFromFundId}
                        placeholder={loadingLedgers ? 'Loading…' : 'Source cash / bank'}
                      />
                    </div>
                    <div className="text-sm sm:col-span-2">
                      <span className="text-xs">To (deposit)</span>
                      <VoucherSelect
                        disabled={saving || loadingLedgers}
                        options={fundOptions}
                        label={'To cash or bank account'}
                        value={toFundId}
                        onChange={setToFundId}
                        placeholder={loadingLedgers ? 'Loading…' : 'Destination cash / bank'}
                      />
                    </div>
                  </>
                )}

                {mode !== 'journal' && mode !== 'memorandum' && (
                  <label className="block text-sm">
                    <span className="text-xs">Amount</span>
                    <input
                      ref={amountRef}
                      type="number"
                      min="0"
                      step="0.01"
                      value={amount}
                      onChange={e => setAmount(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' && !saving) {
                          e.preventDefault();
                          void handleSave();
                        }
                      }}
                      className="mt-0.5 w-full rounded-lg border px-2 py-1.5 tabular-nums"
                      placeholder="0.00"
                    />
                  </label>
                )}
                <label
                  className={`block text-sm ${mode === 'journal' || mode === 'memorandum' ? 'sm:col-span-2' : ''}`}
                >
                  <span className="text-xs">Narration</span>
                  <input
                    type="text"
                    value={narration}
                    onChange={e => setNarration(e.target.value)}
                    className="mt-0.5 w-full rounded-lg border px-2 py-1.5"
                    placeholder="Optional"
                  />
                </label>
              </div>
            </>
          }
          items={
            <>
              {usesStockLines && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium">
                      Stock lines (optional — dual-write ops inventory when products resolve)
                    </span>
                    <button
                      type="button"
                      onClick={() => setStockLines(prev => [...prev, newStockLine()])}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium"
                    >
                      <Plus size={14} /> Add item
                    </button>
                  </div>
                  {!productOptions.length && (
                    <p className="text-xs">No Books products yet — import or add products for stock dual-write.</p>
                  )}
                  {stockLines.map((line, idx) => (
                    <div key={line.key} className="grid gap-2 rounded-lg border p-2 sm:grid-cols-12">
                      <div className="sm:col-span-6">
                        <VoucherSelect
                          disabled={saving || loadingLedgers}
                          options={productOptions}
                          label={`Product for line ${idx + 1}`}
                          value={line.productId}
                          onChange={v =>
                            setStockLines(prev => prev.map((l, i) => (i === idx ? { ...l, productId: v } : l)))
                          }
                          placeholder={loadingLedgers ? 'Loading…' : 'Product'}
                        />
                      </div>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        aria-label={`Qty for line ${idx + 1}`}
                        placeholder="Qty"
                        value={line.qty}
                        onChange={e =>
                          setStockLines(prev => prev.map((l, i) => (i === idx ? { ...l, qty: e.target.value } : l)))
                        }
                        className="rounded-lg border px-2 py-2 text-sm tabular-nums sm:col-span-2"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        aria-label={`Rate for line ${idx + 1}`}
                        placeholder="Rate"
                        value={line.rate}
                        onChange={e =>
                          setStockLines(prev => prev.map((l, i) => (i === idx ? { ...l, rate: e.target.value } : l)))
                        }
                        className="rounded-lg border px-2 py-2 text-sm tabular-nums sm:col-span-2"
                      />
                      <button
                        type="button"
                        disabled={stockLines.length <= 1}
                        onClick={() => setStockLines(prev => prev.filter((_, i) => i !== idx))}
                        className="inline-flex items-center justify-center rounded-lg disabled:opacity-30 sm:col-span-2"
                        aria-label="Remove item"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {(mode === 'journal' || mode === 'memorandum') && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium">
                      {mode === 'memorandum' ? 'Memorandum lines' : 'Journal lines'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setJournalLines(prev => [...prev, newJournalLine()])}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium"
                    >
                      <Plus size={14} /> Add line
                    </button>
                  </div>
                  {journalLines.map((line, idx) => (
                    <div key={line.key} className="grid gap-2 rounded-lg border p-2 sm:grid-cols-12">
                      <div className="sm:col-span-6">
                        <VoucherSelect
                          disabled={saving || loadingLedgers}
                          options={allLedgerOptions}
                          label={`Ledger for line ${idx + 1}`}
                          value={line.ledgerId}
                          onChange={v =>
                            setJournalLines(prev => prev.map((l, i) => (i === idx ? { ...l, ledgerId: v } : l)))
                          }
                          placeholder={loadingLedgers ? 'Loading…' : 'Ledger'}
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
                          setJournalLines(prev =>
                            prev.map((l, i) => (i === idx ? { ...l, debit: e.target.value, credit: '' } : l)),
                          )
                        }
                        className="rounded-lg border px-2 py-2 text-sm tabular-nums sm:col-span-2"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        aria-label={`Credit for line ${idx + 1}`}
                        placeholder="Credit"
                        value={line.credit}
                        onChange={e =>
                          setJournalLines(prev =>
                            prev.map((l, i) => (i === idx ? { ...l, credit: e.target.value, debit: '' } : l)),
                          )
                        }
                        className="rounded-lg border px-2 py-2 text-sm tabular-nums sm:col-span-2"
                      />
                      <button
                        type="button"
                        disabled={journalLines.length <= 2}
                        onClick={() => setJournalLines(prev => prev.filter((_, i) => i !== idx))}
                        className="inline-flex items-center justify-center rounded-lg disabled:opacity-30 sm:col-span-2"
                        aria-label="Remove line"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          }
          review={<p className="record-field-hint">{subtitle}</p>}
        />
        <div className="business-actions">
          <button
            type="button"
            disabled={saving || loadingLedgers}
            onClick={() => void handleSave()}
            className="business-primary"
          >
            {saving ? 'Please wait…' : refreshPending ? 'Retry refresh' : 'Save & next'}
          </button>
        </div>
      </fieldset>
    </div>
  );
}
