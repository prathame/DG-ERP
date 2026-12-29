import React, { useEffect, useMemo, useRef, useState } from 'react';
import { fetchApi } from '../../api';
import { AppModal } from '../../components/ui';
import { BooksVoucherEditor, VoucherSelect } from './BooksVoucherEditor';
import { isCashBankLedger } from './bookLedgerUtils';

type FundKind = 'cash' | 'bank';
type EntrySide = 'receipt' | 'payment';

interface LedgerOption {
  id: string;
  name: string;
  ledgerType?: string;
  groupName?: string;
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Miracle-style rapid cash/bank entry: receipt or payment against a fixed fund ledger.
 * Stays open after save for the next line.
 */
export function QuickFundEntryModal({
  kind,
  fundLedgerId,
  fundLedgerName,
  onClose,
  onSaved,
}: {
  kind: FundKind;
  fundLedgerId: string;
  fundLedgerName?: string;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const [ledgers, setLedgers] = useState<LedgerOption[]>([]);
  const [loadingLedgers, setLoadingLedgers] = useState(true);
  const [side, setSide] = useState<EntrySide>('receipt');
  const [voucherDate, setVoucherDate] = useState(todayIso);
  const [voucherNumber, setVoucherNumber] = useState('');
  const [partyLedgerId, setPartyLedgerId] = useState('');
  const [amount, setAmount] = useState('');
  const [narration, setNarration] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const pending = useRef(false);
  const posted = useRef<{ andClose: boolean } | null>(null);
  const [refreshPending, setRefreshPending] = useState(false);
  const [ledgerError, setLedgerError] = useState<string | null>(null);
  const [ledgerRetry, setLedgerRetry] = useState(0);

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
  }, [ledgerRetry]);

  useEffect(() => {
    if (!loadingLedgers && !saving && !refreshPending) amountRef.current?.focus();
  }, [loadingLedgers, side, lastSaved, saving, refreshPending]);

  const partyOptions = useMemo(() => {
    const parties = ledgers.filter(l => {
      if (l.id === fundLedgerId) return false;
      if (isCashBankLedger(l)) return false;
      return true;
    });
    const list = parties.length ? parties : ledgers.filter(l => l.id !== fundLedgerId);
    return list.map(l => ({
      value: l.id,
      label: l.name,
      sublabel: [l.ledgerType, l.groupName].filter(Boolean).join(' · ') || undefined,
    }));
  }, [ledgers, fundLedgerId]);

  const fundLabel = fundLedgerName || (kind === 'cash' ? 'Cash' : 'Bank');
  const title = kind === 'cash' ? 'Quick cash entry' : 'Quick bank entry';

  async function handleSave(andClose: boolean) {
    if (pending.current || loadingLedgers || ledgerError) return;
    setError(null);
    const amt = Number(amount);
    if (!posted.current) {
      setLastSaved(null);
      if (!partyLedgerId) {
        setError('Select a party / ledger');
        return;
      }
      if (!(amt > 0)) {
        setError('Enter an amount greater than zero');
        return;
      }
    }
    pending.current = true;
    setSaving(true);
    try {
      if (!posted.current) {
        await fetchApi('/books/vouchers', {
          method: 'POST',
          body: JSON.stringify({
            voucherType: side,
            voucherDate,
            voucherNumber: voucherNumber.trim() || null,
            narration: narration.trim() || null,
            partyLedgerId,
            contraLedgerId: fundLedgerId,
            amount: amt,
          }),
        });
        posted.current = { andClose };
        setLastSaved(`${side === 'receipt' ? 'Receipt' : 'Payment'} ₹${amt.toLocaleString('en-IN')} saved`);
        setAmount('');
        setNarration('');
        setVoucherNumber('');
      }
      await onSaved();
      const closeAfterRefresh = posted.current.andClose;
      posted.current = null;
      setRefreshPending(false);
      if (closeAfterRefresh) onClose();
    } catch (error) {
      setRefreshPending(!!posted.current);
      setError(
        posted.current
          ? 'Entry saved, but the book could not refresh. Retry refresh before posting another entry.'
          : error instanceof Error
            ? error.message
            : 'Failed to save entry',
      );
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  const close = () => {
    if (!pending.current) onClose();
  };
  const blocked = saving || loadingLedgers || !!ledgerError;
  return (
    <AppModal
      title={title}
      subtitle={`${fundLabel} — receipt (in) or payment (out). Save & next for rapid posting.`}
      onClose={close}
      closeDisabled={saving}
      size="lg"
      className="voucher-editor"
      footer={
        <div className="business-actions">
          <button type="button" disabled={saving} onClick={close}>
            Close
          </button>
          {refreshPending ? (
            <button type="button" disabled={blocked} onClick={() => void handleSave(false)}>
              {saving ? 'Refreshing…' : 'Retry refresh'}
            </button>
          ) : (
            <>
              <button type="button" disabled={blocked} onClick={() => void handleSave(true)}>
                Save & close
              </button>
              <button type="button" disabled={blocked} onClick={() => void handleSave(false)}>
                {saving ? 'Saving…' : 'Save & next'}
              </button>
            </>
          )}
        </div>
      }
    >
      <div className="report-body">
        {error && (
          <p role="alert" className="record-field-error">
            {error}
          </p>
        )}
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
        {lastSaved && !error && <p role="status">{lastSaved}</p>}
        {loadingLedgers && <p role="status">Loading ledgers…</p>}
        <fieldset disabled={saving || refreshPending} className="voucher-editor-fields">
          <div className="business-actions">
            <button type="button" aria-pressed={side === 'receipt'} onClick={() => setSide('receipt')}>
              Receipt (in)
            </button>
            <button type="button" aria-pressed={side === 'payment'} onClick={() => setSide('payment')}>
              Payment (out)
            </button>
          </div>
          <BooksVoucherEditor
            details={
              <div className="record-editor-grid">
                <label className="business-field">
                  <span>Date</span>
                  <input type="date" value={voucherDate} onChange={event => setVoucherDate(event.target.value)} />
                </label>
                <label className="business-field">
                  <span>Voucher no.</span>
                  <input
                    value={voucherNumber}
                    onChange={event => setVoucherNumber(event.target.value)}
                    placeholder="Optional"
                  />
                </label>
              </div>
            }
            items={
              <div className="record-editor-grid">
                <div className="business-field">
                  <span>{side === 'receipt' ? 'Received from' : 'Paid to'}</span>
                  <VoucherSelect
                    label={side === 'receipt' ? 'Received from' : 'Paid to'}
                    options={partyOptions}
                    value={partyLedgerId}
                    onChange={setPartyLedgerId}
                    disabled={blocked || refreshPending}
                    placeholder="Select party / ledger"
                  />
                </div>
                <label className="business-field">
                  <span>Amount</span>
                  <input
                    ref={amountRef}
                    type="number"
                    min="0"
                    step="0.01"
                    value={amount}
                    onChange={event => setAmount(event.target.value)}
                    onKeyDown={event => {
                      if (event.key === 'Enter' && !saving) {
                        event.preventDefault();
                        void handleSave(false);
                      }
                    }}
                    placeholder="0.00"
                  />
                </label>
                <label className="business-field">
                  <span>{kind === 'cash' ? 'Cash account' : 'Bank account'}</span>
                  <input value={fundLabel} disabled />
                </label>
              </div>
            }
            review={
              <label className="business-field">
                <span>Narration</span>
                <input value={narration} onChange={event => setNarration(event.target.value)} placeholder="Optional" />
              </label>
            }
          />
        </fieldset>
      </div>
    </AppModal>
  );
}
