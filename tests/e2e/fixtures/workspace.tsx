import { WebAccountsPanel } from '../../../apps/web/features/accounts/WebAccountsPanel';
import { VendorFinanceView } from '../../../src/features/finance/VendorFinanceView';
import { OrdersView } from '../../../src/features/orders/OrdersView';
import { AppModal } from '../../../src/components/ui/AppModal';
import { ConfirmDialog } from '../../../src/components/ui/ConfirmDialog';
import { FormField } from '../../../src/components/ui/FormSection';
import { WebBillingDocumentList } from '../../../apps/web/features/billing/WebBillingDocumentList';
import { DesktopBillingDocumentList } from '../../../apps/desktop/src/features/billing/DesktopBillingDocumentList';
import { MobileBillingDocumentList } from '../../../apps/mobile/src/features/billing/MobileBillingDocumentList';
import { WebSalesWorkspace } from '../../../apps/web/features/sales/WebSalesWorkspace';
import { DesktopSalesWorkspace } from '../../../apps/desktop/src/features/sales/DesktopSalesWorkspace';
import { MobileSalesWorkspace } from '../../../apps/mobile/src/features/sales/MobileSalesWorkspace';
import type { BillingDocumentRow } from '../../../packages/design/billingDocuments';
import { WebMastersHub } from '../../../apps/web/features/masters/WebMastersHub';
import { LanguageProvider } from '../../../src/i18n';
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { WebInventoryPanel } from '../../../apps/web/features/inventory/WebInventoryPanel';
import { WebSettingsNavigation } from '../../../apps/web/features/settings/WebSettingsNavigation';
import { MobileFab } from '../../../src/components/ui/MobileShell';
import { Package, User } from 'lucide-react';
import type { InventoryPanelProps, StockFilter } from '../../../packages/design/inventory';
import type { SettingsTabId } from '../../../packages/design/settings';
import '../../../src/index.css';
import '../../../packages/design/workspace.css';

const columns = ['price', 'total', 'admin', 'vendors', 'sold'].map(key => ({ key, label: key }));
const params = new URLSearchParams(location.search);
if (params.has('dark')) document.documentElement.classList.add('dark');
function DialogFixture() {
  const [open, setOpen] = useState(false);
  const [nested, setNested] = useState(false);
  const [confirm, setConfirm] = useState(false);
  return (
    <main style={{ padding: 24 }}>
      <button type="button" onClick={() => setOpen(true)}>
        Open editor
      </button>
      {open && (
        <AppModal
          title="Edit invoice"
          subtitle="Test company"
          onClose={() => setOpen(false)}
          footer={
            <button type="button" onClick={() => setOpen(false)}>
              Save invoice
            </button>
          }
        >
          <FormField label="Reference" hint="Use the customer reference">
            <input defaultValue="INV-001" />
          </FormField>
          <div hidden>
            <input aria-label="Hidden wizard field" />
            <button type="button">Hidden action</button>
          </div>
          <button type="button" onClick={() => setNested(true)}>
            Open payment
          </button>
          <button type="button" onClick={() => setConfirm(true)}>
            Confirm deletion
          </button>
        </AppModal>
      )}
      {nested && (
        <AppModal title="Record payment" size="sm" zIndex={110} onClose={() => setNested(false)}>
          <FormField label="Amount">
            <input type="number" defaultValue="400" />
          </FormField>
        </AppModal>
      )}
      {confirm && (
        <ConfirmDialog
          title="Delete test invoice?"
          message="Fixture only"
          onConfirm={() => setConfirm(false)}
          onCancel={() => setConfirm(false)}
        />
      )}
    </main>
  );
}

