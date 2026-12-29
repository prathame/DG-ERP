import { BooksReportSurface } from './BooksReportSurface';
import { ReportLedger, ReportMetrics } from '../../../packages/design/reports';
import { RecordEditorDialog } from '../masters/components/RecordEditorDialog';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { api } from '../../api';
import { LoadingSpinner, useToast } from '../../components/ui';
import {
  billsForParty,
  daysPastDue,
  filterOpenBills,
  outstandingAgeBucket,
  partiesWithOpenDues,
  summarizeArAging,
  type OutstandingBillRow,
  type OutstandingPartyRow,
} from './bookOutstandingUtils';

function money(n: number) {
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

type ViewMode = 'parties' | 'bills';

type PayTarget =
  | { mode: 'invoice'; invoiceId: string; label: string; balance: number }
  | { mode: 'collective'; partyKey: string; label: string; balance: number };

/**
 * Miracle-style bill-wise outstanding inside Books.
 * Reuses Invoice Finance open-bills / payments (dual-writes Books receipts).
 */
export function BooksOutstandingPanel() {
  const { toast } = useToast();
  const [view, setView] = useState<ViewMode>('parties');
  const [search, setSearch] = useState('');
  const [parties, setParties] = useState<OutstandingPartyRow[]>([]);
  const [bills, setBills] = useState<OutstandingBillRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedParty, setSelectedParty] = useState<OutstandingPartyRow | null>(null);
  const [payTarget, setPayTarget] = useState<PayTarget | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(todayIso);
  const [payMethod, setPayMethod] = useState('Cash');
  const [payRef, setPayRef] = useState('');
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const requestVersion = React.useRef(0);
  const paymentPending = React.useRef(false);

  const load = useCallback(async (opts?: { soft?: boolean }) => {
    const version = ++requestVersion.current;
    if (!opts?.soft) setLoading(true);
    setRefreshing(true);
    setError(null);
    try {
      const [summary, openBills] = await Promise.all([api.invoiceFinance.summary(), api.invoiceFinance.openBills()]);
      const nextParties = (Array.isArray(summary) ? summary : []).map(r => ({
        partyKey: r.partyKey,
        clientName: r.clientName,
        billDue: Number(r.billDue ?? r.balance) || 0,
        balance: Number(r.balance) || 0,
        advanceBalance: Number(r.advanceBalance) || 0,
        invoiceCount: Number(r.invoiceCount) || 0,
      }));
      const nextBills = (Array.isArray(openBills) ? openBills : []).map(r => ({
        partyKey: r.partyKey,
        clientName: r.clientName,
        invoiceId: r.invoiceId,
        invoiceNumber: r.invoiceNumber,
        invoiceDate: r.invoiceDate,
        dueDate: (r as { dueDate?: string | null }).dueDate ?? null,
        balance: Number(r.balance) || 0,
        grandTotal: Number(r.grandTotal) || 0,
        paid: Number(r.paid) || 0,
      }));
      if (version !== requestVersion.current) return;
      setParties(nextParties);
      setBills(nextBills);
      setSelectedParty(prev => {
        if (!prev) return null;
        return nextParties.find(p => p.partyKey === prev.partyKey) || null;
      });
    } catch (e) {
      if (version === requestVersion.current) setError(e instanceof Error ? e.message : 'Failed to load outstanding');
    } finally {
      if (version === requestVersion.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void load();
    return () => {
      requestVersion.current += 1;
    };
  }, [load]);

  const openParties = useMemo(() => partiesWithOpenDues(parties), [parties]);
  const filteredParties = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return openParties;
    return openParties.filter(p => p.clientName.toLowerCase().includes(q) || p.partyKey.toLowerCase().includes(q));
  }, [openParties, search]);

  const filteredBills = useMemo(() => filterOpenBills(bills, search), [bills, search]);
  const partyBills = useMemo(
    () => (selectedParty ? billsForParty(bills, selectedParty.partyKey) : []),
    [bills, selectedParty],
  );

  const aging = useMemo(() => summarizeArAging(bills), [bills]);
  const totalBillDue = useMemo(() => aging.total, [aging]);
  const totalAdvance = useMemo(
    () => openParties.reduce((s, p) => s + (Number(p.advanceBalance) || 0), 0),
    [openParties],
  );
  const totalNet = useMemo(() => openParties.reduce((s, p) => s + (Number(p.balance) || 0), 0), [openParties]);

  function openPay(target: PayTarget) {
    if (saving || refreshing || error || paymentPending.current) return;
    setPayTarget(target);
    setPayAmount(String(target.balance));
    setPayDate(todayIso());
    setPayMethod('Cash');
    setPayRef('');
  }

  async function handlePay() {
    if (!payTarget || paymentPending.current || refreshing || error) return;
    const amount = Number(payAmount);
    if (!(amount > 0)) {
      toast('Enter an amount greater than zero', 'error');
      return;
    }
    if (amount > payTarget.balance + 0.001) {
      toast(`Amount exceeds due (₹${money(payTarget.balance)})`, 'error');
      return;
    }
    paymentPending.current = true;
    setSaving(true);
    try {
      await api.invoiceFinance.recordPayment({
        ...(payTarget.mode === 'invoice' ? { invoiceId: payTarget.invoiceId } : { partyKey: payTarget.partyKey }),
        amount,
        paymentDate: payDate,
        paymentMethod: payMethod,
        referenceNumber: payRef.trim() || undefined,
        notes: payTarget.mode === 'invoice' ? 'Bill-wise payment (Books)' : 'Party payment (Books)',
      });
      toast(
        payTarget.mode === 'invoice'
          ? `₹${money(amount)} applied to ${payTarget.label}`
          : `₹${money(amount)} applied toward ${payTarget.label}`,
        'success',
      );
      setPayTarget(null);
      await load({ soft: true });
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Payment failed', 'error');
    } finally {
      paymentPending.current = false;
      setSaving(false);
    }
  }

  const busy = saving || refreshing || !!error;
  const collectBill = (bill: OutstandingBillRow) => (
    <div className="business-actions">
      <button
        type="button"
        disabled={busy}
        aria-label={`Collect payment for ${bill.invoiceNumber}`}
        onClick={() =>
          openPay({ mode: 'invoice', invoiceId: bill.invoiceId, label: bill.invoiceNumber, balance: bill.balance })
        }
      >
        Collect
      </button>
    </div>
  );
  const billRows = selectedParty ? partyBills : filteredBills;

  return (
    <BooksReportSurface>
      <header className="business-sheet accounts-register-controls">
        {selectedParty ? (
          <>
            <div className="business-actions">
              <button type="button" onClick={() => setSelectedParty(null)}>
                <ArrowLeft size={16} aria-hidden="true" />
                Parties
              </button>
              <button
                type="button"
                disabled={busy || selectedParty.balance <= 0}
                onClick={() =>
                  openPay({
                    mode: 'collective',
                    partyKey: selectedParty.partyKey,
                    label: selectedParty.clientName,
                    balance: selectedParty.balance,
                  })
                }
              >
                Collect (FIFO)
              </button>
            </div>
            <h3>{selectedParty.clientName}</h3>
          </>
        ) : (
          <>
            <h3>Outstanding</h3>
            <p className="record-field-hint">
              Bill-wise dues from open invoices. Net balance subtracts unallocated advances (vendor receipts not yet
              applied to a bill).
            </p>
            <div className="business-actions">
              <button type="button" aria-pressed={view === 'parties'} onClick={() => setView('parties')}>
                Parties
              </button>
              <button type="button" aria-pressed={view === 'bills'} onClick={() => setView('bills')}>
                Bills
              </button>
            </div>
            <label className="business-field">
              <span>{view === 'parties' ? 'Search parties' : 'Search bills / parties'}</span>
              <input type="search" value={search} onChange={event => setSearch(event.target.value)} />
            </label>
          </>
        )}
      </header>
      {error && (
        <div className="business-sheet accounts-register-controls" role="alert">
          <p className="record-field-error">{error}</p>
          <div className="business-actions">
            <button type="button" disabled={refreshing} onClick={() => void load()}>
              Retry loading
            </button>
          </div>
        </div>
      )}
      {loading ? (
        <div className="business-empty" role="status">
          <LoadingSpinner />
          <span>Loading outstanding…</span>
        </div>
      ) : (
        !error && (
          <>
            {refreshing && (
              <p className="record-field-hint" role="status">
                Refreshing balances…
              </p>
            )}
            {selectedParty ? (
              <ReportMetrics
                items={[
                  { label: 'Bill due', value: `₹${money(selectedParty.billDue)}` },
                  { label: 'Advance', value: `₹${money(selectedParty.advanceBalance || 0)}` },
                  { label: 'Net', value: `₹${money(selectedParty.balance)}` },
                  { label: 'Open bills', value: partyBills.length },
                ]}
              />
            ) : (
              <>
                <ReportMetrics
                  items={[
                    { label: 'Parties', value: openParties.length },
                    { label: 'Bill due', value: `₹${money(totalBillDue)}` },
                    { label: 'Advances', value: `₹${money(totalAdvance)}` },
                    { label: 'Net', value: `₹${money(totalNet)}` },
                  ]}
                />
                <section aria-label="Outstanding age">
                  <ReportMetrics
                    items={[
                      { label: '0–30d', value: `₹${money(aging.d0_30)}` },
                      { label: '31–60d', value: `₹${money(aging.d31_60)}` },
                      { label: '61–90d', value: `₹${money(aging.d61_90)}` },
                      { label: '90d+', value: `₹${money(aging.d90plus)}` },
                    ]}
                  />
                </section>
              </>
            )}
            {!selectedParty && view === 'parties' ? (
              <ReportLedger
                title="Party outstanding"
                empty={search ? 'No parties match your search.' : 'No party outstanding.'}
                columns={[
                  { key: 'party', label: 'Party' },
                  { key: 'bills', label: 'Bills', numeric: true },
                  { key: 'due', label: 'Bill due', numeric: true },
                  { key: 'advance', label: 'Advance', numeric: true },
                  { key: 'net', label: 'Net', numeric: true },
                ]}
                rows={filteredParties.map(party => ({
                  id: party.partyKey,
                  cells: {
                    party: (
                      <div className="business-actions">
                        <button
                          type="button"
                          onClick={() => setSelectedParty(party)}
                          aria-label={`Open bills for ${party.clientName}`}
                        >
                          {party.clientName}
                        </button>
                      </div>
                    ),
                    bills: party.invoiceCount,
                    due: money(party.billDue),
                    advance: (party.advanceBalance || 0) > 0.005 ? money(party.advanceBalance || 0) : '—',
                    net: money(party.balance),
                  },
                }))}
              />
            ) : (
              <ReportLedger
                title={selectedParty ? 'Party open bills' : 'Open bills'}
                empty={
                  selectedParty
                    ? 'No open bills for this party.'
                    : search
                      ? 'No bills match your search.'
                      : 'No open bills.'
                }
                columns={[
                  { key: 'bill', label: 'Bill' },
                  ...(!selectedParty ? [{ key: 'party', label: 'Party' }] : []),
                  { key: 'date', label: 'Date' },
                  { key: 'due', label: 'Due date' },
                  ...(selectedParty
                    ? [
                        { key: 'total', label: 'Total', numeric: true },
                        { key: 'paid', label: 'Paid', numeric: true },
                      ]
                    : [{ key: 'age', label: 'Age' }]),
                  { key: 'balance', label: 'Balance', numeric: true },
                  { key: 'actions', label: 'Actions' },
                ]}
                rows={billRows.map(bill => ({
                  id: bill.invoiceId,
                  cells: {
                    bill: bill.invoiceNumber,
                    party: bill.clientName,
                    date: bill.invoiceDate,
                    due: bill.dueDate || '—',
                    total: money(bill.grandTotal),
                    paid: money(bill.paid),
                    age: outstandingAgeBucket(daysPastDue(bill.invoiceDate, new Date(), bill.dueDate)),
                    balance: money(bill.balance),
                    actions: collectBill(bill),
                  },
                }))}
              />
            )}
          </>
        )
      )}
      {payTarget && (
        <RecordEditorDialog
          title={`Collect — ${payTarget.label}`}
          subtitle={`Due ₹${money(payTarget.balance)}${payTarget.mode === 'collective' ? ' · applied FIFO across open bills' : ' · this bill only'}`}
          values={{ amount: payAmount, date: payDate, method: payMethod, reference: payRef }}
          saving={saving}
          submitLabel="Save payment"
          fields={[
            { key: 'amount', label: 'Amount', type: 'number', min: 0, step: 'any' },
            { key: 'date', label: 'Date', type: 'date' },
            {
              key: 'method',
              label: 'Method',
              options: ['Cash', 'Bank Transfer', 'UPI', 'Cheque'].map(method => ({ value: method, label: method })),
            },
            { key: 'reference', label: 'Reference' },
          ]}
          onChange={(key, value) => {
            if (key === 'amount') setPayAmount(value);
            else if (key === 'date') setPayDate(value);
            else if (key === 'method') setPayMethod(value);
            else setPayRef(value);
          }}
          onClose={() => {
            if (!paymentPending.current) setPayTarget(null);
          }}
          onSubmit={event => {
            event.preventDefault();
            void handlePay();
          }}
        />
      )}
    </BooksReportSurface>
  );
}
