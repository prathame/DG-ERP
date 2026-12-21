import { useId, useState, type ReactNode } from 'react';

export type PurchaseDetailItem = { id: string; name: string; quantity: number; costPrice: number; withGst: boolean };
export type PurchaseDetailProps = {
  supplierName: string;
  invoiceNumber: string;
  purchaseDate: string;
  isRcm: boolean;
  paid: boolean;
  quantity: number;
  billValue: number;
  amountPaid: number;
  balanceRemaining: number;
  items: PurchaseDetailItem[];
  actions: ReactNode;
  onBack: () => void;
};
const money = (value: number) => `₹${value.toLocaleString('en-IN')}`;
export function PurchaseDetailHeader(p: PurchaseDetailProps) {
  return (
    <header className="business-page-header">
      <div>
        <div className="business-actions">
          <button type="button" onClick={p.onBack}>
            Back to purchases
          </button>
        </div>
        <p className="business-eyebrow">Purchase bill · {p.purchaseDate}</p>
        <h2>{p.supplierName}</h2>
        <p>
          {p.invoiceNumber || 'Purchase record'} · {p.paid ? 'Paid' : 'Unpaid'}
          {p.isRcm ? ' · Reverse charge (RCM)' : ''}
        </p>
      </div>
    </header>
  );
}
export function PurchaseDetailSummary(p: PurchaseDetailProps) {
  return (
    <dl className="record-summary purchase-detail-summary">
      <div>
        <dt>Bill value</dt>
        <dd>{money(p.billValue)}</dd>
      </div>
      <div>
        <dt>Amount paid</dt>
        <dd>{money(p.amountPaid)}</dd>
      </div>
      <div>
        <dt>Balance remaining</dt>
        <dd>{money(p.balanceRemaining)}</dd>
      </div>
      <div>
        <dt>Purchased units</dt>
        <dd>{p.quantity.toLocaleString('en-IN')}</dd>
      </div>
    </dl>
  );
}
export function PurchaseDetailProducts({ items, cards = false }: { items: PurchaseDetailItem[]; cards?: boolean }) {
  const [search, setSearch] = useState('');
  const id = useId();
  const rows = items.filter(item => item.name.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <section className="purchase-detail-products" aria-label="Purchased products">
      <div className="business-field">
        <label htmlFor={id}>Search purchased products</label>
        <input
          id={id}
          type="search"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Product name"
        />
      </div>
      <p className="record-field-hint" role="status">
        {rows.length} of {items.length} product lines · Totals cover the whole bill.
      </p>
      {!rows.length ? (
        <p className="business-empty">{items.length ? 'No matching products.' : 'No products on this purchase.'}</p>
      ) : cards ? (
        <ul className="purchase-product-cards">
          {rows.map(item => (
            <li key={item.id}>
              <h3>{item.name}</h3>
              <dl className="record-summary">
                <div>
                  <dt>Quantity</dt>
                  <dd>{item.quantity} units</dd>
                </div>
                <div>
                  <dt>Unit cost</dt>
                  <dd>{money(item.costPrice)}</dd>
                </div>
                <div>
                  <dt>GST</dt>
                  <dd>{item.withGst ? 'Applicable' : 'Not applied'}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      ) : (
        <div className="purchase-product-table" tabIndex={0} role="region" aria-label="Purchased products table">
          <table>
            <caption className="sr-only">Products on this purchase bill</caption>
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col">Quantity</th>
                <th scope="col">Unit cost</th>
                <th scope="col">GST</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(item => (
                <tr key={item.id}>
                  <th scope="row">{item.name}</th>
                  <td>{item.quantity}</td>
                  <td>{money(item.costPrice)}</td>
                  <td>{item.withGst ? 'Applicable' : 'Not applied'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
