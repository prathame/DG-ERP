import { WebInventoryPanel } from '../../../apps/web/features/inventory/WebInventoryPanel';
import { isElectronAppShell } from '../../lib/mobileAppShell';
import type { StockFilter } from '../../../packages/design/inventory';
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Package,
  Plus,
  Pencil,
  Trash2,
  AlertCircle,
  AlertTriangle,
  ArrowUpDown,
  Barcode,
  Download,
  Upload,
  Printer,
  Scale,
  ScanLine,
} from 'lucide-react';
import { cn, exportToCsv, formatDate, getTabLabel } from '../../lib/utils';
import { api, fetchApi } from '../../api';
import { resolveApiUrl } from '../../platforms/shared';
import { ensureCorrelationId } from '../../lib/logger';
import { appClientHeader } from '../../lib/deviceId';
import { serviceCloudClientHeader, isServicePhoneUx } from '../../platforms/service-cloud/mode';
import type { Product } from '../../types';
import { useToast, TableSkeleton } from '../../components/ui';
import { BarcodeScanner } from '../../components/ui/BarcodeScanner';
import { CsvImport } from '../../components/ui/CsvImport';
import { BarcodeLabelPrinter } from '../../components/ui/BarcodeLabelPrinter';
import { useDebounce } from '../../hooks/useDebounce';
import { useEscapeKey } from '../../lib/useEscapeKey';
import { session } from '../../lib/session';
import { suggestHsnRate } from '../../lib/hsnRates';
import { useColumnPicker, ColumnPickerButton } from '../../components/ui/ColumnPicker';
import { useConfirm } from '../../hooks/useConfirm';
import { useBusinessConfig } from '../../lib/businessTypeConfig';
import { isDesktopGlassUi } from '../../lib/desktopGlass';
import { isMobileAppShell } from '../../lib/mobileAppShell';

import { MetalIntakeModal } from './MetalIntakeModal';
import { DesktopInventoryPanel } from '../../../apps/desktop/src/features/inventory/DesktopInventoryPanel';
import { MobileInventoryPanel } from '../../../apps/mobile/src/features/inventory/MobileInventoryPanel';
import { ProductThumb } from './ProductThumb';
import { fileToProductImageDataUrl } from '../../lib/productImage';
import type { CreateLaunch } from '../../lib/quickAdd';
import { isQtyStockUnit, packUnitWord, stockUnitLabel } from '../../../shared/qtyStock';

const emptyAddForm = () => ({
  name: '',
  barcodePrefix: '',
  shelfBarcode: '',
  quantity: 0,
  packs: 0,
  loosePieces: 0,
  description: '',
  rewardPointsValue: 0,
  warrantyApplicable: true,
  warrantyMonths: 24,
  price: 0,
  costPrice: 0,
  hsnCode: '',
  gstRate: 18,
  packSize: 1,
  packName: 'Piece',
  barcodePerBox: true,
  priceIncludesGst: false,
  imageBase64: '' as string,
});