function AccountsFixture() {
  const [tab, setTab] = useState('pnl');
  const [event, setEvent] = useState('');
  const [month, setMonth] = useState(2);
  const [year, setYear] = useState(2026);
  return (
    <main style={{ padding: 24, background: 'var(--workspace-canvas)', minHeight: '100vh' }}>
      <LanguageProvider>
        <WebAccountsPanel
          title="Accounts"
          subtitle="Statements and compliance reports for your business."
          accountTabs={[
            { key: 'pnl', label: 'Profit and loss', shortLabel: 'P&L', icon: Package },
            { key: 'ledger', label: 'Cash book', shortLabel: 'Cash', icon: Package },
            { key: 'vouchers', label: 'Vouchers', shortLabel: 'Vouchers', icon: Package },
          ]}
          reportTabs={[
            { key: 'gst', label: 'GSTR-1', shortLabel: 'GSTR-1', icon: Package },
            { key: 'itc', label: 'Input tax credit', shortLabel: 'ITC', icon: Package },
          ]}
          tab={tab}
          onSelectTab={setTab}
          from="2026-04-01"
          to="2027-03-31"
          onFrom={setEvent}
          onTo={setEvent}
          showDateRange={tab === 'pnl' || tab === 'ledger'}
          hideToolbar={tab === 'vouchers'}
          ledgerFilter="all"
          onLedgerFilter={setEvent}
          gstMonth={month}
          gstYear={year}
          onGstMonth={setMonth}
          onGstYear={setYear}
          loading={false}
          onGenerate={() => setEvent(`generate:${tab}:${month}:${year}`)}
          onExport={() => setEvent('export')}
          canExport={false}
          onHelp={() => setEvent('help')}
          showEmpty={tab !== 'vouchers'}
        >
          {tab === 'vouchers' ? <p>Voucher workspace</p> : null}
        </WebAccountsPanel>
        <output aria-label="Last action">{event}</output>
      </LanguageProvider>
    </main>
  );
}

