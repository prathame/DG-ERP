import { skuLabel, pricePair } from '../../../../packages/design/inventory';
import { packUnitWord, stockUnitLabel } from '../../../../shared/qtyStock';
import { ArrowDown, ArrowUp, Plus, Search } from 'lucide-react';
import type { InventoryPanelProps } from '../../../../packages/design/inventory';
import { ColumnPickerButton } from '../../../../src/components/ui/ColumnPicker';
import { TableSkeleton } from '../../../../src/components/ui';
import { ProductThumb } from '../../../../src/features/inventory/ProductThumb';

const money = (value: number) => `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** Browser catalog: a spacious searchable ledger with explicit row actions. */
export function WebInventoryPanel(p: InventoryPanelProps) {
  const products = p.products.filter(product => {
    const stock = product.remainingInventory ?? product.stock ?? 0;
    return (
      !p.inventoryTrackingEnabled ||
      p.stockFilter === 'all' ||
      (p.stockFilter === 'out' ? stock <= 0 : stock > 0 && stock < 10)
    );
  });
  const sort = (key: 'name' | 'price' | 'stock', label: string) => (
    <button type="button" onClick={() => p.onToggleSort(key)} className="catalog-sort">
      {label}
      {p.sortBy === key && (p.sortOrder === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />)}
    </button>
  );
  const actions = (product: InventoryPanelProps['products'][number]) => (
    <div className="catalog-row-actions">
      {p.barcodeSystemEnabled && (
        <button type="button" onClick={() => p.onBarcodeDetails(product)}>
          Barcodes
        </button>
      )}
      {p.canEdit && (
        <>
          {p.inventoryTrackingEnabled && (
            <button type="button" onClick={() => p.onAddStock(product)}>
              Add stock
            </button>
          )}
          <button type="button" onClick={() => p.onEdit(product)}>
            Edit<span className="sr-only"> {product.name}</span>
          </button>
          <button type="button" onClick={() => p.onDelete(product)}>
            Delete<span className="sr-only"> {product.name}</span>
          </button>
        </>
      )}
    </div>
  );
  return (
    <section className="web-catalog business-screen" aria-label={p.title}>
      <header className="business-heading">
        <div>
          <p className="business-eyebrow">Products & stock</p>
          <h2>{p.title}</h2>
          <p>Find products, review availability and maintain your catalog.</p>
        </div>
        {p.canEdit && (
          <button type="button" className="business-primary" onClick={p.onAddProduct}>
            <Plus size={17} /> Add Product
          </button>
        )}
      </header>
      <div className="catalog-toolbar">
        <label className="business-search">
          <Search size={18} aria-hidden="true" />
          <span className="sr-only">Search products</span>
          <input
            value={p.barcodeSearch}
            onChange={e => p.onBarcodeSearch(e.target.value)}
            placeholder={p.barcodeSystemEnabled ? 'Search product or barcode' : 'Search products'}
          />
        </label>
        {p.inventoryTrackingEnabled && (
          <label className="business-filter">
            Availability
            <select
              value={p.stockFilter}
              onChange={e => p.onStockFilter(e.target.value as InventoryPanelProps['stockFilter'])}
            >
              <option value="all">All stock</option>
              <option value="low">Low stock</option>
              <option value="out">Out of stock</option>
            </select>
          </label>
        )}
        <ColumnPickerButton columns={p.invCols} visible={p.colVisible} onToggle={p.colToggle} />
        <details className="catalog-tools">
          <summary>Catalog tools</summary>
          <div>
            <button type="button" disabled={!p.products.length} onClick={p.onExport}>
              Export CSV
            </button>
            {p.canEdit && (
              <>
                <button type="button" onClick={p.onImportCsv}>
                  Import CSV
                </button>
                {p.metalMode && p.barcodeSystemEnabled && (
                  <button type="button" onClick={p.onMetalIntake}>
                    Metal intake
                  </button>
                )}
                <button type="button" disabled={!p.products.length} onClick={p.onDeleteAll}>
                  Delete all products…
                </button>
              </>
            )}
          </div>
        </details>
      </div>
      <p className="business-result-count" role="status">
        {p.loading ? 'Loading products…' : `${products.length} products shown`}
      </p>
      <div className="business-sheet">
        {p.loading ? (
          <TableSkeleton />
        ) : products.length === 0 ? (
          <div className="business-empty">
            <h3>No products to show</h3>
            <p>Try another search or availability filter, or add your first product.</p>
          </div>
        ) : (
          <>
            <div className="catalog-table-scroll" tabIndex={0} aria-label="Product inventory table">
              <table>
                <thead>
                  <tr>
                    <th
                      scope="col"
                      aria-sort={p.sortBy === 'name' ? (p.sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                    >
                      {sort('name', 'Product')}
                    </th>
                    {p.colShow('price') && (
                      <th
                        scope="col"
                        aria-sort={p.sortBy === 'price' ? (p.sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                      >
                        {sort('price', 'Price')}
                      </th>
                    )}
                    {p.inventoryTrackingEnabled && (
                      <>
                        {p.colShow('total') && <th scope="col">Total stock</th>}
                        {p.colShow('admin') && (
                          <th
                            scope="col"
                            aria-sort={
                              p.sortBy === 'stock' ? (p.sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'
                            }
                          >
                            {sort('stock', 'Available')}
                          </th>
                        )}
                        {p.colShow('vendors') && <th scope="col">With vendors</th>}
                        {p.colShow('sold') && <th scope="col">Sold</th>}
                      </>
                    )}
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map(product => {
                    const available = product.remainingInventory ?? product.stock ?? 0;
                    const total = product.totalInventory ?? product.stock ?? 0;
                    const packSize = product.packSize || 1;
                    const packed = packSize > 1;
                    const boxes = product.barcodeUnitType === 'box';
                    const availableCount = packed && !boxes ? Math.floor(available / packSize) : available;
                    const totalCount = packed && !boxes ? Math.floor(total / packSize) : total;
                    const unit = (count: number) =>
                      packed ? packUnitWord(product.packName || 'Box', count !== 1) : stockUnitLabel(product.packName);
                    const prices = pricePair(product);
                    const barcode = skuLabel(product);
                    return (
                      <tr key={product.id}>
                        <th scope="row">
                          <div className="catalog-product">
                            <ProductThumb name={product.name} src={product.imageBase64} />
                            <div>
                              <strong>{product.name}</strong>
                              {barcode && <small>{barcode}</small>}
                            </div>
                          </div>
                        </th>
                        {p.colShow('price') && (
                          <td>
                            <strong>{money(prices.primary)}</strong>
                            <small>
                              {money(prices.secondary)} ({prices.secondaryLabel})
                            </small>
                            {packed && <small>per {product.packName || 'Box'}</small>}
                            <button
                              type="button"
                              className="catalog-tax"
                              disabled={!p.canEdit}
                              onClick={() => p.onToggleGst(product)}
                              aria-label={`Change tax inclusion for ${product.name}`}
                            >
                              {product.priceIncludesGst ? 'Includes GST' : 'Excludes GST'}
                            </button>
                          </td>
                        )}
                        {p.inventoryTrackingEnabled && (
                          <>
                            {p.colShow('total') && (
                              <td>
                                {totalCount} {unit(totalCount)}
                              </td>
                            )}
                            {p.colShow('admin') && (
                              <td>
                                <strong>
                                  {availableCount} {unit(availableCount)}
                                </strong>
                                {available <= 0 ? (
                                  <small>Out of stock</small>
                                ) : available < 10 ? (
                                  <small>Low stock</small>
                                ) : null}
                              </td>
                            )}
                            {p.colShow('vendors') && <td>{product.withVendors ?? 0}</td>}
                            {p.colShow('sold') && <td>{product.soldCount ?? 0}</td>}
                          </>
                        )}
                        <td>{actions(product)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
