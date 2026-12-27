import { useState, type ComponentType } from 'react';
import { FileText, Pencil, Trash2 } from 'lucide-react';
import type { SupplierHistoryProps } from '../../../../packages/design/purchases';
import type { RecordDirectoryProps } from '../../../../packages/design/recordDirectory';
import { formatDate } from '../../../lib/utils';
import { isBillFullyPaid } from '../../../components/ui';
export function SupplierHistoryContent(p: SupplierHistoryProps & { Directory: ComponentType<RecordDirectoryProps> }) {
  const Directory = p.Directory;
  const [search, setSearch] = useState('');
  const money = (value: number) => `₹${value.toLocaleString('en-IN')}`;
  const rows = p.batches
    .map(batch => ({
      id: batch.batchId,
      name: batch.invoiceNumber || `Purchase — ${formatDate(batch.purchaseDate)}`,
      summary: `${formatDate(batch.purchaseDate)} · ${money(batch.billValue)}`,
      fields: {
        date: formatDate(batch.purchaseDate),
        products: batch.productNames.join(', '),
        quantity: batch.total,
        value: money(batch.billValue),
        paid: money(batch.amountPaid),
        balance: money(batch.balanceRemaining),
        tax: batch.isRcm ? 'RCM' : '—',
        status: isBillFullyPaid(batch.billValue, batch.balanceRemaining) ? 'Paid' : 'Unpaid',
      },
      actions: [{ label: 'View purchase', icon: FileText, onClick: () => p.onSelectBatch(batch.batchId) }],
    }))
    .filter(row =>
      [row.name, ...Object.values(row.fields)].join(' ').toLowerCase().includes(search.trim().toLowerCase()),
    );
  return (
    <Directory
      title={p.name}
      nameLabel="Bill / purchase"
      subtitle="Purchase history, products and payment balances."
      onBack={p.onBack}
      backLabel="Back to suppliers"
      search={search}
      onSearch={setSearch}
      searchLabel="Search purchase bills or products"
      loading={false}
      rows={rows}
      emptyTitle="No matching purchase bills"
      columns={[
        { key: 'date', label: 'Date' },
        { key: 'products', label: 'Products' },
        { key: 'quantity', label: 'Items' },
        { key: 'value', label: 'Bill value' },
        { key: 'paid', label: 'Paid' },
        { key: 'balance', label: 'Balance' },
        { key: 'tax', label: 'Tax treatment' },
        { key: 'status', label: 'Status' },
      ]}
      filters={
        <dl className="business-sheet record-summary">
          <div>
            <dt>Purchase bills</dt>
            <dd>{p.batches.length}</dd>
          </div>
          {p.phone && (
            <div>
              <dt>Phone</dt>
              <dd>{p.phone}</dd>
            </div>
          )}
          {p.address && (
            <div>
              <dt>Address</dt>
              <dd>{p.address}</dd>
            </div>
          )}
          {p.gstNumber && (
            <div>
              <dt>GSTIN</dt>
              <dd>{p.gstNumber}</dd>
            </div>
          )}
        </dl>
      }
      tools={
        <>
          {p.onEdit && (
            <button type="button" onClick={p.onEdit}>
              <Pencil size={16} />
              Edit supplier
            </button>
          )}
          {p.onDelete && (
            <button type="button" onClick={p.onDelete}>
              <Trash2 size={16} />
              Delete supplier
            </button>
          )}
        </>
      }
    />
  );
}
