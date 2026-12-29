import React from 'react';
import type { VerificationPanelProps } from '../../../packages/design/verification';
import { ReportLedger, ReportMetrics } from '../../../packages/design/reports';
import { formatDate } from '../../lib/utils';

const money = (value: number) => `₹${Number(value).toLocaleString('en-IN')}`;

export function VerificationSearch({
  query,
  onQueryChange,
  onVerifyBarcode,
  loading,
  showScan,
  onScan,
}: VerificationPanelProps) {
  return (
    <form
      className="verification-search business-sheet"
      onSubmit={event => {
        event.preventDefault();
        onVerifyBarcode(query);
      }}
    >
      <label className="business-field">
        <span>Search or enter barcode</span>
        <input
          value={query}
          onChange={event => onQueryChange(event.target.value)}
          autoComplete="off"
          placeholder="Product, party, customer or barcode"
        />
      </label>
      <div className="business-actions">
        <button type="submit" disabled={loading || !query.trim()}>
          Verify barcode
        </button>
        {showScan && (
          <button type="button" onClick={onScan}>
            Scan barcode
          </button>
        )}
      </div>
    </form>
  );
}

export function VerificationHits(props: VerificationPanelProps) {
  const data = props.searchResults;
  if (!data) return <p className="business-empty">Search to find products, people and documents.</p>;
  const count =
    data.products.length +
    data.customers.length +
    data.vendors.length +
    data.barcodes.length +
    (data.challans?.length || 0) +
    (data.staff?.length || 0);
  if (!count)
    return (
      <p className="business-empty" role="status">
        No search matches. Enter a full barcode to verify it.
      </p>
    );
  const action = (label: string, callback: () => void) => (
    <div className="business-actions">
      <button type="button" onClick={callback}>
        {label}
      </button>
    </div>
  );
  return (
    <div className="verification-hits">
      {!!data.barcodes.length && (
        <ReportLedger
          title="Barcodes"
          columns={[
            { key: 'name', label: 'Barcode' },
            { key: 'product', label: 'Product' },
            { key: 'status', label: 'Status' },
          ]}
          rows={data.barcodes.map(row => ({
            id: row.barcode,
            cells: {
              name: action(row.barcode, () => props.onVerifyBarcode(row.barcode)),
              product: row.productName,
              status: row.status,
            },
          }))}
        />
      )}
      {!!data.vendors.length && (
        <ReportLedger
          title={props.partyPlural}
          columns={[
            { key: 'name', label: props.partySingular },
            { key: 'contact', label: 'Contact' },
          ]}
          rows={data.vendors.map(row => ({
            id: row.id,
            cells: {
              name: action(row.name, () => props.onSelectVendor(row.id)),
              contact: row.contact || row.phone || '—',
            },
          }))}
        />
      )}
      {!!data.products.length && (
        <ReportLedger
          title="Products"
          columns={[
            { key: 'name', label: 'Product' },
            { key: 'price', label: 'Price', numeric: true },
            { key: 'stock', label: 'In stock', numeric: true },
          ]}
          rows={data.products.map(row => ({
            id: row.id,
            cells: { name: row.name, price: money(row.price), stock: row.stock },
          }))}
        />
      )}
      {!!data.customers.length && (
        <ReportLedger
          title="Customers"
          columns={[
            { key: 'name', label: 'Customer' },
            { key: 'contact', label: 'Contact' },
          ]}
          rows={data.customers.map(row => ({
            id: row.id,
            cells: { name: row.name, contact: row.phone || row.email || '—' },
          }))}
        />
      )}
      {!!data.challans?.length && (
        <ReportLedger
          title="Challans"
          columns={[
            { key: 'name', label: 'Challan' },
            { key: 'party', label: props.partySingular },
            { key: 'date', label: 'Date' },
            { key: 'units', label: 'Units', numeric: true },
          ]}
          rows={data.challans.map(row => ({
            id: row.batchId,
            cells: { name: row.batchId, party: row.vendorName, date: formatDate(row.date), units: row.units },
          }))}
        />
      )}
      {!!data.staff?.length && (
        <ReportLedger
          title="Staff"
          columns={[
            { key: 'name', label: 'Staff' },
            { key: 'paid', label: 'Total paid', numeric: true },
            { key: 'payments', label: 'Payments', numeric: true },
            { key: 'date', label: 'Last payment' },
          ]}
          rows={data.staff.map(row => ({
            id: row.name,
            cells: {
              name: action(row.name, () => props.onSelectStaff(row.name)),
              paid: money(row.totalPaid),
              payments: row.payments,
              date: row.lastPayment ? formatDate(row.lastPayment) : '—',
            },
          }))}
        />
      )}
    </div>
  );
}