function Fixture() {
  const [event, setEvent] = useState('');
  const [hideFirst, setHideFirst] = useState(false);
  const [search, setSearch] = useState('');
  const [stock, setStock] = useState<StockFilter>('all');
  const [visible, setVisible] = useState(new Set(columns.map(c => c.key)));
  const [tab, setTab] = useState<SettingsTabId>('personal');
  const props: InventoryPanelProps = {
    title: 'Inventory',
    products: [
      {
        id: 'p1',
        name: 'Copper fittings',
        barcode: '890000000001',
        warrantyMonths: 0,
        price: 118,
        gstRate: 18,
        priceIncludesGst: true,
        stock: 24,
        packSize: 12,
        packName: 'Box',
        withVendors: 5,
        soldCount: 3,
      },
      { id: 'p2', name: 'Service kit', warrantyMonths: 0, price: 500, stock: 0 },
    ].filter(p => `${p.name} ${p.barcode || ''}`.toLowerCase().includes(search.toLowerCase())),
    loading: false,
    canEdit: !params.has('readonly'),
    inventoryTrackingEnabled: true,
    barcodeSystemEnabled: true,
    metalMode: true,
    barcodeSearch: search,
    onBarcodeSearch: setSearch,
    stockFilter: stock,
    onStockFilter: setStock,
    sortBy: 'name',
    sortOrder: 'asc',
    onToggleSort: field => setEvent(`sort:${field}`),
    colVisible: visible,
    colShow: key => visible.has(key),
    colToggle: key =>
      setVisible(old => {
        const next = new Set(old);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      }),
    invCols: columns,
    onExport: () => setEvent('export'),
    onDeleteAll: () => setEvent('delete-all'),
    onImportCsv: () => setEvent('import'),
    onMetalIntake: () => setEvent('metal'),
    onAddProduct: () => setEvent('create'),
    onBarcodeDetails: p => setEvent(`barcode:${p.id}`),
    onAddStock: p => setEvent(`stock:${p.id}`),
    onEdit: p => setEvent(`edit:${p.id}`),
    onDelete: p => setEvent(`delete:${p.id}`),
    onToggleGst: p => setEvent(`gst:${p.id}`),
  };
  if (params.has('accounts')) return <AccountsFixture />;
  if (params.has('finance'))
    return (
      <main style={{ padding: 24, background: 'var(--workspace-canvas)', minHeight: '100vh' }}>
        <VendorFinanceView
          user={
            params.has('vendor')
              ? { id: 'vendor-user', role: 'Vendor', vendorId: 'v1' }
              : { id: 'test-admin', role: 'Admin' }
          }
        />
      </main>
    );
  if (params.has('dialog')) return <DialogFixture />;
  if (params.has('orders'))
    return (
      <main style={{ padding: 24 }}>
        <OrdersView />
      </main>
    );
  if (params.has('billing')) {
    const kind = params.has('quotation') ? 'quotation' : 'invoice';
    const rows: BillingDocumentRow[] = ['First Client', 'Second Client']
      .map((party, index) => ({
        id: String(index),
        number: `${kind === 'quotation' ? 'Q' : 'INV'}-00${index + 1}`,
        party,
        date: '19 Dec 2026',
        dueDate: '31 Dec 2026',
        total: '₹900',
        balance: '₹500',
        showBalance: kind === 'invoice',
        overdue: false,
        status: <span>Sent</span>,
        onOpen: () => setEvent(`open:${index}`),
        actions: [
          {
            id: 'pay',
            label: kind === 'quotation' ? 'Print quotation' : 'Record Payment',
            primary: true,
            onSelect: () => setEvent(`action:${index}`),
          },
          { id: 'share', label: 'Share document', disabled: true, onSelect: () => setEvent('unexpected') },
        ],
      }))
      .filter((_, index) => !hideFirst || index > 0);
    const List =
      params.get('billing') === 'desktop'
        ? DesktopBillingDocumentList
        : params.get('billing') === 'mobile'
          ? MobileBillingDocumentList
          : WebBillingDocumentList;
    return (
      <main style={{ padding: 24 }}>
        <List kind={kind} rows={rows} emptyTitle="No documents" emptyDescription="Create your first document." />
        <button type="button" onClick={() => setHideFirst(true)}>
          Hide first document
        </button>
        <output aria-label="Last action">{event}</output>
      </main>
    );
  }
  if (params.has('sales')) {
    const Workspace =
      params.get('sales') === 'mobile'
        ? MobileSalesWorkspace
        : params.get('sales') === 'desktop'
          ? DesktopSalesWorkspace
          : WebSalesWorkspace;
    return (
      <main style={{ padding: 24 }}>
        <Workspace
          title="Sales"
          notice="Test company"
          historyCount={2}
          entry={
            <div>
              <label>
                Customer name
                <input defaultValue="" />
              </label>
            </div>
          }
          history={<div>Two completed sales</div>}
        />
      </main>
    );
  }
  if (params.has('masters'))
    return (
      <LanguageProvider>
        <main style={{ padding: 24 }}>
          <WebMastersHub
            masters={[
              { id: 'item', name: 'Products', count: 2, icon: Package },
              { id: 'customer', name: 'Customers', count: 1, icon: User },
            ]}
            onOpen={id => setEvent(id)}
          />
          <output aria-label="Last action">{event}</output>
        </main>
      </LanguageProvider>
    );
  return (
    <main style={{ padding: 24, minHeight: '100vh', background: 'var(--workspace-canvas)' }}>
      <WebInventoryPanel {...props} />
      <WebSettingsNavigation
        tabs={[
          { id: 'personal', label: 'Personal', icon: User },
          { id: 'company', label: 'Company', icon: Package },
          { id: 'users', label: 'Users', icon: User, hidden: true },
        ]}
        activeTab={tab}
        onTabChange={setTab}
      />
      <output aria-label="Last action">{event}</output>
      {params.has('mobile') && <MobileFab label="New record" onClick={() => setEvent('mobile-create')} />}
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<Fixture />);
