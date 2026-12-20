import { useRef } from 'react';
import { ArrowLeft, Download, Printer, Plus, MessageCircle } from 'lucide-react';
import {
  isEmptyVendorFinanceRow,
  type VendorFinancePanelProps,
  type ReminderDue,
} from '../../../../packages/design/vendorFinance';
import { canSendPaymentReminder } from '../../../../src/lib/paymentReminders';
import { formatDate } from '../../../../src/lib/utils';
import { LoadingSpinner } from '../../../../src/components/ui';

const money = (n: number) => `₹${Math.abs(n).toLocaleString('en-IN')}`;
const balance = (n: number) => (n < 0 ? `${money(n)} credit` : n === 0 ? 'Paid' : `${money(n)} due`);

/** Browser ledger and full-page statement; mutations stay in the shared controller. */
export function WebVendorFinance(p: VendorFinancePanelProps) {
  const file = useRef<HTMLInputElement>(null);
  const rows = p.summaryData.filter(
    v =>
      !isEmptyVendorFinanceRow(v) &&
      (p.paymentFilter === 'paid' ? v.balance <= 0 : v.balance > 0) &&
      v.vendorName.toLowerCase().includes(p.finSearch.toLowerCase()),
  );
  const detail = p.detail?.vendor.id === p.selectedVendorId ? p.detail : null;
  const remind = (v: ReminderDue) => {
    const gate = canSendPaymentReminder({
      settings: p.reminderSettings,
      balance: v.balance,
      phone: v.vendorPhone,
      lastSent: v.lastSent,
    });
    return (
      <button
        type="button"
        onClick={() => p.onSendReminder(v)}
        disabled={!gate.ok}
        title={gate.reason}
        aria-label={`Remind ${v.vendorName}`}
      >
        <MessageCircle size={15} />
        Remind
      </button>
    );
  };
  const summary = (distributed: number, paid: number, outstanding: number) => (
    <dl className="finance-summary business-sheet">
      <div>
        <dt>Distributed</dt>
        <dd>{money(distributed)}</dd>
      </div>
      <div>
        <dt>Received</dt>
        <dd>{money(paid)}</dd>
      </div>
      <div>
        <dt>{outstanding < 0 ? 'Credit balance' : 'Outstanding'}</dt>
        <dd>
          {money(outstanding)}
          {outstanding < 0 ? ' credit' : ''}
        </dd>
      </div>
    </dl>
  );
  if (p.selectedVendorId || p.isVendor)
    return (
      <div className="web-finance-workspace">
        {!p.isVendor && (
          <div className="business-actions">
            <button type="button" onClick={p.onClearSelection}>
              <ArrowLeft size={16} />
              All vendors
            </button>
          </div>
        )}
        {!detail ? (
          <div className="business-sheet business-empty" role="status">
            {p.loading || p.detailLoading ? (
              <>
                <LoadingSpinner />
                <p>Loading vendor statement…</p>
              </>
            ) : (
              <>
                <h3>Vendor details are unavailable</h3>
                <p>Return to the list and select the vendor again to retry.</p>
              </>
            )}
          </div>
        ) : (
          <>
            <header className="business-page-header">
              <div>
                <p className="business-eyebrow">Vendor statement</p>
                <h2>{p.isVendor ? 'My finance' : detail.vendor.name}</h2>
                <p>
                  {[detail.vendor.phone, detail.vendor.email, detail.vendor.contactPerson]
                    .filter(Boolean)
                    .join(' · ') || 'Distributions and payment history'}
                </p>
                {detail.vendor.address && <p>{detail.vendor.address}</p>}
              </div>
              <div className="business-actions">
                <button type="button" onClick={p.onPrintStatement}>
                  <Printer size={16} />
                  Print statement
                </button>
                {p.isAdmin && (
                  <button type="button" className="business-primary" onClick={p.onOpenPayment}>
                    <Plus size={16} />
                    Record payment
                  </button>
                )}
                {!p.isVendor &&
                  p.reminderSettings.enabled &&
                  detail.balance > 0 &&
                  remind({
                    vendorId: detail.vendor.id,
                    vendorName: detail.vendor.name,
                    vendorPhone: detail.vendor.phone || '',
                    balance: detail.balance,
                    lastSent: detail.reminder?.lastSent,
                  })}
              </div>
            </header>
            {summary(detail.totalDistributedValue, detail.totalPaid, detail.balance)}
            <section className="business-sheet web-invoice-ledger">
              <div className="finance-section-title">
                <h3>Payment history</h3>
                <span>{detail.payments.length} payments</span>
              </div>
              <div className="document-ledger-scroll" tabIndex={0} aria-label="Payment history table">
                <table>
                  <thead>
                    <tr>
                      {['Date', 'Method', 'Reference / notes', 'Amount'].map(t => (
                        <th key={t} scope="col">
                          {t}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {detail.payments.map(payment => (
                      <tr key={payment.id}>
                        <td>{formatDate(payment.paymentDate)}</td>
                        <td>{payment.paymentMethod}</td>
                        <td>
                          {payment.referenceNumber || '—'}
                          {payment.notes && <small>{payment.notes}</small>}
                        </td>
                        <td className="document-money">{money(payment.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!detail.payments.length && <p className="business-empty">No payments recorded yet.</p>}
            </section>
            <section className="business-sheet web-invoice-ledger">
              <div className="finance-section-title">
                <h3>Distributions</h3>
                <span>{detail.distributions.length} entries</span>
              </div>
              <div className="document-ledger-scroll" tabIndex={0} aria-label="Distributions table">
                <table>
                  <thead>
                    <tr>
                      {['Date', 'Product', 'Quantity', 'Unit price', 'Total'].map(t => (
                        <th key={t} scope="col">
                          {t}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {detail.distributions.map((d, i) => (
                      <tr key={i}>
                        <td>{formatDate(d.date)}</td>
                        <th scope="row">{d.productName}</th>
                        <td>{d.quantity}</td>
                        <td className="document-money">{money(d.unitPrice)}</td>
                        <td className="document-money">{money(d.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!detail.distributions.length && <p className="business-empty">No distributions recorded.</p>}
            </section>
          </>
        )}
      </div>
    );
  return (
    <div className="web-finance-workspace">
      <header className="business-page-header">
        <div>
          <p className="business-eyebrow">Collections</p>
          <h2>Vendor finance</h2>
          <p>Review balances, reconcile payments and follow up on outstanding amounts.</p>
        </div>
        <div className="business-actions">
          <input
            ref={file}
            type="file"
            accept=".csv,.xls,.xlsx"
            hidden
            aria-label="Bank statement file"
            onChange={e => {
              const selected = e.target.files?.[0];
              e.target.value = '';
              if (selected) p.onBankFile(selected);
            }}
          />
          <button type="button" onClick={() => file.current?.click()}>
            <Download size={16} />
            Import bank statement
          </button>
          {p.onRemindAll && (
            <button type="button" onClick={p.onRemindAll}>
              <MessageCircle size={16} />
              Remind all ({p.remindAllCount})
            </button>
          )}
        </div>
      </header>
      {summary(p.totalDistributed, p.totalReceived, p.totalOutstanding)}
      {!!p.remindersDue.length && (
        <details className="business-sheet finance-reminders">
          <summary>
            Reminders due <span>{p.remindersDue.length}</span>
          </summary>
          <div>
            {p.remindersDue.map(v => (
              <div className="finance-reminder-row" key={v.vendorId}>
                <span>
                  {v.vendorName}
                  <small>{balance(v.balance)}</small>
                </span>
                <div className="business-actions">{remind(v)}</div>
              </div>
            ))}
          </div>
        </details>
      )}
      <section className="business-sheet web-invoice-ledger" aria-label="Vendor balances" aria-busy={p.loading}>
        <div className="finance-ledger-toolbar">
          <div className="business-actions" role="group" aria-label="Balance filter">
            {(['unpaid', 'paid'] as const).map(tab => (
              <button
                type="button"
                key={tab}
                aria-pressed={p.paymentFilter === tab}
                onClick={() => p.onPaymentFilter(tab)}
              >
                {tab === 'unpaid' ? 'Outstanding' : 'Settled / credit'}
              </button>
            ))}
          </div>
          <label className="business-field">
            <span>Search vendors</span>
            <input
              type="search"
              value={p.finSearch}
              onChange={e => p.onFinSearch(e.target.value)}
              placeholder="Vendor name…"
            />
          </label>
        </div>
        {p.loading && !p.summaryData.length ? (
          <div className="business-empty" role="status">
            <LoadingSpinner />
          </div>
        ) : !rows.length ? (
          <div className="business-empty" role="status">
            <h3>
              {p.finSearch
                ? 'No matching vendors'
                : p.paymentFilter === 'paid'
                  ? 'No settled balances'
                  : 'No outstanding balances'}
            </h3>
            <p>Change the search or balance filter to see other vendors.</p>
          </div>
        ) : (
          <div className="document-ledger-scroll" tabIndex={0} aria-label="Vendor balance table">
            <table>
              <thead>
                <tr>
                  {['Vendor', 'Distributed', 'Received', 'Balance', 'Actions'].map(t => (
                    <th key={t} scope="col">
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(v => (
                  <tr key={v.vendorId}>
                    <th scope="row">
                      <button
                        type="button"
                        className="document-ledger-open"
                        onClick={() => p.onSelectVendor(v.vendorId)}
                      >
                        <strong>{v.vendorName}</strong>
                      </button>
                      <small>
                        {v.unitsDistributed} units · {v.vendorPhone || 'No phone number'}
                      </small>
                    </th>
                    <td className="document-money">{money(v.totalDistributedValue)}</td>
                    <td className="document-money">{money(v.totalPaid)}</td>
                    <td className="document-money">{balance(v.balance)}</td>
                    <td>
                      <div className="business-actions">
                        {p.isAdmin && (
                          <button
                            type="button"
                            onClick={() => p.onPayVendor(v.vendorId)}
                            aria-label={`Record payment for ${v.vendorName}`}
                          >
                            <Plus size={15} />
                            Pay
                          </button>
                        )}
                        {p.reminderSettings.enabled &&
                          v.balance > 0 &&
                          remind({ ...v, lastSent: v.reminder?.lastSent })}
                        <button
                          type="button"
                          onClick={() => p.onOpenReminderModal(v)}
                          aria-label={`Reminder schedule for ${v.vendorName}`}
                        >
                          {v.reminder.enabled ? `Every ${v.reminder.days} days` : 'Reminders off'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
