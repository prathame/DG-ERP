import { useId } from 'react';
type Row = { productId: string; quantity: number; customPrice: string; discount: number; withGst: boolean };
export function MobileOrderItems(p: {
  rows: Row[];
  products: { id: string; name: string; price: number }[];
  onChange: (index: number, patch: Partial<Row>) => void;
  onRemove: (index: number) => void;
  onAdd: () => void;
}) {
  const id = useId();
  return (
    <div className="mobile-order-items">
      {p.rows.map((row, index) => (
        <section className="business-sheet mobile-order-item" key={index} aria-label={`Order line ${index + 1}`}>
          <h3>Item {index + 1}</h3>
          <div className="business-field">
            <label htmlFor={`${id}-${index}-product`}>Product</label>
            <select
              id={`${id}-${index}-product`}
              value={row.productId}
              onChange={event => p.onChange(index, { productId: event.target.value })}
            >
              <option value="">Select product</option>
              {p.products.map(product => (
                <option key={product.id} value={product.id}>
                  {product.name} (₹{Number(product.price).toLocaleString('en-IN')})
                </option>
              ))}
            </select>
          </div>
          <div className="record-editor-grid">
            <div className="business-field">
              <label htmlFor={`${id}-${index}-qty`}>Quantity</label>
              <input
                id={`${id}-${index}-qty`}
                inputMode="numeric"
                value={row.quantity || ''}
                onChange={event => {
                  const value = event.target.value.replace(/[^0-9]/g, '');
                  p.onChange(index, { quantity: value ? parseInt(value) : 0 });
                }}
              />
            </div>
            <div className="business-field">
              <label htmlFor={`${id}-${index}-price`}>Unit price (₹)</label>
              <input
                id={`${id}-${index}-price`}
                inputMode="decimal"
                value={row.customPrice}
                placeholder={p.products.find(product => product.id === row.productId)?.price?.toString() || '—'}
                onChange={event => p.onChange(index, { customPrice: event.target.value.replace(/[^0-9.]/g, '') })}
              />
            </div>
            <div className="business-field">
              <label htmlFor={`${id}-${index}-discount`}>Discount (%)</label>
              <input
                id={`${id}-${index}-discount`}
                inputMode="decimal"
                value={row.discount || ''}
                onChange={event => {
                  const value = event.target.value.replace(/[^0-9.]/g, '');
                  p.onChange(index, { discount: value ? parseFloat(value) : 0 });
                }}
              />
            </div>
            <label className="order-gst-field">
              <input
                type="checkbox"
                checked={row.withGst}
                onChange={event => p.onChange(index, { withGst: event.target.checked })}
              />
              Apply GST
            </label>
          </div>
          {p.rows.length > 1 && (
            <div className="business-actions">
              <button type="button" onClick={() => p.onRemove(index)} aria-label={`Remove line ${index + 1}`}>
                Remove item
              </button>
            </div>
          )}
        </section>
      ))}
      <div className="business-actions">
        <button type="button" onClick={p.onAdd}>
          Add product
        </button>
      </div>
    </div>
  );
}