export function InventoryView({
  accessLevel = 'full',
  launchCreate,
  launchPrefill,
  onLaunchConsumed,
}: {
  accessLevel?: 'hidden' | 'view' | 'print' | 'full';
  launchCreate?: CreateLaunch | null;
  launchPrefill?: Record<string, string> | null;
  onLaunchConsumed?: () => void;
} = {}) {
  const canEdit = accessLevel === 'full';
  // Read (view) includes print — warehouse staff can print without write.
  const canPrint = accessLevel === 'view' || accessLevel === 'print' || accessLevel === 'full';
  const { toast } = useToast();
  const { confirm, ConfirmRenderer } = useConfirm();
  const bizCfg = useBusinessConfig();
  const InventoryPanel = isElectronAppShell() ? DesktopInventoryPanel : WebInventoryPanel;
  const desktopGlass = isDesktopGlassUi(bizCfg.type);
  /** Cap non-service immersive inventory — leave service phone layout alone */
  const capMobileGlass = isMobileAppShell() && !isServicePhoneUx(bizCfg.type);
  const metalMode = bizCfg.features.metalInventory;
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [metalIntakeOpen, setMetalIntakeOpen] = useState(false);
  const barcodeSystemEnabled = (() => {
    try {
      const u = session.getUser() || {};
      return u.barcodeSystemEnabled !== false;
    } catch {
      return true;
    }
  })();
  const inventoryTrackingEnabled = (() => {
    try {
      const u = session.getUser() || {};
      return u.inventoryTrackingEnabled !== false;
    } catch {
      return true;
    }
  })();
  const warrantyVisible = (() => {
    try {
      const u = session.getUser() || {};
      return u.tabConfig?.warranty?.visible !== false;
    } catch {
      return true;
    }
  })();
  const stockWithVendors = bizCfg.features.stockWithVendors;
  const invCols = [
    { key: 'price', label: 'Price', default: true },
    { key: 'total', label: 'Total Stock', default: true },
    { key: 'admin', label: 'Admin Stock', default: true },
    ...(stockWithVendors ? [{ key: 'vendors', label: 'With Vendors', default: true }] : []),
    { key: 'sold', label: 'Sold', default: true },
  ];
  const { visible: colVisible, toggle: colToggle, show: colShowBase } = useColumnPicker('inventory', invCols);
  const colShow = (key: string) => (key === 'vendors' ? stockWithVendors && colShowBase(key) : colShowBase(key));
  const [sortBy, setSortBy] = useState<keyof Product>('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [products, setProducts] = useState<Product[]>([]);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [labelPrinterId, setLabelPrinterId] = useState<string | null>(null);
  const [labelBarcodeRange, setLabelBarcodeRange] = useState<{ first: string; last: string } | undefined>(undefined);
  const [barcodeSearch, setBarcodeSearch] = useState('');
  const debouncedBarcodeSearch = useDebounce(barcodeSearch, 250);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [addForm, setAddForm] = useState(emptyAddForm);
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [scanningPhoto, setScanningPhoto] = useState(false);
  const [shelfScanOpen, setShelfScanOpen] = useState(false);

  useEffect(() => {
    if (launchCreate !== 'product') return;
    setEditingProductId(null);
    const name = (launchPrefill?.name || launchPrefill?.productName || '').trim();
    setAddForm({ ...emptyAddForm(), name });
    setAddModalOpen(true);
    onLaunchConsumed?.();
  }, [launchCreate, launchPrefill, onLaunchConsumed]);
  const [addStockModal, setAddStockModal] = useState<Product | null>(null);
  const [addStockForm, setAddStockForm] = useState({ quantity: 10, packs: 0, loosePieces: 0, barcodePerBox: true });
  const [barcodeDetailsModal, setBarcodeDetailsModal] = useState<{
    product: Product;
    batches: { date: string; barcodeFirst: string; barcodeLast: string; count: number }[];
  } | null>(null);

  const closeAddModal = () => {
    setAddModalOpen(false);
    setEditingProductId(null);
    setShelfScanOpen(false);
    setAddForm(emptyAddForm());
  };

  const openAddProduct = () => {
    setEditingProductId(null);
    setAddForm(emptyAddForm());
    setAddModalOpen(true);
  };

  const openEditProduct = (p: Product) => {
    setEditingProductId(p.id);
    setAddForm({
      ...emptyAddForm(),
      name: p.name,
      barcodePrefix: '',
      shelfBarcode: p.barcode || '',
      description: p.description || '',
      rewardPointsValue: p.rewardPointsValue ?? 0,
      warrantyApplicable: p.warrantyApplicable !== false && (p.warrantyMonths ?? 0) > 0,
      warrantyMonths: p.warrantyMonths ?? 0,
      price: p.price ?? 0,
      costPrice: p.costPrice ?? 0,
      hsnCode: p.hsnCode || '',
      gstRate: p.gstRate ?? 18,
      packSize: p.packSize && p.packSize > 1 ? p.packSize : 1,
      packName: p.packName || (p.packSize && p.packSize > 1 ? 'Box' : 'Piece'),
      barcodePerBox: p.barcodeUnitType === 'box',
      priceIncludesGst: !!p.priceIncludesGst,
      imageBase64: p.imageBase64 || '',
    });
    setAddModalOpen(true);
  };

  useEscapeKey(() => {
    if (productToDelete) {
      setProductToDelete(null);
      return true;
    }
    if (barcodeDetailsModal) {
      setBarcodeDetailsModal(null);
      return true;
    }
    if (addStockModal) {
      setAddStockModal(null);
      return true;
    }
    if (csvImportOpen) {
      setCsvImportOpen(false);
      return true;
    }
    if (shelfScanOpen) {
      setShelfScanOpen(false);
      return true;
    }
    if (addModalOpen) {
      closeAddModal();
      return true;
    }
    return false;
  });

  useEffect(() => {
    api.products
      .list(debouncedBarcodeSearch || undefined)
      .then(setProducts)
      .catch(() => setProducts([]))
      .finally(() => setLoading(false));
  }, [debouncedBarcodeSearch]);

  const sortedProducts = [...products].sort((a, b) => {
    const valA = a[sortBy];
    const valB = b[sortBy];

    if (typeof valA === 'string' && typeof valB === 'string') {
      return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
    }
    if (typeof valA === 'number' && typeof valB === 'number') {
      return sortOrder === 'asc' ? (valA as number) - (valB as number) : (valB as number) - (valA as number);
    }
    return 0;
  });

  const toggleSort = (field: keyof Product) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  const handleDelete = () => {
    if (productToDelete) {
      api.products
        .delete(productToDelete.id)
        .then(() => {
          setProducts(products.filter(p => p.id !== productToDelete.id));
          setProductToDelete(null);
        })
        .catch(err => toast(err.message, 'error'));
    }
  };

  const exportInventory = () => {
    if (!sortedProducts.length) return;
    exportToCsv(
      sortedProducts.map(p => ({
        id: p.id,
        name: p.name,
        price: p.price,
        totalInventory: p.totalInventory ?? p.stock ?? 0,
        remainingInventory: p.remainingInventory ?? p.stock ?? 0,
        soldCount: p.soldCount ?? 0,
      })),
      'inventory',
    );
  };

  const deleteAllInventory = async () => {
    if (
      !(await confirm({
        title: 'Delete All Inventory',
        message: `This will permanently delete all ${sortedProducts.length} products and their stock, barcodes, and distribution history. This cannot be undone.`,
        confirmLabel: `Delete All ${sortedProducts.length} Products`,
        variant: 'danger',
      }))
    )
      return;
    try {
      await fetchApi('/products/all', { method: 'DELETE' });
      setProducts([]);
      toast('All inventory deleted', 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  const toggleGstInclusive = (p: Product) => {
    api.products
      .update(p.id, { priceIncludesGst: !p.priceIncludesGst } as Partial<Product>)
      .then(() => {
        setProducts(prev => prev.map(x => (x.id === p.id ? { ...x, priceIncludesGst: !x.priceIncludesGst } : x)));
        toast(`GST ${!p.priceIncludesGst ? 'inclusive' : 'exclusive'} for ${p.name}`, 'success');
      })
      .catch(e => toast(e.message, 'error'));
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn('space-y-6', desktopGlass && 'space-y-0')}
    >
      {desktopGlass ? (
        <InventoryPanel
          title={getTabLabel('inventory', 'Inventory Management')}
          products={sortedProducts}
          loading={loading}
          canEdit={canEdit}
          inventoryTrackingEnabled={inventoryTrackingEnabled}
          barcodeSystemEnabled={barcodeSystemEnabled}
          metalMode={metalMode}
          barcodeSearch={barcodeSearch}
          onBarcodeSearch={setBarcodeSearch}
          stockFilter={stockFilter}
          onStockFilter={setStockFilter}
          sortBy={sortBy === 'price' || sortBy === 'stock' ? sortBy : 'name'}
          sortOrder={sortOrder}
          onToggleSort={field => toggleSort(field)}
          colVisible={colVisible}
          colToggle={colToggle}
          colShow={colShow}
          invCols={invCols}
          onExport={exportInventory}
          onDeleteAll={deleteAllInventory}
          onImportCsv={() => setCsvImportOpen(true)}
          onMetalIntake={() => setMetalIntakeOpen(true)}
          onAddProduct={openAddProduct}
          onBarcodeDetails={p =>
            api.products
              .barcodeDetails(p.id)
              .then(batches => setBarcodeDetailsModal({ product: p, batches }))
              .catch(() => setBarcodeDetailsModal({ product: p, batches: [] }))
          }
          onAddStock={p => {
            setAddStockModal(p);
            setAddStockForm({ quantity: 10, packs: 0, loosePieces: 0, barcodePerBox: true });
          }}
          onEdit={openEditProduct}
          onDelete={setProductToDelete}
          onToggleGst={toggleGstInclusive}
        />
      ) : capMobileGlass ? (
        <MobileInventoryPanel
          title={getTabLabel('inventory', 'Inventory Management')}
          products={sortedProducts}
          loading={loading}
          canEdit={canEdit}
          inventoryTrackingEnabled={inventoryTrackingEnabled}
          barcodeSystemEnabled={barcodeSystemEnabled}
          stockWithVendors={stockWithVendors}
          metalMode={metalMode}
          barcodeSearch={barcodeSearch}
          onBarcodeSearch={setBarcodeSearch}
          stockFilter={stockFilter}
          onStockFilter={setStockFilter}
          sortBy={sortBy === 'price' || sortBy === 'stock' ? sortBy : 'name'}
          sortOrder={sortOrder}
          onToggleSort={field => toggleSort(field)}
          onImportCsv={() => setCsvImportOpen(true)}
          onMetalIntake={() => setMetalIntakeOpen(true)}
          onAddProduct={openAddProduct}
          onBarcodeDetails={p =>
            api.products
              .barcodeDetails(p.id)
              .then(batches => setBarcodeDetailsModal({ product: p, batches }))
              .catch(() => setBarcodeDetailsModal({ product: p, batches: [] }))
          }
          onAddStock={p => {
            setAddStockModal(p);
            setAddStockForm({ quantity: 10, packs: 0, loosePieces: 0, barcodePerBox: true });
          }}
          onEdit={openEditProduct}
          onDelete={setProductToDelete}
          onToggleGst={toggleGstInclusive}
        />
      ) : (
        <>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <h2 className="text-xl font-bold">{getTabLabel('inventory', 'Inventory')}</h2>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={exportInventory}
                disabled={!sortedProducts.length}
                className="hidden sm:flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-medium hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Download size={18} /> Export CSV
              </button>
              {canEdit && sortedProducts.length > 0 && (
                <button
                  type="button"
                  onClick={deleteAllInventory}
                  className="hidden sm:flex items-center gap-2 px-4 py-2 border border-rose-200 text-rose-600 rounded-xl text-sm font-medium hover:bg-rose-50"
                >
                  <Trash2 size={16} /> Delete All
                </button>
              )}
              <ColumnPickerButton columns={invCols} visible={colVisible} onToggle={colToggle} />
              <div className="relative flex-1 min-w-[150px] sm:min-w-[200px] flex items-center gap-1">
                <div className="relative flex-1">
                  <Barcode className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                  <input
                    type="text"
                    placeholder="Scan or search barcode / name..."
                    value={barcodeSearch}
                    onChange={e => setBarcodeSearch(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-brand"
                    autoComplete="off"
                  />
                </div>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setCsvImportOpen(true)}
                  className="flex items-center gap-2 px-4 py-2 border border-gray-200 text-gray-600 rounded-xl text-sm font-bold hover:bg-gray-50"
                >
                  <Upload size={18} /> Import CSV
                </button>
              )}
              {canEdit && metalMode && barcodeSystemEnabled && (
                <button
                  type="button"
                  onClick={() => setMetalIntakeOpen(true)}
                  className="flex items-center gap-2 px-4 py-2 border border-brand text-brand rounded-xl text-sm font-bold hover:bg-orange-50"
                >
                  <Scale size={18} /> Metal Intake
                </button>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={openAddProduct}
                  className="flex items-center gap-2 px-4 py-2 bg-brand text-white rounded-xl text-sm font-bold shadow-lg shadow-brand/20"
                >
                  <Plus size={18} /> Add Product
                </button>
              )}
            </div>
          </div>

          {/* Sorting Bar */}
          <div className="bg-white p-3 sm:p-4 rounded-2xl border border-gray-100 shadow-sm flex items-center gap-2 sm:gap-4 overflow-x-auto">
            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider whitespace-nowrap">Sort By:</span>
            <div className="flex items-center gap-2">
              {[
                { label: 'Name', key: 'name' },
                { label: 'Price', key: 'price' },
                { label: 'Stock', key: 'stock' },
              ].map(item => (
                <button
                  key={item.key}
                  onClick={() => toggleSort(item.key as keyof Product)}
                  className={cn(
                    'flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all whitespace-nowrap',
                    sortBy === item.key
                      ? 'bg-brand text-white shadow-md shadow-brand/20'
                      : 'bg-gray-50 text-gray-600 hover:bg-gray-100',
                  )}
                >
                  {item.label}
                  {sortBy === item.key && (
                    <ArrowUpDown
                      size={14}
                      className={cn('transition-transform', sortOrder === 'desc' && 'rotate-180')}
                    />
                  )}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <TableSkeleton rows={6} cols={5} />
          ) : sortedProducts.length === 0 ? (
            <div className="bg-white p-12 rounded-2xl border border-gray-100 text-center">
              <Package className="mx-auto mb-3 text-gray-300" size={48} />
              <p className="text-gray-500 font-medium text-lg">No products in inventory</p>
              <p className="text-gray-400 text-sm mt-1">Add your first product to get started</p>
              <button
                type="button"
                onClick={openAddProduct}
                className="mt-4 px-6 py-2 bg-brand text-white rounded-xl text-sm font-bold"
              >
                Add Product
              </button>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden sm:block bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                <table className="w-full text-left">
                  <thead>
                    <tr className="bg-gray-50/80 border-b-2 border-gray-200">
                      <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase tracking-wider">Product</th>
                      {colShow('price') && (
                        <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase tracking-wider text-right">
                          Price
                        </th>
                      )}
                      {inventoryTrackingEnabled && (
                        <>
                          {colShow('total') && (
                            <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase tracking-wider text-center">
                              Total
                            </th>
                          )}
                          {colShow('admin') && (
                            <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase tracking-wider text-center">
                              Admin
                            </th>
                          )}
                          {colShow('vendors') && (
                            <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase tracking-wider text-center">
                              Vendors
                            </th>
                          )}
                          {colShow('sold') && (
                            <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase tracking-wider text-center">
                              Sold
                            </th>
                          )}
                        </>
                      )}
                      <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase tracking-wider text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {sortedProducts.map(p => {
                      const isLowStock = (p.remainingInventory ?? p.stock ?? 0) < 10;
                      return (
                        <tr
                          key={p.id}
                          className={cn(
                            'hover:bg-gray-50 transition-colors',
                            isLowStock ? 'bg-amber-50/40' : 'even:bg-gray-50/40',
                          )}
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <ProductThumb name={p.name} src={p.imageBase64} size={40} />
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-semibold text-sm text-gray-900 truncate">{p.name}</span>
                                {isLowStock && (
                                  <span className="flex items-center gap-0.5 text-[10px] font-bold text-amber-600 bg-amber-100 px-1.5 py-0.5 rounded-full">
                                    <AlertTriangle size={10} /> Low
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          {colShow('price') && (
                            <td className="px-4 py-3 text-right">
                              <span className="font-semibold text-sm text-emerald-600">
                                ₹{p.price.toLocaleString('en-IN')}
                              </span>
                              {(p.packSize || 1) > 1 && (
                                <span className="block text-[10px] text-gray-400">per {p.packName || 'Box'}</span>
                              )}
                              <div className="mt-0.5">
                                {canEdit ? (
                                  <button
                                    type="button"
                                    onClick={() => toggleGstInclusive(p)}
                                    className={cn(
                                      'text-[9px] font-bold px-1.5 py-0.5 rounded-full cursor-pointer',
                                      p.priceIncludesGst
                                        ? 'bg-emerald-100 text-emerald-700'
                                        : 'bg-gray-100 text-gray-500',
                                    )}
                                  >
                                    {p.priceIncludesGst ? 'GST Incl' : 'GST Excl'}
                                  </button>
                                ) : (
                                  <span
                                    className={cn(
                                      'text-[9px] font-bold px-1.5 py-0.5 rounded-full',
                                      p.priceIncludesGst
                                        ? 'bg-emerald-100 text-emerald-700'
                                        : 'bg-gray-100 text-gray-500',
                                    )}
                                  >
                                    {p.priceIncludesGst ? 'GST Incl' : 'GST Excl'}
                                  </span>
                                )}
                              </div>
                            </td>
                          )}
                          {inventoryTrackingEnabled &&
                            (() => {
                              const rawStock = p.remainingInventory ?? p.stock ?? 0;
                              const rawTotal = p.totalInventory ?? p.stock ?? 0;
                              const ps = p.packSize || 1;
                              const isBoxProduct = ps > 1;
                              const isBoxBarcode = p.barcodeUnitType === 'box';
                              const boxCount = isBoxBarcode ? rawStock : Math.floor(rawStock / ps);
                              const totalBoxCount = isBoxBarcode ? rawTotal : Math.floor(rawTotal / ps);
                              const pcsCount = isBoxBarcode ? rawStock * ps : rawStock;
                              const loosePcs = isBoxBarcode ? 0 : rawStock % ps;
                              return (
                                <>
                                  {colShow('total') && (
                                    <td className="px-4 py-3 text-center">
                                      {isBoxProduct ? (
                                        <>
                                          <span
                                            className={cn(
                                              'font-semibold text-sm',
                                              isLowStock ? 'text-amber-700' : 'text-gray-900',
                                            )}
                                          >
                                            {totalBoxCount}
                                          </span>
                                          <span className="block text-[10px] text-gray-500 font-bold">
                                            {packUnitWord(p.packName || 'Box', totalBoxCount !== 1)}
                                          </span>
                                        </>
                                      ) : (
                                        <>
                                          <span
                                            className={cn(
                                              'font-semibold text-sm',
                                              isLowStock ? 'text-amber-700' : 'text-gray-900',
                                            )}
                                          >
                                            {rawTotal}
                                          </span>
                                          <span className="block text-[10px] text-gray-400">
                                            {stockUnitLabel(p.packName)}
                                          </span>
                                        </>
                                      )}
                                    </td>
                                  )}
                                  {colShow('admin') && (
                                    <td className="px-4 py-3 text-center">
                                      {isBoxProduct ? (
                                        <>
                                          <span className="font-semibold text-sm text-blue-700">{boxCount}</span>
                                          <span className="block text-[10px] text-gray-500 font-bold">
                                            {packUnitWord(p.packName || 'Box', boxCount !== 1)}
                                            {loosePcs > 0 ? ` + ${loosePcs} pcs` : ''}
                                          </span>
                                          <span className="block text-[10px] text-emerald-500">({pcsCount} pcs)</span>
                                        </>
                                      ) : (
                                        <>
                                          <span className="font-semibold text-sm text-blue-700">{rawStock}</span>
                                          <span className="block text-[10px] text-gray-400">
                                            {stockUnitLabel(p.packName)}
                                          </span>
                                        </>
                                      )}
                                    </td>
                                  )}
                                  {colShow('vendors') && (
                                    <td className="px-4 py-3 text-center">
                                      <span className="font-semibold text-sm text-purple-700">
                                        {p.withVendors ?? 0}
                                      </span>
                                    </td>
                                  )}
                                  {colShow('sold') && (
                                    <td className="px-4 py-3 text-center">
                                      <span className="font-semibold text-sm text-emerald-700">{p.soldCount ?? 0}</span>
                                    </td>
                                  )}
                                </>
                              );
                            })()}
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1">
                              {barcodeSystemEnabled && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    api.products
                                      .barcodeDetails(p.id)
                                      .then(batches => setBarcodeDetailsModal({ product: p, batches }))
                                      .catch(() => setBarcodeDetailsModal({ product: p, batches: [] }))
                                  }
                                  className="p-1.5 text-brand hover:bg-orange-50 rounded-lg"
                                  title="Barcode Details"
                                >
                                  <Barcode size={16} />
                                </button>
                              )}
                              {canEdit && inventoryTrackingEnabled && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAddStockModal(p);
                                    setAddStockForm({ quantity: 10, packs: 0, loosePieces: 0, barcodePerBox: true });
                                  }}
                                  className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg"
                                  title="Add Stock"
                                >
                                  <Plus size={16} />
                                </button>
                              )}
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => openEditProduct(p)}
                                  className="p-1.5 text-gray-600 hover:bg-gray-50 rounded-lg"
                                  title="Edit"
                                >
                                  <Pencil size={16} />
                                </button>
                              )}
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => setProductToDelete(p)}
                                  className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                                  title="Delete"
                                >
                                  <Trash2 size={16} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile List */}
              <div className="sm:hidden space-y-2">
                {sortedProducts.map(p => {
                  const isLowStock = (p.remainingInventory ?? p.stock ?? 0) < 10;
                  return (
                    <div
                      key={p.id}
                      className={cn(
                        'bg-white rounded-xl border border-gray-100 p-3',
                        isLowStock && 'border-amber-200 bg-amber-50/30',
                      )}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <ProductThumb name={p.name} src={p.imageBase64} size={40} />
                          <span className="font-semibold text-sm text-gray-900 truncate">{p.name}</span>
                          {isLowStock && <AlertTriangle size={14} className="text-amber-500 shrink-0" />}
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-semibold text-sm text-emerald-600">
                            ₹{p.price.toLocaleString('en-IN')}
                            {(p.packSize || 1) > 1 ? `/${p.packName || 'Box'}` : ''}
                          </span>
                          <span
                            className={cn(
                              'block text-[9px] font-bold',
                              p.priceIncludesGst ? 'text-emerald-600' : 'text-gray-400',
                            )}
                          >
                            {p.priceIncludesGst ? 'GST Incl' : 'GST Excl'}
                          </span>
                        </div>
                      </div>
                      {inventoryTrackingEnabled && (
                        <div className="flex items-center gap-3 text-xs text-gray-500">
                          <span>
                            Total:{' '}
                            <strong className={isLowStock ? 'text-amber-700' : 'text-gray-900'}>
                              {p.totalInventory ?? p.stock ?? 0}
                            </strong>
                          </span>
                          <span>
                            Admin: <strong className="text-blue-700">{p.remainingInventory ?? p.stock ?? 0}</strong>
                          </span>
                          {stockWithVendors && (
                            <span>
                              Vendors: <strong className="text-purple-700">{p.withVendors ?? 0}</strong>
                            </span>
                          )}
                          <span>
                            Sold: <strong className="text-emerald-700">{p.soldCount ?? 0}</strong>
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-end gap-1 mt-2 pt-2 border-t border-gray-100">
                        {barcodeSystemEnabled && (
                          <button
                            type="button"
                            onClick={() =>
                              api.products
                                .barcodeDetails(p.id)
                                .then(batches => setBarcodeDetailsModal({ product: p, batches }))
                                .catch(() => setBarcodeDetailsModal({ product: p, batches: [] }))
                            }
                            className="p-1.5 text-brand hover:bg-orange-50 rounded-lg"
                            title="Barcode Details"
                          >
                            <Barcode size={16} />
                          </button>
                        )}
                        {inventoryTrackingEnabled && (
                          <button
                            type="button"
                            onClick={() => {
                              setAddStockModal(p);
                              setAddStockForm({ quantity: 10, packs: 0, loosePieces: 0, barcodePerBox: true });
                            }}
                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg"
                            title="Add Stock"
                          >
                            <Plus size={16} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditProduct(p)}
                          className="p-1.5 text-gray-600 hover:bg-gray-50 rounded-lg"
                          title="Edit"
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setProductToDelete(p)}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                          title="Delete"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {/* Add / Edit Product Modal */}
      <AnimatePresence>
        {addModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/40" onClick={closeAddModal} />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="relative bg-white w-full max-w-md rounded-2xl shadow-xl p-4 sm:p-6 max-h-[90vh] overflow-y-auto"
            >
              <h3 className="text-lg font-bold mb-4">{editingProductId ? 'Edit Product' : 'Add Product'}</h3>
              <form
                onSubmit={async e => {
                  e.preventDefault();
                  const isEdit = !!editingProductId;
                  const totalQty = addForm.packSize > 1 ? addForm.packs : addForm.quantity;
                  const mintBarcodes =
                    !isEdit &&
                    inventoryTrackingEnabled &&
                    barcodeSystemEnabled &&
                    totalQty > 0 &&
                    !isQtyStockUnit(addForm.packName);
                  if (mintBarcodes && !addForm.barcodePrefix.trim()) {
                    toast('Enter barcode prefix', 'error');
                    return;
                  }
                  setAddSubmitting(true);
                  try {
                    const warrantyMonths = addForm.warrantyApplicable ? addForm.warrantyMonths : 0;
                    if (isEdit && editingProductId) {
                      await api.products.update(editingProductId, {
                        name: addForm.name,
                        barcode: addForm.shelfBarcode.trim() || null,
                        description: addForm.description || undefined,
                        rewardPointsValue: addForm.rewardPointsValue,
                        warrantyMonths,
                        price: addForm.price,
                        costPrice: addForm.costPrice,
                        hsnCode: addForm.hsnCode || undefined,
                        gstRate: addForm.gstRate,
                        packSize: addForm.packSize > 1 ? addForm.packSize : 1,
                        packName: addForm.packName || 'Piece',
                        priceIncludesGst: addForm.priceIncludesGst,
                        imageBase64: addForm.imageBase64 || null,
                      });
                      toast('Product updated', 'success');
                    } else {
                      await api.products.create({
                        name: addForm.name,
                        barcode: addForm.shelfBarcode.trim() || undefined,
                        barcodeMode: mintBarcodes ? 'prefix' : 'none',
                        barcodePrefix: mintBarcodes ? addForm.barcodePrefix.trim() : undefined,
                        quantity: totalQty,
                        description: addForm.description || undefined,
                        rewardPointsValue: addForm.rewardPointsValue,
                        warrantyApplicable: addForm.warrantyApplicable,
                        warrantyMonths,
                        price: addForm.price,
                        costPrice: addForm.costPrice,
                        hsnCode: addForm.hsnCode || undefined,
                        gstRate: addForm.gstRate,
                        packSize: addForm.packSize > 1 ? addForm.packSize : 1,
                        packName: addForm.packName || 'Piece',
                        barcodePerBox: addForm.packSize > 1 ? addForm.barcodePerBox : undefined,
                        priceIncludesGst: addForm.priceIncludesGst || undefined,
                        imageBase64: addForm.imageBase64 || undefined,
                      });
                      toast('Product added successfully', 'success');
                    }
                    closeAddModal();
                    api.products.list(debouncedBarcodeSearch || undefined).then(setProducts);
                  } catch (err) {
                    toast((err as Error).message, 'error');
                  } finally {
                    setAddSubmitting(false);
                  }
                }}
                className="space-y-4"
              >
                <div>
                  <label className="text-xs font-bold text-gray-400 uppercase">Name</label>
                  <input
                    required
                    value={addForm.name}
                    onChange={e => setAddForm({ ...addForm, name: e.target.value })}
                    className="w-full mt-1 px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-400 uppercase">Photo (optional)</label>
                  <div className="mt-1 flex items-center gap-3">
                    <ProductThumb name={addForm.name || 'Product'} src={addForm.imageBase64 || null} size={56} />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <input
                        type="file"
                        accept="image/*"
                        className="block w-full text-xs text-gray-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-gray-100 file:text-gray-700 hover:file:bg-gray-200"
                        onChange={e => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          void fileToProductImageDataUrl(file)
                            .then(imageBase64 => setAddForm(f => ({ ...f, imageBase64 })))
                            .catch(err => toast((err as Error).message, 'error'));
                        }}
                      />
                      <div className="flex items-center gap-2">
                        {addForm.imageBase64 ? (
                          <>
                            <button
                              type="button"
                              className="text-xs font-medium text-rose-500"
                              onClick={() => setAddForm(f => ({ ...f, imageBase64: '' }))}
                            >
                              Remove photo
                            </button>
                            <button
                              type="button"
                              disabled={scanningPhoto}
                              className={cn(
                                'text-xs font-bold inline-flex items-center gap-1 px-2 py-1 rounded-lg',
                                scanningPhoto
                                  ? 'text-brand animate-pulse'
                                  : 'text-gray-500 hover:text-brand hover:bg-gray-100',
                              )}
                              onClick={async () => {
                                if (!addForm.imageBase64) return;
                                setScanningPhoto(true);
                                try {
                                  const blob = await fetch(addForm.imageBase64).then(r => r.blob());
                                  const formData = new FormData();
                                  formData.append('photo', blob, 'product.jpg');
                                  const headers: Record<string, string> = {
                                    'X-Correlation-ID': ensureCorrelationId(),
                                    'X-DG-Client': serviceCloudClientHeader() || appClientHeader(),
                                  };
                                  const token = session.getToken();
                                  const tenantId = session.getTenantId();
                                  if (token) headers.Authorization = `Bearer ${token}`;
                                  if (tenantId) headers['X-Tenant-ID'] = tenantId;
                                  const res = await fetch(resolveApiUrl('/api/products/scan-photo'), {
                                    method: 'POST',
                                    headers,
                                    body: formData,
                                  });
                                  if (!res.ok) {
                                    const err = await res.json().catch(() => ({}));
                                    toast((err as { error?: string }).error || 'Scan failed', 'error');
                                    return;
                                  }
                                  const data = (await res.json()) as {
                                    name?: string;
                                    description?: string;
                                    mrp?: number;
                                    hsnCode?: string;
                                    gstRate?: number;
                                    packSize?: number;
                                    packName?: string;
                                    barcodeNumber?: string;
                                    expiryDate?: string;
                                    batchNumber?: string;
                                  };
                                  setAddForm(f => ({
                                    ...f,
                                    name: data.name || f.name,
                                    description: data.description || f.description,
                                    price: data.mrp || f.price,
                                    hsnCode: data.hsnCode || f.hsnCode,
                                    gstRate: data.gstRate ?? f.gstRate,
                                    packSize: data.packSize || f.packSize,
                                    packName: data.packName || f.packName,
                                    barcodePrefix: /^\d{8,14}$/.test((data.barcodeNumber || '').trim())
                                      ? f.barcodePrefix
                                      : data.barcodeNumber || f.barcodePrefix,
                                    shelfBarcode: /^\d{8,14}$/.test((data.barcodeNumber || '').trim())
                                      ? (data.barcodeNumber || '').trim()
                                      : f.shelfBarcode,
                                  }));
                                  toast('Product details filled from photo', 'success');
                                } catch (err) {
                                  toast((err as Error).message || 'Scan failed', 'error');
                                } finally {
                                  setScanningPhoto(false);
                                }
                              }}
                            >
                              <ScanLine size={12} />
                              {scanningPhoto ? 'Scanning…' : 'Auto-fill with AI'}
                            </button>
                          </>
                        ) : (
                          <p className="text-[11px] text-gray-400">Upload photo → auto-fill product details with AI</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-400 uppercase">Packet barcode</label>
                  <div className="mt-1 flex gap-2">
                    <input
                      value={addForm.shelfBarcode}
                      onChange={e => setAddForm({ ...addForm, shelfBarcode: e.target.value })}
                      onKeyDown={e => {
                        if (e.key === 'Enter') e.preventDefault();
                      }}
                      placeholder="Scan the pack, or type the number"
                      className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand font-mono"
                      autoComplete="off"
                      aria-label="Packet barcode"
                    />
                    <button
                      type="button"
                      onClick={() => setShelfScanOpen(true)}
                      className="shrink-0 px-3 border border-gray-200 rounded-lg text-gray-600 hover:text-brand hover:border-brand"
                      aria-label="Scan packet barcode with camera"
                    >
                      <ScanLine size={18} />
                    </button>
                  </div>
                  <p className="text-[11px] text-gray-400 mt-1">
                    The barcode the brand printed, such as Parle or Chick shampoo. Save it once. Scanning that pack on a
                    bill adds this product.
                  </p>
                </div>
                {!editingProductId &&
                  inventoryTrackingEnabled &&
                  barcodeSystemEnabled &&
                  !isQtyStockUnit(addForm.packName) &&
                  (addForm.packSize > 1 ? addForm.packs : addForm.quantity) > 0 && (
                    <div>
                      <label className="text-xs font-bold text-gray-400 uppercase">Barcode Prefix</label>
                      <input
                        placeholder="e.g. SP, PUMP, A"
                        value={addForm.barcodePrefix}
                        onChange={e => setAddForm({ ...addForm, barcodePrefix: e.target.value })}
                        className="w-full mt-1 px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand font-mono"
                        autoComplete="off"
                      />
                    </div>
                  )}
                {editingProductId && (
                  <p className="text-xs text-gray-500 bg-gray-50 px-3 py-2 rounded-lg">
                    Stock and printed labels stay as they are. Use Add Stock to increase quantity. The packet barcode
                    can be changed here.
                  </p>
                )}
                <div>
                  <label className="text-xs font-bold text-gray-400 uppercase">Description</label>
                  <input
                    placeholder="Product description"
                    value={addForm.description}
                    onChange={e => setAddForm({ ...addForm, description: e.target.value })}
                    className="w-full mt-1 px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-gray-400 uppercase">HSN Code</label>
                    <input
                      value={addForm.hsnCode ?? ''}
                      onChange={e => {
                        const v = e.target.value;
                        const hint = suggestHsnRate(v);
                        setAddForm(f => ({ ...f, hsnCode: v, ...(hint ? { gstRate: hint.rate } : {}) }));
                      }}
                      className="w-full mt-1 px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand font-mono"
                      placeholder="e.g. 8413"
                    />
                    {(() => {
                      const code = (addForm.hsnCode ?? '').replace(/\s/g, '');
                      if (!code) return null;
                      if (!/^\d+$/.test(code))
                        return <p className="text-[11px] text-rose-500 mt-1">HSN must be numeric only</p>;
                      if (![4, 6, 8].includes(code.length))
                        return <p className="text-[11px] text-rose-500 mt-1">HSN must be 4, 6, or 8 digits</p>;
                      const h = suggestHsnRate(code);
                      return h ? (
                        <p className="text-[11px] text-emerald-600 mt-1">
                          → {h.rate}% · {h.label}
                        </p>
                      ) : (
                        <p className="text-[11px] text-amber-500 mt-1">
                          Valid format — not in our database, set GST rate manually
                        </p>
                      );
                    })()}
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-400 uppercase">GST Rate (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={addForm.gstRate ?? 18}
                      onChange={e =>
                        setAddForm({ ...addForm, gstRate: e.target.value === '' ? 18 : Number(e.target.value) })
                      }
                      className="w-full mt-1 px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand"
                    />
                  </div>
                  <label className="flex items-center gap-2 mt-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={addForm.priceIncludesGst}
                      onChange={e => setAddForm({ ...addForm, priceIncludesGst: e.target.checked })}
                      className="rounded text-brand"
                    />
                    <span className="text-xs font-medium text-gray-500">Price includes GST</span>
                  </label>
                </div>

                {/* Unit: Nos / Piece / Box / Bag / Kg */}
                <div>
                  <label className="text-xs font-bold text-gray-400 uppercase mb-2 block">Unit</label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setAddForm({ ...addForm, packSize: 1, packName: 'Nos', packs: 0, loosePieces: 0 })}
                      className={cn(
                        'flex-1 min-w-[4.5rem] py-2.5 rounded-xl font-bold text-sm border transition-all',
                        addForm.packSize <= 1 && addForm.packName === 'Nos'
                          ? 'bg-brand text-white border-brand'
                          : 'border-gray-200 text-gray-600 hover:border-brand',
                      )}
                    >
                      Nos
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setAddForm({ ...addForm, packSize: 1, packName: 'Piece', packs: 0, loosePieces: 0 })
                      }
                      className={cn(
                        'flex-1 min-w-[4.5rem] py-2.5 rounded-xl font-bold text-sm border transition-all',
                        addForm.packSize <= 1 && addForm.packName === 'Piece'
                          ? 'bg-brand text-white border-brand'
                          : 'border-gray-200 text-gray-600 hover:border-brand',
                      )}
                    >
                      Piece
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddForm({ ...addForm, packSize: 1, packName: 'Box', packs: 0, loosePieces: 0 })}
                      className={cn(
                        'flex-1 min-w-[4.5rem] py-2.5 rounded-xl font-bold text-sm border transition-all',
                        addForm.packSize <= 1 && addForm.packName === 'Box'
                          ? 'bg-brand text-white border-brand'
                          : 'border-gray-200 text-gray-600 hover:border-brand',
                      )}
                    >
                      Box
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddForm({ ...addForm, packSize: 1, packName: 'Bag', packs: 0, loosePieces: 0 })}
                      className={cn(
                        'flex-1 min-w-[4.5rem] py-2.5 rounded-xl font-bold text-sm border transition-all',
                        addForm.packSize <= 1 && addForm.packName === 'Bag'
                          ? 'bg-brand text-white border-brand'
                          : 'border-gray-200 text-gray-600 hover:border-brand',
                      )}
                    >
                      Bag
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddForm({ ...addForm, packSize: 1, packName: 'Kg', packs: 0, loosePieces: 0 })}
                      className={cn(
                        'flex-1 min-w-[4.5rem] py-2.5 rounded-xl font-bold text-sm border transition-all',
                        addForm.packSize <= 1 && addForm.packName === 'Kg'
                          ? 'bg-brand text-white border-brand'
                          : 'border-gray-200 text-gray-600 hover:border-brand',
                      )}
                    >
                      Kg
                    </button>
                    {(
                      [
                        ['Packet', 'Packet'],
                        ['Bottle', 'Bottle'],
                        ['L', 'Litre'],
                        ['ml', 'ml'],
                        ['g', 'g'],
                      ] as const
                    ).map(([label, pack]) => (
                      <button
                        key={pack}
                        type="button"
                        onClick={() =>
                          setAddForm({ ...addForm, packSize: 1, packName: pack, packs: 0, loosePieces: 0 })
                        }
                        className={cn(
                          'flex-1 min-w-[4.5rem] py-2.5 rounded-xl font-bold text-sm border transition-all',
                          addForm.packSize <= 1 && addForm.packName === pack
                            ? 'bg-brand text-white border-brand'
                            : 'border-gray-200 text-gray-600 hover:border-brand',
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {addForm.packSize > 1 ? (
                  <>
                    <div>
                      <label className="text-xs font-bold text-gray-400 uppercase">Pieces per Box</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={addForm.packSize || ''}
                        onChange={e => {
                          const v = e.target.value.replace(/[^0-9]/g, '');
                          setAddForm({ ...addForm, packSize: v === '' ? 0 : parseInt(v, 10) });
                        }}
                        onBlur={() => {
                          if (addForm.packSize < 2) setAddForm({ ...addForm, packSize: 2 });
                        }}
                        className="w-full mt-1 px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand"
                        placeholder="e.g. 10, 12, 100"
                      />
                    </div>
                    {!editingProductId && (
                      <>
                        <div>
                          <label className="text-xs font-bold text-gray-400 uppercase">
                            Number of {packUnitWord(addForm.packName || 'Box', true)}
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={10000}
                            value={addForm.packs || ''}
                            onChange={e => setAddForm({ ...addForm, packs: parseInt(e.target.value) || 0 })}
                            className="w-full mt-1 px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                            placeholder="0"
                          />
                          <p className="text-xs text-gray-500 mt-1">
                            Leave 0 to save the product without stock. Add stock later when you buy it.
                          </p>
                          {(addForm.packs || 0) > 0 && (
                            <p className="text-xs text-emerald-600 font-medium mt-1">
                              = {(addForm.packs || 0) * addForm.packSize} pieces ({addForm.packs || 0} ×{' '}
                              {addForm.packSize} pcs)
                            </p>
                          )}
                        </div>
                        {inventoryTrackingEnabled && barcodeSystemEnabled && addForm.packs > 0 && (
                          <p className="text-xs text-gray-500 bg-gray-50 px-3 py-2 rounded-lg">
                            📦 {addForm.packs || 0} barcode labels (1 per {addForm.packName || 'box'}):{' '}
                            <span className="font-mono font-medium">{addForm.barcodePrefix || 'SP'}001</span> to{' '}
                            <span className="font-mono font-medium">
                              {addForm.barcodePrefix || 'SP'}
                              {String(addForm.packs || 1).padStart(3, '0')}
                            </span>
                          </p>
                        )}
                      </>
                    )}
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-bold text-gray-400 uppercase block mb-1">
                          Purchase rate (₹ / {addForm.packName || 'Box'})
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={addForm.costPrice || ''}
                          onChange={e =>
                            setAddForm({ ...addForm, costPrice: e.target.value === '' ? 0 : Number(e.target.value) })
                          }
                          className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                          placeholder="0"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-gray-400 uppercase block mb-1">
                          Selling price (₹ / {addForm.packName || 'Box'})
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={addForm.price || ''}
                          onChange={e =>
                            setAddForm({ ...addForm, price: e.target.value === '' ? 0 : Number(e.target.value) })
                          }
                          className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                          placeholder="0"
                        />
                        {addForm.price > 0 && addForm.packSize > 0 && (
                          <p className="text-[10px] text-gray-400 mt-0.5">
                            = ₹{Math.round(addForm.price / (addForm.packSize || 1))} per piece
                          </p>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    {!editingProductId && (
                      <>
                        <div>
                          <label className="text-xs font-bold text-gray-400 uppercase">Opening stock</label>
                          <input
                            type="number"
                            min={0}
                            max={10000}
                            value={addForm.quantity || ''}
                            onChange={e =>
                              setAddForm({
                                ...addForm,
                                quantity: e.target.value === '' ? 0 : parseInt(e.target.value, 10),
                              })
                            }
                            className="w-full mt-1 px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                            placeholder="0"
                          />
                          <p className="text-xs text-gray-500 mt-1">
                            Leave 0 to only save the product. Stock can be added later from Purchase or Add Stock.
                          </p>
                        </div>
                        {inventoryTrackingEnabled &&
                          barcodeSystemEnabled &&
                          addForm.quantity > 0 &&
                          !isQtyStockUnit(addForm.packName) && (
                            <p className="text-xs text-gray-500 bg-gray-50 px-3 py-2 rounded-lg">
                              Barcodes:{' '}
                              <span className="font-mono font-medium">{addForm.barcodePrefix || 'SP'}001</span> to{' '}
                              <span className="font-mono font-medium">
                                {addForm.barcodePrefix || 'SP'}
                                {String(addForm.quantity || 1).padStart(3, '0')}
                              </span>
                            </p>
                          )}
                      </>
                    )}
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-bold text-gray-400 uppercase">
                          Purchase rate (₹ / {addForm.packName || 'Piece'})
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={addForm.costPrice || ''}
                          onChange={e =>
                            setAddForm({ ...addForm, costPrice: e.target.value === '' ? 0 : Number(e.target.value) })
                          }
                          className="w-full mt-1 px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                          placeholder="0"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-gray-400 uppercase">
                          Selling price (₹ / {addForm.packName || 'Piece'})
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={addForm.price || ''}
                          onChange={e =>
                            setAddForm({ ...addForm, price: e.target.value === '' ? 0 : Number(e.target.value) })
                          }
                          className="w-full mt-1 px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                          placeholder="0"
                        />
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="text-xs font-bold text-gray-400 uppercase">Reward Points</label>
                  <input
                    type="number"
                    min={0}
                    value={addForm.rewardPointsValue || ''}
                    onChange={e =>
                      setAddForm({ ...addForm, rewardPointsValue: e.target.value === '' ? 0 : Number(e.target.value) })
                    }
                    className="w-full mt-1 px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                  />
                </div>
                {warrantyVisible && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-bold text-gray-400 uppercase">Warranty</label>
                      <label className="flex items-center gap-2 cursor-pointer text-xs">
                        <input
                          type="checkbox"
                          checked={addForm.warrantyApplicable}
                          onChange={e => setAddForm({ ...addForm, warrantyApplicable: e.target.checked })}
                          className="rounded text-brand"
                        />
                        <span className={addForm.warrantyApplicable ? 'text-emerald-600 font-bold' : 'text-gray-400'}>
                          {addForm.warrantyApplicable ? 'Applicable' : 'Not applicable'}
                        </span>
                      </label>
                    </div>
                    {addForm.warrantyApplicable && (
                      <input
                        type="number"
                        placeholder="Months"
                        value={addForm.warrantyMonths || ''}
                        onChange={e =>
                          setAddForm({ ...addForm, warrantyMonths: e.target.value === '' ? 0 : Number(e.target.value) })
                        }
                        className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                      />
                    )}
                  </div>
                )}
                <div className="flex gap-2 pt-2">
                  <button type="button" onClick={closeAddModal} className="flex-1 py-2 border rounded-xl font-medium">
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={addSubmitting}
                    className="flex-1 py-2 bg-brand text-white rounded-xl font-bold"
                  >
                    {addSubmitting ? 'Saving...' : editingProductId ? 'Save Changes' : 'Save'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
        {addStockModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/40" onClick={() => setAddStockModal(null)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="relative bg-white w-full max-w-md rounded-2xl shadow-xl p-4 sm:p-6 max-h-[90vh] overflow-y-auto"
            >
              <h3 className="text-lg font-bold mb-2">Add stock to {addStockModal.name}</h3>
              <p className="text-sm text-gray-500 mb-4">
                {isQtyStockUnit(addStockModal.packName) || !barcodeSystemEnabled
                  ? `Adds ${addStockModal.packName || 'qty'} to this product — no barcodes.`
                  : 'New barcodes will continue from where the existing range left off — no overlaps.'}
              </p>
              <form
                onSubmit={async e => {
                  e.preventDefault();
                  const hasPack = (addStockModal.packSize || 1) > 1;
                  const stockQty = hasPack ? addStockForm.packs : addStockForm.quantity;
                  if (!stockQty || stockQty < 1) {
                    toast('Enter quantity', 'error');
                    return;
                  }
                  setAddSubmitting(true);
                  try {
                    await api.products.addStock(addStockModal.id, {
                      quantity: stockQty,
                      barcodeMode: isQtyStockUnit(addStockModal.packName) || !barcodeSystemEnabled ? 'none' : 'prefix',
                      barcodePerBox: hasPack,
                      packSize: addStockModal.packSize,
                    });
                    setAddStockModal(null);
                    api.products.list(debouncedBarcodeSearch || undefined).then(setProducts);
                    toast('Stock added successfully', 'success');
                  } catch (err) {
                    toast((err as Error).message, 'error');
                  } finally {
                    setAddSubmitting(false);
                  }
                }}
                className="space-y-4"
              >
                {(addStockModal.packSize || 1) > 1 ? (
                  <div>
                    <label className="text-xs font-bold text-gray-400 uppercase">
                      Number of {packUnitWord(addStockModal.packName || 'Box', true)} to add
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      value={addStockForm.packs || ''}
                      onChange={e => setAddStockForm({ ...addStockForm, packs: parseInt(e.target.value) || 0 })}
                      className="w-full mt-1 px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                      placeholder="0"
                    />
                    <p className="text-xs text-emerald-600 font-medium mt-1">
                      = {(addStockForm.packs || 0) * (addStockModal.packSize || 1)} pieces ({addStockForm.packs || 0}{' '}
                      {packUnitWord(addStockModal.packName || 'Box', (addStockForm.packs || 0) !== 1)} ×{' '}
                      {addStockModal.packSize} pcs)
                    </p>
                    <p className="text-[10px] text-gray-500 bg-gray-50 px-3 py-2 rounded-lg mt-2">
                      📦 {addStockForm.packs || 0} barcode labels (1 per {addStockModal.packName ?? 'box'})
                    </p>
                  </div>
                ) : (
                  <div>
                    <label className="text-xs font-bold text-gray-400 uppercase">Quantity to add</label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={10000}
                      value={addStockForm.quantity || ''}
                      onChange={e =>
                        setAddStockForm({
                          ...addStockForm,
                          quantity: e.target.value === '' ? 0 : parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full mt-1 px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                    />
                  </div>
                )}
                {addStockModal.barcodeRange && barcodeSystemEnabled && !isQtyStockUnit(addStockModal.packName) && (
                  <p className="text-xs text-gray-500 bg-gray-50 px-3 py-2 rounded-lg">
                    Current range: <span className="font-mono font-medium">{addStockModal.barcodeRange.first}</span> to{' '}
                    <span className="font-mono font-medium">{addStockModal.barcodeRange.last}</span> — new barcodes will
                    continue after <span className="font-mono font-medium">{addStockModal.barcodeRange.last}</span>
                  </p>
                )}
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setAddStockModal(null)}
                    className="flex-1 py-2 border rounded-xl font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={addSubmitting}
                    className="flex-1 py-2 bg-brand text-white rounded-xl font-bold"
                  >
                    {addSubmitting ? 'Adding...' : 'Add stock'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
        {barcodeDetailsModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/40" onClick={() => setBarcodeDetailsModal(null)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="relative bg-white w-full max-w-lg rounded-2xl shadow-xl overflow-hidden max-h-[90vh] overflow-y-auto"
            >
              <div className="p-6 border-b border-gray-100">
                <h3 className="text-lg font-bold flex items-center gap-2">
                  <Barcode size={22} className="text-brand" /> Barcode details — {barcodeDetailsModal.product.name}
                </h3>
                <p className="text-sm text-gray-500 mt-1">Ranges added by date</p>
              </div>
              <div className="max-h-[60vh] overflow-y-auto">
                {barcodeDetailsModal.batches.length === 0 ? (
                  <p className="p-6 text-gray-500 text-center">No barcode history yet.</p>
                ) : (
                  <table className="w-full text-left">
                    <thead className="bg-gray-50 sticky top-0">
                      <tr className="text-xs font-bold text-gray-400 uppercase">
                        <th className="px-6 py-3">Date</th>
                        <th className="px-6 py-3">Barcode range</th>
                        <th className="px-6 py-3">Qty</th>
                        <th className="px-6 py-3"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {barcodeDetailsModal.batches.map((b, i) => (
                        <tr key={i}>
                          <td className="px-6 py-3 text-sm text-gray-600">{formatDate(b.date)}</td>
                          <td className="px-6 py-3 font-mono text-sm">
                            {b.barcodeFirst} – {b.barcodeLast}
                          </td>
                          <td className="px-6 py-3 font-medium">{b.count} units</td>
                          <td className="px-6 py-3">
                            <button
                              type="button"
                              onClick={() => {
                                setLabelPrinterId(barcodeDetailsModal.product.id);
                                setLabelBarcodeRange({ first: b.barcodeFirst, last: b.barcodeLast });
                              }}
                              className="flex items-center gap-1 px-2 py-1 text-xs font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg"
                            >
                              <Printer size={12} /> Print
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
              <div className="p-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setBarcodeDetailsModal(null)}
                  className="w-full py-2 border border-gray-200 rounded-xl font-medium hover:bg-gray-50"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {productToDelete && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setProductToDelete(null)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden p-8"
            >
              <div className="flex flex-col items-center text-center">
                <div className="w-16 h-16 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mb-6">
                  <AlertCircle size={32} />
                </div>
                <h3 className="text-2xl font-bold mb-2">Delete Product?</h3>
                <p className="text-gray-500 mb-8">
                  Are you sure you want to delete{' '}
                  <span className="font-bold text-gray-900">"{productToDelete.name}"</span>? This action cannot be
                  undone.
                </p>
                <div className="flex gap-4 w-full">
                  <button
                    onClick={() => setProductToDelete(null)}
                    className="flex-1 px-6 py-3 bg-gray-100 text-gray-600 rounded-xl font-bold hover:bg-gray-200 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDelete}
                    className="flex-1 px-6 py-3 bg-rose-600 text-white rounded-xl font-bold hover:bg-rose-700 transition-colors shadow-lg shadow-rose-600/20"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {metalIntakeOpen && (
        <MetalIntakeModal
          products={products}
          onClose={() => setMetalIntakeOpen(false)}
          onCreated={result => {
            setMetalIntakeOpen(false);
            api.products
              .list()
              .then(setProducts)
              .catch(() => undefined);
            setLabelPrinterId(result.productId);
            setLabelBarcodeRange({ first: result.barcode, last: result.barcode });
          }}
        />
      )}
      {labelPrinterId && (
        <BarcodeLabelPrinter
          productId={labelPrinterId}
          barcodeRange={labelBarcodeRange}
          jewelleryMode={metalMode}
          onClose={() => {
            setLabelPrinterId(null);
            setLabelBarcodeRange(undefined);
          }}
        />
      )}
      {csvImportOpen && (
        <CsvImport
          templateName="products"
          itemLabel="products"
          columns={[
            { key: 'name', label: 'Product Name', required: true },
            { key: 'price', label: 'Price (per piece or per box)', required: true },
            { key: 'costPrice', label: 'Cost (what you paid)' },
            { key: 'barcodePrefix', label: 'Barcode Prefix (Piece/Nos only)' },
            { key: 'quantity', label: 'Quantity (pieces, boxes, bags, kg)', required: true },
            { key: 'packSize', label: 'Pieces per Box (leave empty for single piece product)' },
            { key: 'packName', label: 'Unit (Bag/Box/Kg = qty; Piece/Nos = barcodes)' },
            { key: 'description', label: 'Description' },
            { key: 'hsnCode', label: 'HSN Code' },
            { key: 'gstRate', label: 'GST Rate (%)' },
            { key: 'priceIncludesGst', label: 'Price Incl GST (Y/N)' },
            { key: 'batchNumber', label: 'Batch / lot' },
            { key: 'expiryDate', label: 'Expiry (YYYY-MM-DD)' },
            { key: 'warrantyMonths', label: 'Warranty Months' },
            { key: 'rewardPoints', label: 'Reward Points' },
          ]}
          existingNames={products.map(p => p.name)}
          onClose={() => {
            setCsvImportOpen(false);
            api.products
              .list()
              .then(setProducts)
              .catch(() => {});
          }}
          onImport={async rows => {
            try {
              const items = rows.map(r => ({
                name: r.name,
                price: Number(r.price) || 0,
                quantity: Number(r.quantity) || 0,
                barcodePrefix: r.barcodePrefix || undefined,
                description: r.description || undefined,
                hsnCode: r.hsnCode || undefined,
                gstRate: r.gstRate ? Number(r.gstRate) : r.hsnCode ? suggestHsnRate(r.hsnCode)?.rate : undefined,
                packSize: Number(r.packSize) || 1,
                packName: r.packName || undefined,
                priceIncludesGst: r.priceIncludesGst?.toUpperCase() === 'Y' || r.priceIncludesGst === 'true',
                costPrice: r.costPrice ? Number(r.costPrice) : undefined,
                batchNumber: r.batchNumber || undefined,
                expiryDate: r.expiryDate || undefined,
                warrantyMonths: r.warrantyMonths ? Number(r.warrantyMonths) : undefined,
                rewardPointsValue: r.rewardPoints ? Number(r.rewardPoints) : undefined,
              }));
              const result = await fetchApi<{ success: number; errors: string[] }>('/products/batch', {
                method: 'POST',
                body: JSON.stringify({ items }),
              });
              return { success: result.success, errors: result.errors };
            } catch (err) {
              return {
                success: 0,
                errors: [err instanceof Error ? err.message : 'Import failed — no products were added'],
              };
            }
          }}
        />
      )}
      {shelfScanOpen && (
        <BarcodeScanner
          onScan={code => {
            setAddForm(f => ({ ...f, shelfBarcode: code.trim() }));
            setShelfScanOpen(false);
          }}
          onClose={() => setShelfScanOpen(false)}
        />
      )}
      {ConfirmRenderer}
    </motion.div>
  );
}
