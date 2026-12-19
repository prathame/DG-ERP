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
function Fixture() {
  const [event, setEvent] = useState('');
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
