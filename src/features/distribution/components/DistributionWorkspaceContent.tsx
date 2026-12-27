import { useId, useState, type ComponentType } from 'react';
import { ArrowDownUp, Download, FileText, MessageCircle, Plus, Printer } from 'lucide-react';
import type { DistributionWorkspaceProps, DistributionParty } from '../../../../packages/design/distribution';
import type { DirectoryRecord } from '../../../../packages/design/recordDirectory';
import type { RecordDirectoryProps } from '../../../../packages/design/recordDirectory';
import { formatDate } from '../../../lib/utils';
import { isBillFullyPaid } from '../../../components/ui';
type SortKey =
  'vendorName' | 'distributed' | 'availableWithVendor' | 'billAmount' | 'paidAmount' | 'balance' | 'status';
export function DistributionWorkspaceContent(
  p: DistributionWorkspaceProps & { Directory: ComponentType<RecordDirectoryProps> },
) {
  const Directory = p.Directory;
  const id = useId();
  const [sort, setSort] = useState<SortKey>('vendorName');
  const [descending, setDescending] = useState(false);
  const paid = (party: DistributionParty) => isBillFullyPaid(party.billAmount, party.balance) && party.billAmount > 0;
  const money = (value: number) => `₹${value.toLocaleString('en-IN')}`;
  const parties = [...p.vendors].sort((a, b) => {
    const difference =
      sort === 'vendorName'
        ? a.vendorName.localeCompare(b.vendorName)
        : sort === 'status'
          ? Number(paid(a)) - Number(paid(b))
          : a[sort] - b[sort];
    return descending ? -difference : difference;
  });
  const challans = p.listMode === 'challans';
  const partyLabel = p.isDirectSell ? 'Customer' : 'Vendor';
  const rows: DirectoryRecord[] = challans
    ? p.challans.map(row => ({
        id: row.batchId,
        name: row.docNo,
        fields: {
          party: row.vendorName,
          date: formatDate(row.distributionDate),
          products: row.productNames.join(', '),
          billed: money(row.billValue),
          paid: money(row.amountPaid),
          balance: money(row.balanceRemaining),
        },
        actions: [
          { label: 'View document', icon: FileText, onClick: () => p.onSelectChallan(row) },
          ...(p.canPrint ? [{ label: 'Print', icon: Printer, onClick: () => p.onPrintChallan(row) }] : []),
        ],
      }))
    : parties.map(party => ({
        id: party.vendorId,
        name: party.vendorName,
        fields: {
          distributed: party.distributed,
          sold: party.sold,
          replaced: party.replaced,
          damaged: party.damaged,
          available: party.availableWithVendor,
          billed: money(party.billAmount),
          paid: money(party.paidAmount),
          balance: money(party.balance),
          status: paid(party) ? 'Paid' : 'Unpaid',
        },
        actions: [{ label: 'View details', icon: FileText, onClick: () => p.onSelectVendor(party.vendorId) }],
      }));
  return (
    <Directory
      title={p.title}
      nameLabel={challans ? 'Document' : partyLabel}
      subtitle={p.subtitle}
      search={p.search}
      onSearch={p.onSearch}
      searchLabel={
        challans ? `Search documents or ${partyLabel.toLowerCase()}s` : `Search ${partyLabel.toLowerCase()}s`
      }
      loading={p.loading}
      rows={p.loadError || p.loading ? [] : rows}
      emptyTitle={p.loadError ? 'Unable to load records' : 'No matching distributions'}
      columns={
        challans
          ? [
              { key: 'party', label: partyLabel },
              { key: 'date', label: 'Date' },
              { key: 'products', label: 'Products' },
              { key: 'billed', label: 'Bill value' },
              { key: 'paid', label: 'Paid' },
              { key: 'balance', label: 'Balance' },
            ]
          : [
              { key: 'distributed', label: p.isDirectSell ? 'Purchased' : 'Distributed' },
              { key: 'sold', label: 'Sold' },
              { key: 'replaced', label: 'Replaced' },
              { key: 'damaged', label: 'Damaged' },
              ...(!p.isDirectSell ? [{ key: 'available', label: 'With vendor' }] : []),
              { key: 'billed', label: 'Bill value' },
              { key: 'paid', label: 'Paid' },
              { key: 'balance', label: 'Balance' },
              { key: 'status', label: 'Status' },
            ]
      }
      filters={
        <>
          <div className="business-actions record-scope-tabs" role="group" aria-label="Distribution view">
            {(['parties', 'challans'] as const).map(mode => (
              <button
                type="button"
                key={mode}
                aria-pressed={p.listMode === mode}
                className={p.listMode === mode ? 'business-primary' : ''}
                onClick={() => p.onListMode(mode)}
              >
                {mode === 'parties' ? `By ${partyLabel.toLowerCase()}` : 'By document'}
              </button>
            ))}
          </div>
          <div className="business-actions record-scope-tabs" role="group" aria-label="Payment filter">
            {(['unpaid', 'paid'] as const).map(filter => (
              <button
                type="button"
                key={filter}
                aria-pressed={p.paymentFilter === filter}
                className={p.paymentFilter === filter ? 'business-primary' : ''}
                onClick={() => p.onPaymentFilter(filter)}
              >
                {filter === 'unpaid' ? 'Unpaid' : 'Paid'}
              </button>
            ))}
          </div>
          {!challans && (
            <div className="distribution-sort-controls">
              <div className="business-field">
                <label htmlFor={id}>Sort {partyLabel.toLowerCase()}s</label>
                <select id={id} value={sort} onChange={event => setSort(event.target.value as SortKey)}>
                  {[
                    ['vendorName', 'Name'],
                    ['distributed', p.isDirectSell ? 'Purchased' : 'Distributed'],
                    ['availableWithVendor', 'With vendor'],
                    ['billAmount', 'Bill value'],
                    ['paidAmount', 'Paid amount'],
                    ['balance', 'Balance'],
                    ['status', 'Status'],
                  ].map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="business-actions">
                <button
                  type="button"
                  onClick={() => setDescending(value => !value)}
                  aria-label={`Sort ${descending ? 'ascending' : 'descending'}`}
                >
                  <ArrowDownUp size={16} />
                  {descending ? 'Descending' : 'Ascending'}
                </button>
              </div>
            </div>
          )}
          {p.loadError && (
            <div className="business-sheet business-empty" role="alert">
              <p>{p.loadError}</p>
              <div className="business-actions">
                <button type="button" onClick={p.onRetry}>
                  Retry loading
                </button>
              </div>
            </div>
          )}
        </>
      }
      tools={
        <>
          <button type="button" disabled={!p.canExport} onClick={p.onExportCsv}>
            <Download size={16} />
            Export CSV
          </button>
          {p.canCreate && (
            <button type="button" className="business-primary" onClick={p.onCreate}>
              <Plus size={16} />
              {p.createLabel}
            </button>
          )}
          {p.remindAllCount > 0 && p.onRemindAll && (
            <button type="button" onClick={p.onRemindAll}>
              <MessageCircle size={16} />
              Remind all ({p.remindAllCount})
            </button>
          )}
        </>
      }
    />
  );
}
