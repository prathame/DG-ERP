import { useRef, useState, type ComponentType } from 'react';
import { Plus, Upload, ScanLine, Pencil, Trash2, FileText } from 'lucide-react';
import type { PurchaseWorkspaceProps } from '../../../../packages/design/purchases';
import type { DirectoryRecord } from '../../../../packages/design/recordDirectory';
import type { RecordDirectoryProps } from '../../../../packages/design/recordDirectory';
import { formatDate } from '../../../lib/utils';
import { isBillFullyPaid } from '../../../components/ui';
import { BooksExpensesHint } from '../BooksExpensesHint';

export function PurchaseWorkspaceContent(
  p: PurchaseWorkspaceProps & { Directory: ComponentType<RecordDirectoryProps> },
) {
  const Directory = p.Directory;
  const csv = useRef<HTMLInputElement>(null);
  const scan = useRef<HTMLInputElement>(null);
  const [expenseSearch, setExpenseSearch] = useState('');
  const money = (value: number) => `₹${value.toLocaleString('en-IN')}`;
  const expenses = p.section === 'expenses';
  const query = expenseSearch.trim().toLowerCase();
  const shownExpenses = p.expenses.filter(expense =>
    [expense.category, expense.description, expense.notes, expense.paymentMethod, expense.expenseDate]
      .join(' ')
      .toLowerCase()
      .includes(query),
  );
  const rows: DirectoryRecord[] = expenses
    ? shownExpenses.map(expense => ({
        id: expense.id,
        name: expense.category,
        fields: {
          date: formatDate(expense.expenseDate),
          description: expense.description || '—',
          notes: expense.notes || '—',
          method: expense.paymentMethod,
          amount: money(expense.amount),
          source: expense.source === 'books' ? 'Accounts' : 'Operating expense',
        },
        actions: p.canEdit
          ? [{ label: 'Delete expense', icon: Trash2, danger: true, onClick: () => p.onDeleteExpense(expense.id) }]
          : [],
      }))
    : p.suppliers.map(supplier => ({
        id: supplier.id,
        name: supplier.name,
        fields: {
          address: supplier.address || '—',
          purchased: money(supplier.totalPurchased),
          paid: money(supplier.totalPaid),
          balance: money(supplier.balance),
          status:
            isBillFullyPaid(supplier.totalPurchased, supplier.balance) && supplier.totalPurchased > 0
              ? 'Paid'
              : 'Unpaid',
          batches: supplier.batchCount,
          last: supplier.lastOrderDate ? formatDate(supplier.lastOrderDate) : '—',
        },
        actions: [
          { label: 'View purchases', icon: FileText, onClick: () => p.onSelectSupplier(supplier.id) },
          ...(p.canEdit
            ? [
                { label: 'Edit', icon: Pencil, onClick: () => p.onEditSupplier(supplier) },
                { label: 'Delete', icon: Trash2, danger: true, onClick: () => p.onDeleteSupplier(supplier) },
              ]
            : []),
        ],
      }));
  return (
    <Directory
      title={expenses ? 'Expenses' : 'Purchases'}
      nameLabel={expenses ? 'Category' : 'Supplier'}
      subtitle={
        expenses ? 'Business costs and their Accounts entries.' : 'Supplier balances, purchase history and new stock.'
      }
      search={expenses ? expenseSearch : p.searchText}
      onSearch={expenses ? setExpenseSearch : p.onSearchText}
      searchLabel={expenses ? 'Search expenses' : 'Search supplier or bill number'}
      rows={rows}
      loading={false}
      emptyTitle={expenses ? 'No matching expenses' : 'No matching suppliers'}
      columns={
        expenses
          ? [
              { key: 'date', label: 'Date' },
              { key: 'description', label: 'Description' },
              { key: 'notes', label: 'Notes' },
              { key: 'method', label: 'Method' },
              { key: 'amount', label: 'Amount' },
              { key: 'source', label: 'Source' },
            ]
          : [
              { key: 'address', label: 'Address' },
              { key: 'purchased', label: 'Purchased' },
              { key: 'paid', label: 'Paid' },
              { key: 'balance', label: 'Balance' },
              { key: 'status', label: 'Status' },
              { key: 'batches', label: 'Purchases' },
              { key: 'last', label: 'Last order' },
            ]
      }
      filters={
        <>
          <div className="business-actions record-scope-tabs" role="group" aria-label="Purchase workspace">
            <button
              type="button"
              aria-pressed={!expenses}
              className={!expenses ? 'business-primary' : ''}
              onClick={() => p.onSectionChange('purchases')}
            >
              Purchases
            </button>
            <button
              type="button"
              aria-pressed={expenses}
              className={expenses ? 'business-primary' : ''}
              onClick={() => p.onSectionChange('expenses')}
            >
              Expenses ({p.expenseCount})
            </button>
          </div>
          {!expenses && (
            <div className="business-actions record-scope-tabs" role="group" aria-label="Payment filter">
              {(['all', 'unpaid', 'paid'] as const).map(filter => (
                <button
                  type="button"
                  key={filter}
                  aria-pressed={p.paymentFilter === filter}
                  className={p.paymentFilter === filter ? 'business-primary' : ''}
                  onClick={() => p.onPaymentFilter(filter)}
                >
                  {filter === 'all' ? 'All purchases' : filter === 'unpaid' ? 'Unpaid' : 'Paid'}
                </button>
              ))}
            </div>
          )}
          {expenses && p.showBooksExpensesHint && (
            <BooksExpensesHint onOpenProfitLoss={p.onOpenProfitLoss} onOpenCashBook={p.onOpenCashBook} />
          )}
          {expenses && (
            <dl className="business-sheet record-summary">
              <div>
                <dt>All expenses</dt>
                <dd>{money(p.expenses.reduce((total, expense) => total + expense.amount, 0))}</dd>
              </div>
              <div>
                <dt>Matching expenses</dt>
                <dd>{money(shownExpenses.reduce((total, expense) => total + expense.amount, 0))}</dd>
              </div>
            </dl>
          )}
        </>
      }
      tools={
        p.canEdit &&
        (expenses ? (
          <button type="button" className="business-primary" onClick={p.onAddExpense}>
            <Plus size={16} />
            Add expense
          </button>
        ) : (
          <>
            <button type="button" className="business-primary" onClick={p.onNewPurchase}>
              <Plus size={16} />
              New purchase
            </button>
            <button type="button" onClick={p.onAddSupplier}>
              <Plus size={16} />
              Add supplier
            </button>
            {p.onImportSupplierCsv && (
              <button type="button" onClick={p.onImportSupplierCsv}>
                <Upload size={16} />
                Import suppliers
              </button>
            )}
            {p.onCsvImport && (
              <>
                <button type="button" onClick={() => csv.current?.click()}>
                  <Upload size={16} />
                  Import purchases
                </button>
                <input
                  ref={csv}
                  type="file"
                  accept=".csv"
                  aria-label="Purchase CSV file"
                  className="hidden"
                  onChange={p.onCsvImport}
                />
              </>
            )}
            {p.onBillScan && (
              <>
                <button type="button" disabled={p.scanningBill} onClick={() => scan.current?.click()}>
                  <ScanLine size={16} />
                  {p.scanningBill ? 'Scanning…' : 'Scan bill'}
                </button>
                <input
                  ref={scan}
                  type="file"
                  accept="image/*,.pdf"
                  aria-label="Bill image or PDF"
                  className="hidden"
                  disabled={p.scanningBill}
                  onChange={p.onBillScan}
                />
              </>
            )}
          </>
        ))
      }
    />
  );
}
