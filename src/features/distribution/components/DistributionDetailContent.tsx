import { useState, type ComponentType } from 'react';
import { FileText, MessageCircle, Pencil, Plus, ScanLine } from 'lucide-react';
import {
  batchDocMeta,
  dispatchLabel,
  type VendorSummaryProps,
  type BatchDetailProps,
  type ProductBarcodeProps,
} from '../../../../packages/design/distributionDetails';
import type { RecordDirectoryProps } from '../../../../packages/design/recordDirectory';
type DirectoryLayout = { Directory: ComponentType<RecordDirectoryProps> };
import { formatDate } from '../../../lib/utils';
import { isBillFullyPaid } from '../../../components/ui';
const money = (value: number) => `₹${Number(value).toLocaleString('en-IN')}`;
export function VendorSummaryContent(p: VendorSummaryProps & DirectoryLayout) {
  const Directory = p.Directory;
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const rows = p.batches
    .map(batch => {
      const doc = batchDocMeta(batch);
      return {
        id: batch.batchId,
        name: doc.docNo || batch.batchId,
        fields: {
          date: formatDate(batch.distributionDate),
          kind: doc.label,
          quantity: batch.total,
          value: money(batch.billValue),
          paid: money(batch.amountPaid),
          balance: money(batch.balanceRemaining),
          status: isBillFullyPaid(batch.billValue, batch.balanceRemaining) ? 'Paid' : 'Unpaid',
          dispatch: dispatchLabel(batch.dispatchStatus || ''),
        },
        actions: [{ label: 'View batch', icon: FileText, onClick: () => p.onSelectBatch(batch.batchId) }],
      };
    })
    .filter(row => [row.name, ...Object.values(row.fields)].join(' ').toLowerCase().includes(query));
  return (
    <Directory
      title={p.vendorName}
      nameLabel="Document"
      subtitle="Distribution history and outstanding balances."
      backLabel="Back to distribution"
      onBack={p.onBack}
      search={search}
      onSearch={setSearch}
      searchLabel="Search batches"
      loading={false}
      emptyTitle="No matching batches"
      rows={rows}
      columns={[
        { key: 'date', label: 'Date' },
        { key: 'kind', label: 'Document type' },
        { key: 'quantity', label: 'Quantity' },
        { key: 'value', label: 'Value' },
        { key: 'paid', label: 'Paid' },
        { key: 'balance', label: 'Balance' },
        { key: 'status', label: 'Payment' },
        { key: 'dispatch', label: 'Dispatch' },
      ]}
      filters={
        <dl className="business-sheet record-summary">
          <div>
            <dt>Distributed</dt>
            <dd>{p.stats?.distributed ?? 0}</dd>
          </div>
          <div>
            <dt>Sold</dt>
            <dd>{p.stats?.sold ?? 0}</dd>
          </div>
          <div>
            <dt>With vendor</dt>
            <dd>{p.stats?.availableWithVendor ?? 0}</dd>
          </div>
          <div>
            <dt>Outstanding</dt>
            <dd>{money(p.outstanding)}</dd>
          </div>
          {p.vendorPhone && (
            <div>
              <dt>Phone</dt>
              <dd>{p.vendorPhone}</dd>
            </div>
          )}
          {p.vendorAddress && (
            <div>
              <dt>Address</dt>
              <dd>{p.vendorAddress}</dd>
            </div>
          )}
        </dl>
      }
      tools={
        <>
          {p.canCreate && p.onCreate && (
            <button type="button" className="business-primary" onClick={p.onCreate}>
              <Plus size={16} />
              New distribution
            </button>
          )}
          {p.remind?.show && (
            <button type="button" disabled={p.remind.disabled} title={p.remind.title} onClick={p.remind.onClick}>
              <MessageCircle size={16} />
              Remind payment{p.remind.balance > 0 ? ` · ${money(p.remind.balance)}` : ''}
            </button>
          )}
        </>
      }
    />
  );
}
export function BatchDetailContent(p: BatchDetailProps & DirectoryLayout) {
  const Directory = p.Directory;
  const [search, setSearch] = useState('');
  return (
    <Directory
      title={p.docNo || 'Distribution batch'}
      nameLabel="Product"
      subtitle={`${p.vendorName} · ${p.dateLabel} · ${p.docLabel || 'Distribution'} · ${dispatchLabel(p.dispatchStatus)}`}
      onBack={p.onBack}
      backLabel="Back to batches"
      search={search}
      onSearch={setSearch}
      searchLabel="Search products"
      loading={false}
      emptyTitle={p.useHalfTabs && !p.halfHasLines ? 'No products in this document half' : 'No matching products'}
      rows={(!p.useHalfTabs || p.halfHasLines ? p.products : [])
        .filter(product => product.productName.toLowerCase().includes(search.trim().toLowerCase()))
        .map(product => ({
          id: product.productId,
          name: product.productName,
          fields: {
            quantity: product.total,
            sold: product.sold,
            replaced: product.replaced,
            damaged: product.damaged,
            available: product.withVendor,
          },
          actions: [{ label: 'View barcodes', icon: ScanLine, onClick: () => p.onSelectProduct(product.productId) }],
        }))}
      columns={[
        { key: 'quantity', label: 'Units' },
        { key: 'sold', label: 'Sold' },
        { key: 'replaced', label: 'Replaced' },
        { key: 'damaged', label: 'Damaged' },
        { key: 'available', label: 'With vendor' },
      ]}
      tools={p.headerActions}
      filters={
        <>
          {p.useHalfTabs && (
            <div className="business-actions record-scope-tabs" role="group" aria-label="Document half">
              <button
                type="button"
                aria-pressed={p.deliveryHalf === 'gst'}
                className={p.deliveryHalf === 'gst' ? 'business-primary' : ''}
                onClick={() => p.onHalfChange('gst')}
              >
                GST · Tax invoice ({p.batchGstUnits})
              </button>
              <button
                type="button"
                aria-pressed={p.deliveryHalf === 'bos'}
                className={p.deliveryHalf === 'bos' ? 'business-primary' : ''}
                onClick={() => p.onHalfChange('bos')}
              >
                Non-GST · Bill of supply ({p.batchNonGstUnits})
              </button>
            </div>
          )}
          <dl className="business-sheet record-summary">
            <div>
              <dt>Units in view</dt>
              <dd>{p.halfUnits}</dd>
            </div>
            <div>
              <dt>Sold in view</dt>
              <dd>{p.halfSold}</dd>
            </div>
            <div>
              <dt>{p.useHalfTabs ? p.halfTotalLabel : 'Document total'}</dt>
              <dd>{!p.useHalfTabs || p.halfHasLines ? money(p.totalAmount) : 'No lines'}</dd>
            </div>
            <div>
              <dt>Delivery total</dt>
              <dd>{money(p.deliveryTotal)}</dd>
            </div>
            <div>
              <dt>Paid</dt>
              <dd>{money(p.amountPaid)}</dd>
            </div>
            <div>
              <dt>Balance</dt>
              <dd>
                {money(p.balanceDue)}
                {p.fullyPaid ? ' · Paid' : ''}
              </dd>
            </div>
          </dl>
          {p.dispatchToolbar && (
            <section className="business-sheet distribution-batch-actions" aria-label="Dispatch and compliance actions">
              <h3>Dispatch and compliance</h3>
              <div className="business-actions">{p.dispatchToolbar}</div>
            </section>
          )}
        </>
      }
    />
  );
}
export function ProductBarcodesContent(p: ProductBarcodeProps & DirectoryLayout) {
  const Directory = p.Directory;
  const [search, setSearch] = useState('');
  return (
    <Directory
      title={p.productName}
      nameLabel="Barcode"
      subtitle="Track each unit in this distribution batch."
      backLabel="Back to products"
      onBack={p.onBack}
      search={search}
      onSearch={setSearch}
      searchLabel="Search barcode or status"
      loading={false}
      emptyTitle="No matching units"
      rows={p.units
        .filter(unit => `${unit.barcode} ${unit.status}`.toLowerCase().includes(search.trim().toLowerCase()))
        .map(unit => ({ id: unit.id, name: unit.barcode, fields: { status: unit.status }, actions: [] }))}
      columns={[{ key: 'status', label: 'Status' }]}
      filters={
        <dl className="business-sheet record-summary">
          <div>
            <dt>Total units</dt>
            <dd>{p.units.length}</dd>
          </div>
          <div>
            <dt>Sold</dt>
            <dd>{p.sold}</dd>
          </div>
          <div>
            <dt>With vendor</dt>
            <dd>{p.withVendor}</dd>
          </div>
          <div>
            <dt>Replaced</dt>
            <dd>{p.replaced}</dd>
          </div>
          <div>
            <dt>Damaged</dt>
            <dd>{p.damaged}</dd>
          </div>
        </dl>
      }
      tools={
        p.canEdit &&
        p.onEdit && (
          <button type="button" onClick={p.onEdit}>
            <Pencil size={16} />
            Edit distribution
          </button>
        )
      }
    />
  );
}