export function VerificationDetail(props: VerificationPanelProps) {
  const { result, partyDetail, staffDetail } = props;
  if (props.notFound)
    return (
      <section className="business-empty" role="status">
        <h3>Product not found</h3>
        <p>No product found for “{props.query}”.</p>
      </section>
    );
  if (partyDetail)
    return (
      <div className="report-body">
        <header className="business-sheet accounts-register-controls">
          <div className="business-actions">
            <button type="button" onClick={props.onClearParty}>
              Back to results
            </button>
            <button type="button" onClick={props.onPrintParty}>
              Print / PDF
            </button>
          </div>
          <h2>{partyDetail.vendor?.name}</h2>
          <p>
            {[partyDetail.vendor?.phone, partyDetail.vendor?.email, partyDetail.vendor?.address]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </header>
        <ReportMetrics
          items={[
            { label: 'Billed', value: money(partyDetail.totalDistributedValue ?? 0) },
            { label: 'Paid', value: money(partyDetail.totalPaid ?? 0) },
            { label: 'Balance', value: money(partyDetail.balance ?? 0) },
          ]}
        />
        <ReportLedger
          title="Recent payments"
          columns={[
            { key: 'date', label: 'Date' },
            { key: 'method', label: 'Method' },
            { key: 'amount', label: 'Amount', numeric: true },
          ]}
          rows={(partyDetail.payments || []).slice(0, 8).map(row => ({
            id: row.id,
            cells: { date: formatDate(row.paymentDate), method: row.paymentMethod, amount: money(row.amount) },
          }))}
          empty="No payments recorded"
        />
        <ReportLedger
          title={`Recent ${props.distributionLabel.toLowerCase()}`}
          columns={[
            { key: 'product', label: 'Product' },
            { key: 'date', label: 'Date' },
            { key: 'quantity', label: 'Quantity', numeric: true },
            { key: 'total', label: 'Total', numeric: true },
          ]}
          rows={(partyDetail.distributions || []).slice(0, 8).map((row, index) => ({
            id: String(index),
            cells: {
              product: row.productName,
              date: formatDate(row.date),
              quantity: row.quantity,
              total: money(row.total),
            },
          }))}
          empty="No records to show"
        />
      </div>
    );
  if (staffDetail)
    return (
      <div className="report-body">
        <header className="business-sheet accounts-register-controls">
          <div className="business-actions">
            <button type="button" onClick={props.onClearStaff}>
              Back to results
            </button>
          </div>
          <h2>{staffDetail.name} — Payment history</h2>
        </header>
        <ReportMetrics
          items={[
            {
              label: 'Total paid',
              value: money(
                staffDetail.payments.reduce(
                  (sum, row) => sum + (['salary', 'bonus'].includes(row.paymentType) ? row.amount : 0),
                  0,
                ),
              ),
            },
            {
              label: 'Advance due',
              value: money(
                Math.max(
                  0,
                  staffDetail.payments.reduce(
                    (sum, row) =>
                      sum +
                      (row.paymentType === 'advance'
                        ? row.amount
                        : row.paymentType === 'advance_repay'
                          ? -row.amount
                          : 0),
                    0,
                  ),
                ),
              ),
            },
            { label: 'Payments', value: staffDetail.payments.length },
          ]}
        />
        <ReportLedger
          title="Payment history"
          columns={[
            { key: 'type', label: 'Type' },
            { key: 'date', label: 'Date' },
            { key: 'method', label: 'Method' },
            { key: 'notes', label: 'Notes' },
            { key: 'amount', label: 'Amount', numeric: true },
          ]}
          rows={staffDetail.payments.map(row => ({
            id: row.id,
            cells: {
              type:
                (
                  {
                    salary: 'Salary',
                    advance: 'Advance',
                    advance_repay: 'Repaid',
                    bonus: 'Bonus',
                    deduction: 'Deduction',
                  } as Record<string, string>
                )[row.paymentType] || row.paymentType,
              date: formatDate(row.paymentDate),
              method: row.paymentMethod,
              notes: row.notes || '—',
              amount: money(row.amount),
            },
          }))}
          empty="No payments recorded"
        />
      </div>
    );
  if (!result) return <p className="business-empty">Choose a barcode or party to inspect its history.</p>;
  return (
    <div className="report-body">
      <header className="business-sheet accounts-register-controls">
        <p className="verification-status">
          {result.currentStatus} · {result.barcode}
        </p>
        <h2>{result.product.name}</h2>
        {result.product.description && <p>{result.product.description}</p>}
      </header>
      <ReportMetrics
        items={[
          { label: 'Price', value: money(result.product.price) },
          ...(result.product.hsnCode ? [{ label: 'HSN code', value: result.product.hsnCode }] : []),
          ...(result.product.gstRate != null ? [{ label: 'GST rate', value: `${result.product.gstRate}%` }] : []),
          ...(result.features.warranty && result.product.warrantyApplicable
            ? [{ label: 'Warranty', value: `${result.product.warrantyMonths} months` }]
            : []),
        ]}
      />
      <section className="business-sheet accounts-register-controls">
        <h3>Product journey</h3>
        <ol className="verification-journey">
          <li>
            <h4>Added to inventory</h4>
            <p>{result.timeline.addedToInventory ? formatDate(result.timeline.addedToInventory) : 'N/A'}</p>
          </li>
          {result.distribution && (
            <li>
              <h4>
                {props.distributionLabel}
                {result.features.vendorPortal && result.distribution.vendorName
                  ? ` to ${result.distribution.vendorName}`
                  : ''}
              </h4>
              <p>{formatDate(result.distribution.date)}</p>
              <p>
                {result.distribution.netPrice != null && <>Price: {money(result.distribution.netPrice)} · </>}
                {!!result.distribution.discountPercent && <>Discount: {result.distribution.discountPercent}% · </>}
                {result.distribution.gstApplied && 'GST applied'}
              </p>
              {result.features.vendorPortal && result.distribution.vendorPhone && (
                <p>Phone: {result.distribution.vendorPhone}</p>
              )}
            </li>
          )}
          {result.sale && (
            <li>
              <h4>
                Sold{result.features.vendorPortal && result.sale.customerName ? ` to ${result.sale.customerName}` : ''}
              </h4>
              <p>{formatDate(result.sale.date)}</p>
              {result.sale.salePrice != null && <p>Sale price: {money(result.sale.salePrice)}</p>}
              {result.features.vendorPortal && result.sale.soldByVendor && <p>By: {result.sale.soldByVendor}</p>}
              {result.features.vendorPortal && result.sale.customerPhone && (
                <p>Customer phone: {result.sale.customerPhone}</p>
              )}
              {result.features.rewards && !!result.sale.rewardPointsEarned && (
                <p>+{result.sale.rewardPointsEarned} reward points</p>
              )}
            </li>
          )}
        </ol>
      </section>
      {result.features.warranty && result.warranty && (
        <section className="report-body" aria-label="Warranty">
          <h3>Warranty</h3>
          <ReportMetrics
            items={[
              { label: 'Status', value: result.warranty.status },
              { label: 'Activation', value: formatDate(result.warranty.activationDate) },
              { label: 'Expiry', value: formatDate(result.warranty.expiryDate) },
            ]}
          />
        </section>
      )}
      {result.features.replacement && !!result.replacements?.length && (
        <ReportLedger
          title="Replacement history"
          columns={[
            { key: 'old', label: 'Old barcode' },
            { key: 'new', label: 'New barcode' },
            { key: 'reason', label: 'Reason' },
            { key: 'status', label: 'Status' },
            { key: 'date', label: 'Date' },
          ]}
          rows={result.replacements.map((row, index) => ({
            id: String(index),
            cells: {
              old: row.oldBarcode,
              new: row.newBarcode,
              reason: row.reason || '—',
              status: row.status,
              date: formatDate(row.date),
            },
          }))}
        />
      )}
    </div>
  );
}
