import { useId } from 'react';
import type { Product, Vendor } from '../../../types';
import { AppModal } from '../../../components/ui/AppModal';

type Values = {
  name: string;
  productId: string;
  newItemName: string;
  vendorId: string;
  minQty: string;
  maxQty: string;
  price: string;
  validFrom: string;
  validTo: string;
};
export function PriceRuleEditorDialog(p: {
  editing: boolean;
  generic: boolean;
  serviceCatalogUx: boolean;
  partyLabel: string;
  partySingular: string;
  products: Product[];
  vendors: Vendor[];
  form: Values;
  onChange: (values: Values) => void;
  saving: boolean;
  onClose: () => void;
  onSave: () => void;
}) {
  const id = useId();
  const set = (key: keyof Values, value: string) => p.onChange({ ...p.form, [key]: value });
  const close = () => {
    if (!p.saving) p.onClose();
  };
  return (
    <AppModal
      title={
        p.editing ? 'Edit price rule' : p.generic ? 'Add catalog rate' : `Add ${p.partySingular.toLowerCase()} rate`
      }
      subtitle={
        p.editing
          ? 'Update quantity, price or validity for this rule.'
          : p.generic
            ? `Applies to all ${p.partyLabel.toLowerCase()} when no specific rule matches.`
            : `Overrides the catalog price for the selected ${p.partySingular.toLowerCase()}.`
      }
      size="lg"
      zIndex={100}
      className="record-editor"
      closeDisabled={p.saving}
      onClose={close}
      footer={
        <div className="business-actions record-editor-actions">
          <button type="button" disabled={p.saving} onClick={close}>
            Cancel
          </button>
          <button type="submit" form={id} className="business-primary" disabled={p.saving}>
            {p.saving ? 'Saving…' : 'Save rule'}
          </button>
        </div>
      }
    >
      <form
        id={id}
        onSubmit={event => {
          event.preventDefault();
          p.onSave();
        }}
      >
        <fieldset className="record-editor-grid" disabled={p.saving}>
          <div className="business-field record-editor-wide">
            <label htmlFor={`${id}-product`}>{p.serviceCatalogUx ? 'Item' : 'Product'}</label>
            {p.serviceCatalogUx && p.editing ? (
              <input
                id={`${id}-product`}
                value={p.form.newItemName}
                onChange={event => set('newItemName', event.target.value)}
              />
            ) : (
              <select
                id={`${id}-product`}
                required
                disabled={p.editing}
                value={p.form.productId}
                onChange={event => p.onChange({ ...p.form, productId: event.target.value, newItemName: '' })}
              >
                {p.serviceCatalogUx ? (
                  <option value="__new__">+ New item</option>
                ) : (
                  <option value="">Select product</option>
                )}
                {p.products.map(product => (
                  <option key={product.id} value={product.id}>
                    {product.name} (₹{Number(product.price).toLocaleString('en-IN')})
                  </option>
                ))}
              </select>
            )}
          </div>
          {p.serviceCatalogUx && !p.editing && p.form.productId === '__new__' && (
            <div className="business-field record-editor-wide">
              <label htmlFor={`${id}-item`}>New item name</label>
              <input
                id={`${id}-item`}
                required
                value={p.form.newItemName}
                onChange={event => set('newItemName', event.target.value)}
              />
            </div>
          )}
          {!p.generic && (
            <div className="business-field record-editor-wide">
              <label htmlFor={`${id}-party`}>{p.partySingular}</label>
              <select
                id={`${id}-party`}
                required
                disabled={p.editing}
                value={p.form.vendorId}
                onChange={event => set('vendorId', event.target.value)}
              >
                <option value="">Select {p.partySingular.toLowerCase()}</option>
                {p.vendors.map(vendor => (
                  <option key={vendor.id} value={vendor.id}>
                    {vendor.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="business-field">
            <label htmlFor={`${id}-min`}>Minimum quantity</label>
            <input
              id={`${id}-min`}
              inputMode="numeric"
              value={p.form.minQty}
              onChange={event => set('minQty', event.target.value.replace(/[^0-9]/g, ''))}
              placeholder="1"
            />
          </div>
          <div className="business-field">
            <label htmlFor={`${id}-max`}>Maximum quantity</label>
            <input
              id={`${id}-max`}
              inputMode="numeric"
              value={p.form.maxQty}
              onChange={event => set('maxQty', event.target.value.replace(/[^0-9]/g, ''))}
              aria-describedby={`${id}-max-hint`}
            />
            <p id={`${id}-max-hint`} className="record-field-hint">
              Leave empty for unlimited quantity.
            </p>
          </div>
          <div className="business-field record-editor-wide">
            <label htmlFor={`${id}-price`}>Price (₹)</label>
            <input
              id={`${id}-price`}
              required
              inputMode="decimal"
              value={p.form.price}
              onChange={event => set('price', event.target.value.replace(/[^0-9.]/g, ''))}
            />
          </div>
          <div className="business-field">
            <label htmlFor={`${id}-from`}>Valid from</label>
            <input
              id={`${id}-from`}
              type="date"
              value={p.form.validFrom}
              onChange={event => set('validFrom', event.target.value)}
            />
          </div>
          <div className="business-field">
            <label htmlFor={`${id}-to`}>Valid to</label>
            <input
              id={`${id}-to`}
              type="date"
              value={p.form.validTo}
              onChange={event => set('validTo', event.target.value)}
            />
          </div>
          <div className="business-field record-editor-wide">
            <label htmlFor={`${id}-name`}>Rule name (optional)</label>
            <input
              id={`${id}-name`}
              value={p.form.name}
              onChange={event => set('name', event.target.value)}
              placeholder="e.g. Bulk discount"
            />
          </div>
        </fieldset>
      </form>
    </AppModal>
  );
}
