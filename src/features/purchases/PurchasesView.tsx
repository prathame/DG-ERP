import { WebDocumentEditor } from '../../../apps/web/features/billing/WebDocumentEditor';
import { DesktopDocumentEditor } from '../../../apps/desktop/src/features/billing/DesktopDocumentEditor';
import { MobileDocumentEditor } from '../../../apps/mobile/src/features/billing/MobileDocumentEditor';
import { PurchaseReturnDialog } from './components/PurchaseReturnDialog';
import { WebPurchaseDetail } from '../../../apps/web/features/purchases/WebPurchaseDetail';
import { DesktopPurchaseDetail } from '../../../apps/desktop/src/features/purchases/DesktopPurchaseDetail';
import { MobilePurchaseDetail } from '../../../apps/mobile/src/features/purchases/MobilePurchaseDetail';
import { RecordEditorDialog } from '../masters/components/RecordEditorDialog';
import { WebSupplierHistory } from '../../../apps/web/features/purchases/WebSupplierHistory';
import { WebPurchasesModule } from '../../../apps/web/features/purchases/WebPurchasesModule';
import { isElectronAppShell, isMobileAppShell } from '../../lib/mobileAppShell';
import React, { Fragment, useState, useEffect, useId } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ShoppingBag,
  Plus,
  Pencil,
  ArrowLeft,
  Search,
  IndianRupee,
  Trash2,
  Receipt,
  Truck,
  UserPlus,
  Printer,
  Undo2,
  Upload,
  ScanLine,
} from 'lucide-react';
import { cn, formatDate, exportToCsv, getTabLabel, openPrintWindow, printBillInWindow } from '../../lib/utils';
import { generatePurchaseSelfInvoiceHtml, generatePurchaseBillHtml } from '../../lib/billTemplates';
import { useBusinessConfig } from '../../lib/businessTypeConfig';
import { isDesktopGlassUi } from '../../lib/desktopGlass';
import { isServicePhoneUx, serviceCloudClientHeader } from '../../platforms/service-cloud/mode';
import { api, fetchApi } from '../../api';
import { resolveApiUrl } from '../../platforms/shared';
import { ensureCorrelationId } from '../../lib/logger';
import { appClientHeader } from '../../lib/deviceId';
import type { Product } from '../../types';
import { purchaseUnitPrices } from '../../lib/gstInclusivePrice';
import { SearchSelect } from '../../components/ui/SearchSelect';
import { QuickAddProductModal } from '../../components/ui/QuickAddProductModal';
import { supplierMatchesPurchaseSearch } from '../../lib/purchaseSearch';
import { localDateISO } from '../../lib/reportingPeriod';
import { CsvImport } from '../../components/ui/CsvImport';

function purchaseUnitCost(rowCost: string, product?: Product): number {
  if (rowCost) return parseFloat(rowCost) || 0;
  const buy = Number(product?.costPrice);
  if (buy > 0) return buy;
  return Number(product?.price) || 0;
}

type PurchaseRow = {
  productId: string;
  productQuery: string;
  quantity: number;
  packs: number;
  loosePieces: number;
  costPrice: string;
  withGst: boolean;
  lotNumber: string;
  expiryDate: string;
};

const emptyPurchaseRow = (): PurchaseRow => ({
  productId: '',
  productQuery: '',
  quantity: 1,
  packs: 0,
  loosePieces: 0,
  costPrice: '',
  withGst: true,
  lotNumber: '',
  expiryDate: '',
});

function applyProductToRow(row: PurchaseRow, productId: string, products: Product[]): PurchaseRow {
  const prod = products.find(x => x.id === productId);
  const cost = prod && Number(prod.costPrice) > 0 ? String(prod.costPrice) : '';
  return {
    ...row,
    productId,
    productQuery: prod?.name ?? row.productQuery,
    costPrice: productId ? cost : '',
    withGst: prod ? Number(prod.gstRate) > 0 : true,
  };
}

function linePurchase(row: PurchaseRow, p: Product | undefined, isRcm: boolean) {
  const ps = p?.packSize ?? 1;
  const actualQty = ps > 1 ? row.packs * ps + row.loosePieces : row.quantity;
  const entered = purchaseUnitCost(row.costPrice, p);
  const unit = purchaseUnitPrices({
    enteredCost: entered,
    gstRate: p?.gstRate,
    withGst: row.withGst || isRcm,
    priceIncludesGst: !!p?.priceIncludesGst,
    isRcm,
  });
  const qty = actualQty || 0;
  return {
    actualQty: qty,
    unit,
    gross: unit.cost * qty,
    gst: unit.gst * qty,
    billed: (isRcm ? unit.cost : unit.billed) * qty,
  };
}
import {
  useToast,
  LoadingSpinner,
  PaidBadge,
  isBillFullyPaid,
  AppModal,
  ModalActions,
  ModalActionButton,
  FormGrid,
  FormField,
  formControlClass,
  LineItemCard,
  type LineItemCardField,
  MobilePillTabs,
  MobileListRow,
  MobileEmptyState,
  MobileFab,
} from '../../components/ui';
import { useEscapeKey } from '../../lib/useEscapeKey';
import { useConfirm } from '../../hooks/useConfirm';
import { DesktopPurchasesModule } from '../../../apps/desktop/src/features/purchases/DesktopPurchasesModule';
import { BooksExpensesHint } from './BooksExpensesHint';
import type { CreateLaunch } from '../../lib/quickAdd';
import { matchByName, parsePrefillQty, prefillProductName, prefillSupplierName } from '../../lib/aiFormPrefill';
import { session } from '../../lib/session';

interface Supplier {
  id: string;
  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  address?: string;
  gstNumber?: string | null;
}
interface PurchaseBatch {
  batchId: string;
  supplierId: string;
  supplierName: string;
  purchaseDate: string;
  productNames: string[];
  total: number;
  billValue: number;
  amountPaid: number;
  balanceRemaining: number;
  isRcm?: boolean;
  invoiceNumber?: string | null;
}

export function PurchasesView({
  accessLevel = 'full',
  onOpenAccountsStatement,
  launchCreate,
  launchPrefill,
  onLaunchConsumed,
}: {
  accessLevel?: 'hidden' | 'view' | 'print' | 'full';
  /** Deep-link into Accounts (e.g. pnl, cashbook) when Books expenses live there. */
  onOpenAccountsStatement?: (tab: string) => void;
  launchCreate?: CreateLaunch | null;
  launchPrefill?: Record<string, string> | null;
  onLaunchConsumed?: () => void;
} = {}) {
  const canEdit = accessLevel === 'full';
  const { toast } = useToast();
  const cfg = useBusinessConfig();
  const desktopGlass = isDesktopGlassUi(cfg.type);
  const purchaseEditorId = useId();
  const mobilePurchaseEditor = isMobileAppShell();
  const PurchaseEditor = mobilePurchaseEditor
    ? MobileDocumentEditor
    : isElectronAppShell()
      ? DesktopDocumentEditor
      : WebDocumentEditor;
  const [supplierCreating, setSupplierCreating] = useState(false);
  const PurchaseDetail = isMobileAppShell()
    ? MobilePurchaseDetail
    : isElectronAppShell()
      ? DesktopPurchaseDetail
      : WebPurchaseDetail;
  const PurchasesModule = isElectronAppShell() ? DesktopPurchasesModule : WebPurchasesModule;
  const servicePhoneUx = isServicePhoneUx(cfg.type);
  const purchasesLabel = getTabLabel('purchases', 'Purchases & Expenses');
  const { confirm, ConfirmRenderer } = useConfirm();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [batches, setBatches] = useState<PurchaseBatch[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [batchDetail, setBatchDetail] = useState<Record<string, unknown> | null>(null);
  const [loadedBatchId, setLoadedBatchId] = useState<string | null>(null);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchLoadError, setBatchLoadError] = useState<string | null>(null);
  const [batchReload, setBatchReload] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [purchasePrefill, setPurchasePrefill] = useState<Record<string, string> | null>(null);
  const [supplierModal, setSupplierModal] = useState(false);
  const [supplierCsvOpen, setSupplierCsvOpen] = useState(false);
  const [scanningBill, setScanningBill] = useState(false);
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);
  const [booksDeskReady, setBooksDeskReady] = useState(false);
  const emptySupplierForm = () => ({
    name: '',
    contactPerson: '',
    phone: '',
    email: '',
    address: '',
    gstNumber: '',
  });
  const [supplierForm, setSupplierForm] = useState(emptySupplierForm);
  const [purchaseForm, setPurchaseForm] = useState({
    supplierId: '',
    date: localDateISO(),
    amountPaid: '',
    invoiceNumber: '',
    isRcm: false,
  });
  const [purchaseRows, setPurchaseRows] = useState<PurchaseRow[]>([emptyPurchaseRow()]);
  const [supplierQuery, setSupplierQuery] = useState('');
  const [quickAddProduct, setQuickAddProduct] = useState<{ idx: number; name: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [returnTarget, setReturnTarget] = useState<{
    batchId: string;
    title: string;
    items: { productId: string; name: string; maxQty: number; qty: number }[];
  } | null>(null);
  const [returnBusy, setReturnBusy] = useState(false);
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'unpaid' | 'paid'>('unpaid');
  const [searchText, setSearchText] = useState('');
  const [section, setSection] = useState<'purchases' | 'expenses'>('purchases');

  useEffect(() => {
    if (launchCreate !== 'purchase') return;
    setSection('purchases');
    setPurchasePrefill(launchPrefill ?? null);
    setModalOpen(true);
    onLaunchConsumed?.();
  }, [launchCreate, launchPrefill, onLaunchConsumed]);

  useEffect(() => {
    if (!modalOpen || !purchasePrefill) return;
    const sname = prefillSupplierName(purchasePrefill);
    const pname = prefillProductName(purchasePrefill);
    const qty = parsePrefillQty(purchasePrefill.qty);
    if (sname) {
      const sup = matchByName<Supplier>(suppliers, sname);
      if (sup) setPurchaseForm(f => ({ ...f, supplierId: sup.id }));
      setSupplierQuery(sname);
    }
    if (pname) {
      const p = matchByName<Product>(products, pname);
      setPurchaseRows([
        p
          ? applyProductToRow({ ...emptyPurchaseRow(), quantity: qty }, p.id, products)
          : { ...emptyPurchaseRow(), productQuery: pname, quantity: qty },
      ]);
    }
  }, [modalOpen, purchasePrefill, suppliers, products]);

  const [expenses, setExpenses] = useState<
    {
      id: string;
      category: string;
      description?: string;
      amount: number;
      expenseDate: string;
      paymentMethod: string;
      notes?: string;
      source?: 'ops' | 'books';
    }[]
  >([]);
  const [expenseModal, setExpenseModal] = useState(false);
  const [expenseSubmitting, setExpenseSubmitting] = useState(false);
  const [expenseForm, setExpenseForm] = useState({
    category: '',
    description: '',
    amount: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'Cash',
    notes: '',
  });
  const expenseCategories = [
    'Electricity',
    'Rent',
    'Petrol / Diesel',
    'Phone / Internet',
    'Office Supplies',
    'Repairs & Maintenance',
    'Transport / Freight',
    'Insurance',
    'Packaging',
    'Marketing',
    'Legal / Professional',
    'Miscellaneous',
  ];
  const [paymentModal, setPaymentModal] = useState<{
    batchId: string;
    supplierId: string;
    billValue: number;
    balanceRemaining: number;
  } | null>(null);
  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'Cash',
    referenceNumber: '',
    notes: '',
  });
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const [financeMap, setFinanceMap] = useState<
    Record<string, { totalPurchasedValue: number; totalPaid: number; balance: number }>
  >({});
  const [loadError, setLoadError] = useState<string | null>(null);

  const closePurchaseModal = () => {
    if (submitting || supplierCreating) return;
    setModalOpen(false);
    setPurchasePrefill(null);
  };

  const handleCsvImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = reader.result as string;
      const lines = text.split(/\r?\n/).filter(l => l.trim());
      if (lines.length < 2) {
        toast('CSV needs a header row + data rows', 'error');
        return;
      }
      const hdrs = lines[0].split(',').map(h =>
        h
          .trim()
          .replace(/^\uFEFF/, '')
          .replace(/^"|"$/g, '')
          .toLowerCase(),
      );
      const nameIdx = hdrs.findIndex(h => h.includes('product') || h === 'name');
      const qtyIdx = hdrs.findIndex(h => h.includes('quantity') || h === 'qty');
      const costIdx = hdrs.findIndex(h => h.includes('cost') || h.includes('price'));
      const gstIdx = hdrs.findIndex(h => h.includes('gst') || h.includes('withgst'));
      const lotIdx = hdrs.findIndex(h => h.includes('lot') || h.includes('batch'));
      const expiryIdx = hdrs.findIndex(h => h.includes('expiry'));
      if (nameIdx < 0) {
        toast('CSV needs a "productName" or "name" column', 'error');
        return;
      }
      const rows: PurchaseRow[] = [];
      let skipped = 0;
      for (let i = 1; i < lines.length; i++) {
        const vals = lines[i].split(',').map(v => v.trim().replace(/^"|"$/g, ''));
        const pName = vals[nameIdx]?.trim();
        if (!pName) continue;
        const p = products.find(x => x.name.toLowerCase() === pName.toLowerCase());
        if (!p) {
          skipped++;
          continue;
        }
        let row = applyProductToRow(emptyPurchaseRow(), p.id, products);
        const qty = qtyIdx >= 0 ? Number(vals[qtyIdx]) || 1 : 1;
        const ps = p.packSize && p.packSize > 1 ? p.packSize : 1;
        if (ps > 1) {
          row = { ...row, packs: Math.floor(qty / ps), loosePieces: qty % ps };
        } else {
          row = { ...row, quantity: qty };
        }
        if (costIdx >= 0 && vals[costIdx]) row = { ...row, costPrice: vals[costIdx] };
        if (gstIdx >= 0) row = { ...row, withGst: vals[gstIdx]?.toUpperCase() !== 'N' };
        if (lotIdx >= 0 && vals[lotIdx]) row = { ...row, lotNumber: vals[lotIdx] };
        if (expiryIdx >= 0 && vals[expiryIdx]) row = { ...row, expiryDate: vals[expiryIdx] };
        rows.push(row);
      }
      if (rows.length > 0) {
        setPurchaseRows(rows);
        setModalOpen(true);
        toast(`${rows.length} products loaded${skipped ? `, ${skipped} not found` : ''}`, 'success');
      } else {
        toast(`No matching products found (${skipped} skipped)`, 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleBillScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setScanningBill(true);
    try {
      const applyScannedItems = (data: {
        supplierName?: string;
        invoiceNumber?: string;
        items?: { productName: string; quantity: number; rate: number; gstPercent?: number | null }[];
      }) => {
        if (!data.items?.length) {
          toast('No items found in bill', 'error');
          return;
        }
        const rows: PurchaseRow[] = [];
        let matched = 0,
          unmatched = 0;
        for (const item of data.items) {
          const p = products.find(x => x.name.toLowerCase() === item.productName.toLowerCase());
          if (!p) {
            unmatched++;
            continue;
          }
          let row = applyProductToRow(emptyPurchaseRow(), p.id, products);
          const qty = item.quantity || 1;
          const ps = p.packSize && p.packSize > 1 ? p.packSize : 1;
          if (ps > 1) {
            row = { ...row, packs: Math.floor(qty / ps), loosePieces: qty % ps };
          } else {
            row = { ...row, quantity: qty };
          }
          if (item.rate) row = { ...row, costPrice: String(item.rate) };
          if (item.gstPercent != null) row = { ...row, withGst: true };
          rows.push(row);
          matched++;
        }
        if (rows.length > 0) {
          setPurchaseRows(rows);
          setModalOpen(true);
          toast(`Scanned ${matched} items${unmatched ? `, ${unmatched} not found in inventory` : ''}`, 'success');
        } else {
          toast(`None of the ${data.items.length} bill items matched your inventory`, 'error');
        }
        if (data.invoiceNumber) setPurchaseForm(f => ({ ...f, invoiceNumber: data.invoiceNumber! }));
        if (data.supplierName) {
          const sup = suppliers.find(s => s.name.toLowerCase() === data.supplierName!.toLowerCase());
          if (sup) setPurchaseForm(f => ({ ...f, supplierId: sup.id }));
        }
      };

      const form = new FormData();
      form.append('bill', file);
      const headers: Record<string, string> = {
        'X-Correlation-ID': ensureCorrelationId(),
        'X-DG-Client': serviceCloudClientHeader() || appClientHeader(),
      };
      const token = session.getToken();
      const tenantId = session.getTenantId();
      if (token) headers.Authorization = `Bearer ${token}`;
      if (tenantId) headers['X-Tenant-ID'] = tenantId;

      let serverOk = false;
      try {
        const res = await fetch(resolveApiUrl('/api/purchases/scan-bill'), {
          method: 'POST',
          headers,
          body: form,
        });
        if (res.ok) {
          const data = await res.json();
          applyScannedItems(data as Parameters<typeof applyScannedItems>[0]);
          serverOk = true;
        }
      } catch {
        /* offline */
      }

      if (!serverOk) {
        toast('Using offline scan (Tesseract OCR)...', 'info');
        const { createWorker } = await import('tesseract.js');
        const worker = await createWorker('eng');
        const imgUrl = URL.createObjectURL(file);
        const {
          data: { text },
        } = await worker.recognize(imgUrl);
        URL.revokeObjectURL(imgUrl);
        await worker.terminate();
        const ocrLines = text
          .split('\n')
          .map(l => l.trim())
          .filter(Boolean);
        const items: { productName: string; quantity: number; rate: number }[] = [];
        for (const line of ocrLines) {
          for (const p of products) {
            if (line.toLowerCase().includes(p.name.toLowerCase().slice(0, 15))) {
              const nums =
                line
                  .match(/[\d,]+\.?\d*/g)
                  ?.map(n => parseFloat(n.replace(/,/g, '')))
                  .filter(n => n > 0) || [];
              items.push({ productName: p.name, quantity: nums[0] || 1, rate: nums[1] || 0 });
              break;
            }
          }
        }
        applyScannedItems({ items });
      }
    } catch (err) {
      toast((err as Error).message || 'Bill scan failed', 'error');
    } finally {
      setScanningBill(false);
    }
  };

  const closeSupplierModal = () => {
    setSupplierModal(false);
    setEditingSupplierId(null);
    setSupplierForm(emptySupplierForm());
  };

  const openAddSupplier = () => {
    setEditingSupplierId(null);
    setSupplierForm(emptySupplierForm());
    setSupplierModal(true);
  };

  const openEditSupplier = (s: Supplier) => {
    setEditingSupplierId(s.id);
    setSupplierForm({
      name: s.name || '',
      contactPerson: s.contactPerson || '',
      phone: s.phone || '',
      email: s.email || '',
      address: s.address || '',
      gstNumber: s.gstNumber || '',
    });
    setSupplierModal(true);
  };

  useEscapeKey(() => {
    if (paymentModal) {
      setPaymentModal(null);
      return true;
    }
    if (supplierCsvOpen) {
      setSupplierCsvOpen(false);
      return true;
    }
    if (supplierModal) {
      closeSupplierModal();
      return true;
    }
    if (modalOpen) {
      closePurchaseModal();
      return true;
    }
    if (selectedBatchId) {
      if (batches.filter(batch => batch.supplierId === selectedSupplierId).length <= 1) setSelectedSupplierId(null);
      setBatchDetail(null);
      setSelectedBatchId(null);
      return true;
    }
    return false;
  });

  const load = () => {
    setLoadError(null);
    Promise.all([
      fetchApi<Supplier[]>('/suppliers'),
      fetchApi<PurchaseBatch[]>('/purchases/batches'),
      api.products.list(),
    ])
      .then(([s, b, p]) => {
        setSuppliers(s);
        setBatches(b);
        setProducts(p);
      })
      .then(() => {
        fetchApi<{ supplierId: string; totalPurchasedValue: number; totalPaid: number; balance: number }[]>(
          '/supplier-finance/summary',
        )
          .then(fs => {
            const m: Record<string, { totalPurchasedValue: number; totalPaid: number; balance: number }> = {};
            for (const f of fs)
              m[f.supplierId] = {
                totalPurchasedValue: Number(f.totalPurchasedValue) || 0,
                totalPaid: Number(f.totalPaid) || 0,
                balance: Number(f.balance) || 0,
              };
            setFinanceMap(m);
          })
          .catch(() => {});
      })
      .catch(err => setLoadError(err.message || 'Failed to load data'))
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    setLoading(true);
    load();
  }, []);
  useEffect(() => {
    let cancelled = false;
    fetchApi<{ ledgers?: number; vouchers?: number }>('/books/summary')
      .then(s => {
        if (!cancelled) setBooksDeskReady((Number(s?.ledgers) || 0) + (Number(s?.vouchers) || 0) > 0);
      })
      .catch(() => {
        if (!cancelled) setBooksDeskReady(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (section === 'expenses')
      api.expenses
        .list()
        .then(setExpenses)
        .catch(() => {});
  }, [section]);

  // Selection owns loading, so late responses cannot replace another purchase.
  useEffect(() => {
    if (!selectedBatchId) return;
    let active = true;
    setBatchLoading(true);
    setBatchLoadError(null);
    setBatchDetail(null);
    setLoadedBatchId(null);
    fetchApi(`/purchases/batch/${selectedBatchId}`)
      .then(detail => {
        if (!active) return;
        if (!detail || typeof detail !== 'object') throw new Error('Unable to load purchase details');
        setBatchDetail(detail as Record<string, unknown>);
        setLoadedBatchId(selectedBatchId);
      })
      .catch(error => {
        if (active) setBatchLoadError(error instanceof Error ? error.message : 'Unable to load purchase');
      })
      .finally(() => {
        if (active) setBatchLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedBatchId, batchReload]);

  // Keep the existing single-bill shortcut.
  useEffect(() => {
    if (!selectedSupplierId || selectedBatchId) return;
    const supplierBatches = batches.filter(batch => batch.supplierId === selectedSupplierId);
    if (supplierBatches.length === 1) setSelectedBatchId(supplierBatches[0].batchId);
  }, [selectedSupplierId, batches, selectedBatchId]);

  const booksExpensesHint =
    booksDeskReady && section === 'expenses' ? (
      <BooksExpensesHint
        compact={servicePhoneUx || !desktopGlass}
        onOpenProfitLoss={onOpenAccountsStatement ? () => onOpenAccountsStatement('pnl') : undefined}
        onOpenCashBook={onOpenAccountsStatement ? () => onOpenAccountsStatement('cashbook') : undefined}
      />
    ) : null;

  const defaultGstRate = 18;
  const purchaseTotals = purchaseRows.reduce(
    (acc, r) => {
      const p = products.find(x => x.id === r.productId);
      const line = linePurchase(r, p, purchaseForm.isRcm);
      acc.gross += line.gross;
      acc.gst += line.gst;
      acc.billed += line.billed;
      acc.items += line.actualQty;
      return acc;
    },
    { gross: 0, gst: 0, billed: 0, items: 0 },
  );

  const createSupplierFromTypedName = async (name: string) => {
    if (submitting || supplierCreating) return;
    const trimmed = name.trim();
    if (!trimmed) return;
    const existing = suppliers.find(s => s.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) {
      setPurchaseForm(f => ({ ...f, supplierId: existing.id }));
      setSupplierQuery(existing.name);
      return;
    }
    setSupplierCreating(true);
    try {
      const created = (await fetchApi('/suppliers', {
        method: 'POST',
        body: JSON.stringify({ name: trimmed }),
      })) as Supplier;
      toast('Supplier added', 'success');
      setSuppliers(prev => [...prev, created]);
      setPurchaseForm(f => ({ ...f, supplierId: created.id }));
      setSupplierQuery(created.name);
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setSupplierCreating(false);
    }
  };

  const purchaseProductOptions = products
    .filter(pr => pr && pr.id && pr.name)
    .map(pr => ({
      value: pr.id,
      label: pr.name,
      sublabel: `₹${Number(Number(pr.costPrice) > 0 ? pr.costPrice : pr.price || 0).toLocaleString('en-IN')} cost${(pr.packSize ?? 1) > 1 ? ` · ${pr.packName}=${pr.packSize}` : ''}`,
    }));

  const purchaseProductSelect = (row: PurchaseRow, idx: number, variant: 'card' | 'table') => (
    <SearchSelect
      id={`${purchaseEditorId}-${variant}-product-${idx}`}
      disabled={submitting || supplierCreating}
      allowCustom
      value={row.productId}
      inputValue={row.productQuery}
      onInputChange={text =>
        setPurchaseRows(prev =>
          prev.map((r, i) => {
            if (i !== idx) return r;
            const exact = products.find(p => p.name.toLowerCase() === text.trim().toLowerCase());
            if (exact) return applyProductToRow({ ...r, productQuery: text }, exact.id, products);
            return { ...r, productQuery: text, productId: '' };
          }),
        )
      }
      onChange={pid => {
        if (!pid) {
          setPurchaseRows(prev => prev.map((r, i) => (i === idx ? { ...r, productId: '' } : r)));
          return;
        }
        setPurchaseRows(prev => prev.map((r, i) => (i === idx ? applyProductToRow(r, pid, products) : r)));
      }}
      onCreateNew={typed => setQuickAddProduct({ idx, name: typed })}
      placeholder="Type product name…"
      createNewLabel="product"
      customLabel="product"
      emptyHint={products.length === 0 ? 'No products yet — type a name to add one' : undefined}
      options={purchaseProductOptions}
      className="w-full"
    />
  );

  const printPurchaseBill = async (bd: Record<string, unknown>) => {
    const rawItems = (Array.isArray(bd.items) ? bd.items : []) as Record<string, unknown>[];
    if (rawItems.length === 0) {
      toast('This purchase has no line items to print', 'error');
      return;
    }
    const supplier = suppliers.find(s => s.id === String(bd.supplierId || ''));
    const items = rawItems.map(it => {
      const qty = Number(it.quantity) || 0;
      const cost = Number(it.costPrice) || 0;
      const billed = Number(it.billedPrice ?? cost);
      const taxable = Math.round(cost * qty * 100) / 100;
      const total = Math.round(billed * qty * 100) / 100;
      const tax = Math.round((total - taxable) * 100) / 100;
      return {
        name: String(it.productName || 'Item'),
        qty,
        rate: cost,
        gstPercent: it.withGst ? defaultGstRate : 0,
        taxable,
        tax,
        total,
      };
    });
    const subtotal = items.reduce((s, it) => s + it.taxable, 0);
    const taxTotal = items.reduce((s, it) => s + it.tax, 0);
    const grandTotal = Number(bd.billValue) || items.reduce((s, it) => s + it.total, 0);
    const billNo = String(bd.invoiceNumber || '').trim() || `Purchase ${formatDate(String(bd.purchaseDate || ''))}`;
    try {
      const billSettings = ((await api.settings.getBillSettings().catch(() => ({}))) || {}) as Record<string, unknown>;
      const user = (session.getUser() || {}) as {
        companyName?: string;
        address?: string;
        phone?: string;
        email?: string;
        gstNumber?: string;
      };
      const html = generatePurchaseBillHtml({
        invoiceNumber: billNo,
        purchaseDate: String(bd.purchaseDate || ''),
        supplierName: String(bd.supplierName || supplier?.name || 'Supplier'),
        supplierAddress: supplier?.address,
        supplierPhone: supplier?.phone,
        supplierGstin: supplier?.gstNumber,
        items,
        subtotal,
        taxTotal,
        grandTotal,
        paidAmount: Number(bd.amountPaid) || 0,
        outstanding: Number(bd.balanceRemaining) || 0,
        company: {
          companyName: user.companyName,
          address: user.address,
          phone: user.phone,
          email: user.email,
          gstNumber: user.gstNumber,
        },
        billSettings,
      });
      const w = openPrintWindow('Purchase Bill…');
      if (w) printBillInWindow(w, html, billNo);
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!supplierForm.name) {
      toast('Enter supplier name', 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (editingSupplierId) {
        await fetchApi(`/suppliers/${editingSupplierId}`, {
          method: 'PUT',
          body: JSON.stringify(supplierForm),
        });
        toast('Supplier updated', 'success');
      } else {
        await fetchApi('/suppliers', { method: 'POST', body: JSON.stringify(supplierForm) });
        toast('Supplier added', 'success');
      }
      closeSupplierModal();
      load();
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const supplierModalNode = supplierModal ? (
    <RecordEditorDialog
      title={editingSupplierId ? 'Edit supplier' : 'Add supplier'}
      subtitle="Contact and tax details for your purchase records."
      submitLabel={editingSupplierId ? 'Save changes' : 'Add supplier'}
      zIndex={110}
      values={supplierForm}
      fields={[
        { key: 'name', label: 'Supplier name', required: true },
        { key: 'contactPerson', label: 'Contact person' },
        { key: 'phone', label: 'Phone', type: 'tel' },
        { key: 'gstNumber', label: 'GSTIN' },
        { key: 'address', label: 'Address' },
      ]}
      saving={submitting}
      onChange={(key, value) => setSupplierForm(previous => ({ ...previous, [key]: value }))}
      onSubmit={handleSaveSupplier}
      onClose={closeSupplierModal}
    />
  ) : null;

  const supplierCsvNode = supplierCsvOpen ? (
    <CsvImport
      templateName="suppliers"
      itemLabel="suppliers"
      columns={[
        { key: 'name', label: 'Supplier Name', required: true },
        { key: 'contactPerson', label: 'Contact Person' },
        { key: 'phone', label: 'Phone' },
        { key: 'email', label: 'Email' },
        { key: 'address', label: 'Address' },
        { key: 'gstNumber', label: 'GSTIN' },
      ]}
      existingNames={suppliers.map(s => s.name)}
      onClose={() => {
        setSupplierCsvOpen(false);
        load();
      }}
      onImport={async rows => {
        const items = rows.map(r => ({
          name: r.name,
          contactPerson: r.contactPerson || undefined,
          phone: r.phone || undefined,
          email: r.email || undefined,
          address: r.address || undefined,
          gstNumber: r.gstNumber || undefined,
        }));
        const result = await fetchApi('/suppliers/bulk', {
          method: 'POST',
          body: JSON.stringify({ suppliers: items }),
        });
        return result as { success: number; errors: string[] };
      }}
    />
  ) : null;

  const handleCreatePurchase = async () => {
    if (submitting || supplierCreating) return;
    const typedSupplier = supplierQuery.trim();
    let supplierId = purchaseForm.supplierId;
    if (!supplierId && typedSupplier) {
      const existing = suppliers.find(s => s.name.toLowerCase() === typedSupplier.toLowerCase());
      if (existing) supplierId = existing.id;
    }
    if (!supplierId && !typedSupplier) {
      toast('Select a supplier', 'error');
      return;
    }
    const validRows = purchaseRows.filter(r => r.productId && (r.quantity > 0 || r.packs > 0 || r.loosePieces > 0));
    if (validRows.length === 0) {
      toast('Add at least one product', 'error');
      return;
    }
    const paid = parseFloat(purchaseForm.amountPaid) || 0;
    if (paid > purchaseTotals.billed) {
      toast(`Amount paid (₹${paid}) exceeds bill (₹${purchaseTotals.billed})`, 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (!supplierId) {
        const createdSupplier = (await fetchApi('/suppliers', {
          method: 'POST',
          body: JSON.stringify({ name: typedSupplier }),
        })) as Supplier;
        supplierId = createdSupplier.id;
        setSuppliers(prev => [...prev, createdSupplier]);
      }
      const created = (await fetchApi('/purchases/batch', {
        method: 'POST',
        body: JSON.stringify({
          supplierId,
          purchaseDate: purchaseForm.date,
          gstRate: defaultGstRate,
          invoiceNumber: purchaseForm.invoiceNumber || undefined,
          isRcm: purchaseForm.isRcm || undefined,
          amountPaid: paid > 0 ? paid : undefined,
          items: validRows.map(r => {
            const rp = products.find(x => x.id === r.productId);
            const ps = rp?.packSize ?? 1;
            return {
              productId: r.productId,
              quantity: ps > 1 ? r.packs * ps + r.loosePieces : r.quantity,
              costPrice: r.costPrice ? parseFloat(r.costPrice) : undefined,
              withGst: purchaseForm.isRcm ? true : r.withGst,
              gstRate: rp?.gstRate,
              priceIncludesGst: rp?.priceIncludesGst,
              lotNumber: r.lotNumber || undefined,
              expiryDate: r.expiryDate || undefined,
            };
          }),
        }),
      })) as { invoiceNumber?: string | null; isRcm?: boolean };
      setModalOpen(false);
      setPurchasePrefill(null);
      setPurchaseRows([emptyPurchaseRow()]);
      setSupplierQuery('');
      setPurchaseForm({
        supplierId: '',
        date: localDateISO(),
        amountPaid: '',
        invoiceNumber: '',
        isRcm: false,
      });
      load();
      const si = created?.isRcm && created.invoiceNumber ? ` · Self-invoice ${created.invoiceNumber}` : '';
      toast(`Purchase recorded — ${validRows.length} product(s), ${purchaseTotals.items} items${si}`, 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading)
    return (
      <div className="flex items-center justify-center py-20">
        <LoadingSpinner />
      </div>
    );
  if (loadError)
    return (
      <div className="bg-white rounded-xl border border-rose-200 p-12 text-center">
        <p className="text-rose-600 font-medium mb-2">Failed to load purchases</p>
        <p className="text-sm text-gray-500 mb-4">{loadError}</p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            load();
          }}
          className="px-4 py-2 bg-brand text-white rounded-xl text-sm font-bold hover:bg-brand-dark"
        >
          Retry
        </button>
      </div>
    );

  // Supplier list with finance
  const supplierStats = suppliers
    .map(s => {
      const f = financeMap[s.id];
      const sBatches = batches.filter(b => b.supplierId === s.id);
      const lastOrderDate = sBatches.reduce<string | null>((latest, b) => {
        if (!latest || b.purchaseDate > latest) return b.purchaseDate;
        return latest;
      }, null);
      return {
        ...s,
        totalPurchased: f?.totalPurchasedValue ?? 0,
        totalPaid: f?.totalPaid ?? 0,
        balance: f?.balance ?? 0,
        batchCount: sBatches.length,
        lastOrderDate,
      };
    })
    .filter(s => {
      const isPaid = s.balance <= 0 && s.totalPurchased > 0;
      if (paymentFilter === 'paid') {
        if (!isPaid) return false;
      } else if (paymentFilter === 'unpaid') {
        if (s.totalPurchased > 0 && isPaid) return false;
        if (s.totalPurchased === 0 && s.batchCount === 0) return false;
      }
      if (
        !supplierMatchesPurchaseSearch(
          s.name,
          batches.filter(b => b.supplierId === s.id),
          searchText,
        )
      )
        return false;
      return true;
    });

  const openExpenseModal = () => {
    setExpenseForm({
      category: '',
      description: '',
      amount: '',
      expenseDate: new Date().toISOString().slice(0, 10),
      paymentMethod: 'Cash',
      notes: '',
    });
    setExpenseModal(true);
  };

  const deleteExpense = async (id: string) => {
    if (!(await confirm({ message: 'Delete this expense? This cannot be undone.' }))) return;
    try {
      await api.expenses.delete(id);
      toast('Deleted', 'success');
      api.expenses.list().then(setExpenses);
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  const deleteSupplier = async (id: string, name: string) => {
    if (
      !(await confirm({
        title: 'Delete supplier',
        message: `Delete ${name}? Their purchase bills will also be removed. This cannot be undone.`,
        confirmLabel: 'Delete',
        variant: 'danger',
      }))
    )
      return;
    try {
      await fetchApi(`/suppliers/${id}`, { method: 'DELETE' });
      toast('Supplier deleted', 'success');
      if (selectedSupplierId === id) setSelectedSupplierId(null);
      load();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  // Selected supplier view
  if (selectedSupplierId) {
    const supplierBatches = batches.filter(b => b.supplierId === selectedSupplierId);
    const supplierName =
      supplierBatches[0]?.supplierName ?? suppliers.find(s => s.id === selectedSupplierId)?.name ?? 'Supplier';

    if (selectedBatchId && (!batchDetail || loadedBatchId !== selectedBatchId))
      return (
        <section className="business-sheet business-empty" aria-busy={batchLoading}>
          <div className="business-actions">
            <button
              type="button"
              onClick={() => {
                setSelectedBatchId(null);
                setBatchDetail(null);
                if (supplierBatches.length <= 1) setSelectedSupplierId(null);
              }}
            >
              Back to purchases
            </button>
          </div>
          {batchLoadError ? (
            <>
              <p role="alert">{batchLoadError}</p>
              <div className="business-actions">
                <button type="button" onClick={() => setBatchReload(value => value + 1)}>
                  Retry loading purchase
                </button>
              </div>
            </>
          ) : (
            <p role="status">Loading purchase details…</p>
          )}
        </section>
      );

    if (selectedBatchId && batchDetail) {
      const bd = batchDetail;
      return (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
          <PurchaseDetail
            supplierName={supplierName}
            invoiceNumber={String(bd.invoiceNumber || '')}
            purchaseDate={formatDate(bd.purchaseDate as string)}
            isRcm={Boolean(bd.isRcm)}
            paid={isBillFullyPaid(Number(bd.billValue), Number(bd.balanceRemaining))}
            quantity={Number(bd.total) || 0}
            billValue={Number(bd.billValue) || 0}
            amountPaid={Number(bd.amountPaid) || 0}
            balanceRemaining={Number(bd.balanceRemaining) || 0}
            items={((bd.items as Record<string, unknown>[]) || []).map((item, index) => ({
              id: `${String(item.productId || 'item')}-${index}`,
              name: String(item.productName || 'Item'),
              quantity: Number(item.quantity) || 0,
              costPrice: Number(item.costPrice) || 0,
              withGst: Boolean(item.withGst),
            }))}
            onBack={() => {
              setSelectedBatchId(null);
              setBatchDetail(null);
              if (supplierBatches.length <= 1) setSelectedSupplierId(null);
            }}
            actions={
              <>
                {bd.isRcm && bd.invoiceNumber ? (
                  <button
                    type="button"
                    onClick={() => {
                      const items = ((bd.items as Record<string, unknown>[]) || []).map(it => {
                        const qty = Number(it.quantity) || 0;
                        const cost = Number(it.costPrice) || 0;
                        const billed = Number(it.billedPrice ?? cost);
                        return {
                          name: String(it.productName || 'Item'),
                          qty,
                          taxable: Math.round(cost * qty * 100) / 100,
                          tax: Math.round(Math.max(0, billed - cost) * qty * 100) / 100,
                        };
                      });
                      const html = generatePurchaseSelfInvoiceHtml({
                        invoiceNumber: String(bd.invoiceNumber),
                        supplierName: String(bd.supplierName || supplierName || 'Supplier'),
                        purchaseDate: formatDate(bd.purchaseDate as string),
                        items,
                      });
                      const w = openPrintWindow('Self invoice…');
                      if (w) printBillInWindow(w, html, String(bd.invoiceNumber));
                    }}
                  >
                    <Receipt size={16} /> Print self invoice
                  </button>
                ) : null}
                <button type="button" onClick={() => void printPurchaseBill(bd)}>
                  <Printer size={16} /> Print purchase bill
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      const items = ((bd.items as Record<string, unknown>[]) || [])
                        .filter(it => String(it.productId || '') && Number(it.quantity) > 0)
                        .map(it => ({
                          productId: String(it.productId),
                          name: String(it.productName || 'Item'),
                          maxQty: Math.floor(Number(it.quantity) || 0),
                          qty: 0,
                        }));
                      if (!items.length) {
                        toast('No products to return on this bill', 'error');
                        return;
                      }
                      setReturnTarget({
                        batchId: selectedBatchId || '',
                        title: String(bd.invoiceNumber || 'Purchase'),
                        items,
                      });
                    }}
                  >
                    <Undo2 size={16} /> Return
                  </button>
                )}
                {Number(bd.balanceRemaining) > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentModal({
                        batchId: selectedBatchId,
                        supplierId: selectedSupplierId,
                        billValue: Number(bd.billValue),
                        balanceRemaining: Number(bd.balanceRemaining),
                      });
                      setPaymentForm({
                        amount: String(bd.balanceRemaining),
                        paymentDate: new Date().toISOString().slice(0, 10),
                        paymentMethod: 'Cash',
                        referenceNumber: '',
                        notes: '',
                      });
                    }}
                  >
                    <IndianRupee size={16} /> Record Payment
                  </button>
                )}
              </>
            }
          />
          {returnTarget && (
            <PurchaseReturnDialog
              title={returnTarget.title}
              items={returnTarget.items}
              saving={returnBusy}
              onClose={() => setReturnTarget(null)}
              onQuantity={(index, quantity) =>
                setReturnTarget(previous =>
                  previous
                    ? {
                        ...previous,
                        items: previous.items.map((item, i) => (i === index ? { ...item, qty: quantity } : item)),
                      }
                    : previous,
                )
              }
              onSave={async () => {
                if (returnBusy) return;
                const items = returnTarget.items
                  .filter(it => it.qty >= 1)
                  .map(it => ({ productId: it.productId, quantity: it.qty }));
                if (!items.length) {
                  toast('Enter a return quantity of at least 1', 'error');
                  return;
                }
                setReturnBusy(true);
                try {
                  await fetchApi(`/purchases/batch/${encodeURIComponent(returnTarget.batchId)}/return`, {
                    method: 'POST',
                    body: JSON.stringify({ items }),
                  });
                  toast('Return saved', 'success');
                  setReturnTarget(null);
                  load();
                  setBatchReload(value => value + 1);
                } catch (err) {
                  toast((err as Error).message, 'error');
                } finally {
                  setReturnBusy(false);
                }
              }}
            />
          )}
          {paymentModal && (
            <RecordEditorDialog
              title="Record supplier payment"
              subtitle={`Bill: ₹${paymentModal.billValue.toLocaleString('en-IN')} · Due: ₹${paymentModal.balanceRemaining.toLocaleString('en-IN')}`}
              submitLabel="Record payment"
              zIndex={110}
              values={paymentForm}
              fields={[
                { key: 'amount', label: 'Amount (₹)', type: 'number', min: 1, step: '0.01', required: true },
                { key: 'paymentDate', label: 'Payment date', type: 'date' },
                {
                  key: 'paymentMethod',
                  label: 'Payment method',
                  options: ['Cash', 'Bank Transfer', 'UPI', 'Cheque'].map(value => ({ value, label: value })),
                },
                { key: 'referenceNumber', label: 'Reference / transaction ID' },
                { key: 'notes', label: 'Notes' },
              ]}
              saving={paymentSubmitting}
              onChange={(key, value) => setPaymentForm(previous => ({ ...previous, [key]: value }))}
              onClose={() => setPaymentModal(null)}
              onSubmit={e => {
                e.preventDefault();
                if (paymentSubmitting) return;
                const amt = parseFloat(paymentForm.amount);
                if (!Number.isFinite(amt) || amt <= 0) {
                  toast('Enter valid amount', 'error');
                  return;
                }
                setPaymentSubmitting(true);
                fetchApi(`/supplier-finance/${paymentModal.supplierId}/payments`, {
                  method: 'POST',
                  body: JSON.stringify({
                    amount: amt,
                    paymentDate: paymentForm.paymentDate,
                    paymentMethod: paymentForm.paymentMethod,
                    referenceNumber: paymentForm.referenceNumber || undefined,
                    notes: paymentForm.notes || undefined,
                    batchId: paymentModal.batchId,
                  }),
                })
                  .then(() => {
                    setPaymentModal(null);
                    load();
                    setBatchReload(value => value + 1);
                    toast('Payment recorded', 'success');
                  })
                  .catch(err => toast(err.message, 'error'))
                  .finally(() => setPaymentSubmitting(false));
              }}
            />
          )}
        </motion.div>
      );
    }

    const selectedSupplier = suppliers.find(s => s.id === selectedSupplierId);
    if (desktopGlass && !isElectronAppShell())
      return (
        <>
          <WebSupplierHistory
            name={supplierName}
            phone={selectedSupplier?.phone}
            address={selectedSupplier?.address}
            gstNumber={selectedSupplier?.gstNumber}
            batches={supplierBatches}
            onBack={() => setSelectedSupplierId(null)}
            onSelectBatch={setSelectedBatchId}
            onEdit={canEdit && selectedSupplier ? () => openEditSupplier(selectedSupplier) : undefined}
            onDelete={
              canEdit && selectedSupplier ? () => deleteSupplier(selectedSupplier.id, selectedSupplier.name) : undefined
            }
          />
          {supplierModalNode}
          {supplierCsvNode}
          {ConfirmRenderer}
        </>
      );

    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-gray-50 border-b border-gray-100 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedSupplierId(null)}
              className="p-2 hover:bg-gray-200 rounded-lg"
            >
              <ArrowLeft size={20} className="text-gray-600" />
            </button>
            <h3 className="font-bold text-lg flex-1 min-w-0 truncate">{supplierName}</h3>
            {canEdit && selectedSupplier && (
              <>
                <button
                  type="button"
                  onClick={() => openEditSupplier(selectedSupplier)}
                  className="p-2 text-gray-600 hover:bg-gray-200 rounded-lg"
                  title="Edit supplier"
                  aria-label="Edit supplier"
                >
                  <Pencil size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => deleteSupplier(selectedSupplier.id, selectedSupplier.name)}
                  className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg"
                  title="Delete supplier"
                  aria-label="Delete supplier"
                >
                  <Trash2 size={18} />
                </button>
              </>
            )}
          </div>
          <div className="divide-y divide-gray-100">
            <div className="px-6 py-3 text-xs font-bold text-gray-400 uppercase">
              Purchases ({supplierBatches.length})
            </div>
            {supplierBatches.length === 0 ? (
              <div className="px-6 py-8 text-center text-gray-500">No purchases from this supplier</div>
            ) : (
              supplierBatches.map(batch => (
                <button
                  key={batch.batchId}
                  type="button"
                  onClick={() => {
                    setSelectedBatchId(batch.batchId);
                  }}
                  className={cn(
                    'w-full px-6 py-4 text-left hover:bg-gray-50 flex items-center justify-between gap-4 transition-colors',
                    isBillFullyPaid(batch.billValue, batch.balanceRemaining) && 'opacity-60',
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-medium">
                        {batch.invoiceNumber ? (
                          <span className="font-mono">{batch.invoiceNumber}</span>
                        ) : (
                          <>Purchase — {formatDate(batch.purchaseDate)}</>
                        )}
                      </p>
                      {batch.isRcm && (
                        <span className="text-[10px] font-bold uppercase tracking-wide text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                          RCM
                        </span>
                      )}
                      {isBillFullyPaid(batch.billValue, batch.balanceRemaining) && <PaidBadge size="sm" />}
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {formatDate(batch.purchaseDate)} • {batch.productNames.join(' • ')} • {batch.total} item
                      {batch.total !== 1 ? 's' : ''} • ₹{batch.billValue.toLocaleString('en-IN')}
                      {batch.amountPaid > 0 && !isBillFullyPaid(batch.billValue, batch.balanceRemaining) && (
                        <span className="text-emerald-600"> • ₹{batch.amountPaid.toLocaleString('en-IN')} paid</span>
                      )}
                      {batch.balanceRemaining > 0 && (
                        <span className="text-rose-500"> • ₹{batch.balanceRemaining.toLocaleString('en-IN')} due</span>
                      )}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
        {supplierModalNode}
        {supplierCsvNode}
        {ConfirmRenderer}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className={cn('space-y-6', desktopGlass && 'space-y-0')}
    >
      {desktopGlass ? (
        <PurchasesModule
          section={section}
          onSectionChange={setSection}
          expenseCount={expenses.length}
          expenses={expenses}
          canEdit={canEdit}
          onAddExpense={openExpenseModal}
          onDeleteExpense={deleteExpense}
          paymentFilter={paymentFilter}
          onPaymentFilter={f => {
            setPaymentFilter(f);
            setSelectedSupplierId(null);
          }}
          searchText={searchText}
          onSearchText={setSearchText}
          suppliers={supplierStats}
          onSelectSupplier={setSelectedSupplierId}
          onAddSupplier={openAddSupplier}
          onImportSupplierCsv={() => setSupplierCsvOpen(true)}
          onEditSupplier={s => {
            const full = suppliers.find(x => x.id === s.id);
            if (full) openEditSupplier(full);
          }}
          onDeleteSupplier={s => deleteSupplier(s.id, s.name)}
          onNewPurchase={() => setModalOpen(true)}
          onCsvImport={handleCsvImport}
          onBillScan={handleBillScan}
          scanningBill={scanningBill}
          showBooksExpensesHint={booksDeskReady}
          onOpenProfitLoss={onOpenAccountsStatement ? () => onOpenAccountsStatement('pnl') : undefined}
          onOpenCashBook={onOpenAccountsStatement ? () => onOpenAccountsStatement('cashbook') : undefined}
        />
      ) : servicePhoneUx ? (
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-lg font-bold flex items-center gap-1.5 text-gray-900">
                <ShoppingBag size={18} className="text-brand shrink-0" /> {purchasesLabel}
              </h2>
              <p className="text-[11px] text-gray-500 mt-0.5">Suppliers, purchases & business expenses</p>
            </div>
            {section === 'purchases' && canEdit && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSupplierCsvOpen(true)}
                  aria-label="Import suppliers"
                  className="shrink-0 h-8 w-8 rounded-full border border-gray-200 bg-white flex items-center justify-center text-gray-500 active:bg-gray-50"
                >
                  <Upload size={15} />
                </button>
                <button
                  type="button"
                  onClick={openAddSupplier}
                  aria-label="Add supplier"
                  className="shrink-0 h-8 w-8 rounded-full border border-gray-200 bg-white flex items-center justify-center text-gray-500 active:bg-gray-50"
                >
                  <UserPlus size={15} />
                </button>
              </div>
            )}
          </div>

          <MobilePillTabs
            items={[
              { id: 'purchases', label: 'Purchases' },
              { id: 'expenses', label: 'Expenses' },
            ]}
            value={section}
            onChange={id => setSection(id as 'purchases' | 'expenses')}
          />

          {section === 'purchases' ? (
            <>
              <div className="flex items-center gap-1.5">
                {(['unpaid', 'paid'] as const).map(tab => {
                  const active = paymentFilter === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => {
                        setPaymentFilter(tab);
                        setSelectedSupplierId(null);
                      }}
                      className={cn(
                        'h-7 px-3 rounded-full text-[11px] font-bold border transition-colors',
                        active
                          ? tab === 'unpaid'
                            ? 'bg-rose-50 border-rose-200 text-rose-700'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-white border-gray-200 text-gray-500',
                      )}
                    >
                      {tab === 'unpaid' ? 'Unpaid' : 'Paid'}
                    </button>
                  );
                })}
              </div>

              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search supplier or bill no…"
                  value={searchText}
                  onChange={e => setSearchText(e.target.value)}
                  className="w-full h-9 pl-9 pr-3 rounded-xl border border-gray-200 text-[13px] focus:ring-2 focus:ring-brand focus:outline-none"
                />
              </div>

              {supplierStats.length === 0 ? (
                <MobileEmptyState
                  icon={<ShoppingBag />}
                  title={searchText.trim() ? 'No matching bills' : 'No suppliers yet'}
                  subtitle={
                    searchText.trim()
                      ? 'Try another supplier name or bill number'
                      : 'Add your first supplier to start recording purchases'
                  }
                  actionLabel={searchText.trim() ? undefined : 'Add Supplier'}
                  onAction={searchText.trim() ? undefined : openAddSupplier}
                />
              ) : (
                <div className="space-y-1.5">
                  {supplierStats.map(s => (
                    <Fragment key={s.id}>
                      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                        <MobileListRow
                          icon={<Truck />}
                          title={s.name}
                          subtitle={
                            s.batchCount === 0
                              ? 'No purchases yet'
                              : `${s.batchCount} purchase${s.batchCount !== 1 ? 's' : ''}`
                          }
                          trailing={
                            s.totalPurchased > 0
                              ? s.balance > 0
                                ? `₹${s.balance.toLocaleString('en-IN')}`
                                : 'Paid'
                              : undefined
                          }
                          meta={s.balance > 0 ? 'Due' : undefined}
                          onClick={() => setSelectedSupplierId(s.id)}
                        />
                        {canEdit && (
                          <div className="flex justify-end gap-0.5 border-t border-gray-50 px-1.5 py-0.5">
                            <button
                              type="button"
                              onClick={() => openEditSupplier(s)}
                              className="p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-gray-600 hover:bg-gray-50 rounded-lg"
                              title="Edit supplier"
                              aria-label="Edit supplier"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteSupplier(s.id, s.name)}
                              className="p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-rose-500 hover:bg-rose-50 rounded-lg"
                              title="Delete supplier"
                              aria-label="Delete supplier"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        )}
                      </div>
                    </Fragment>
                  ))}
                </div>
              )}
            </>
          ) : expenses.length === 0 ? (
            <div className="space-y-3">
              {booksExpensesHint}
              <MobileEmptyState
                icon={<Receipt />}
                title="No expenses yet"
                subtitle="Add rent, electricity, and other costs — they also post to Accounts."
                actionLabel={canEdit ? 'Add Expense' : undefined}
                onAction={canEdit ? openExpenseModal : undefined}
              />
            </div>
          ) : (
            <>
              {booksExpensesHint}
              <div className="space-y-1.5">
                {expenses.map(e => (
                  <div
                    key={e.id}
                    className="w-full flex items-center gap-2.5 rounded-xl border border-gray-100 bg-white px-2.5 py-2"
                  >
                    <div className="shrink-0 w-9 h-9 rounded-lg bg-orange-50 text-brand flex items-center justify-center">
                      <Receipt size={16} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-bold text-gray-900 truncate flex items-center gap-1.5">
                        <span className="truncate">{e.category}</span>
                        {e.source === 'books' && (
                          <span className="shrink-0 text-[9px] font-bold uppercase tracking-wide text-gray-400 border border-gray-200 rounded px-1">
                            Accts
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-gray-500 truncate mt-0.5">
                        {formatDate(e.expenseDate)} · {e.paymentMethod}
                        {e.description ? ` · ${e.description}` : ''}
                      </div>
                    </div>
                    <div className="shrink-0 flex items-center gap-1.5">
                      <span className="text-[13px] font-bold text-gray-900 tabular-nums">
                        ₹{e.amount.toLocaleString('en-IN')}
                      </span>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => deleteExpense(e.id)}
                          aria-label="Delete expense"
                          className="p-1 text-gray-300 active:text-rose-500"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="rounded-xl bg-gray-50 border border-gray-100 px-3 py-2 flex items-center justify-between">
                <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wide">Total</span>
                <span className="text-sm font-bold text-gray-900 tabular-nums">
                  ₹{expenses.reduce((s, e) => s + e.amount, 0).toLocaleString('en-IN')}
                </span>
              </div>
            </>
          )}

          {canEdit && section === 'purchases' && (
            <div className="fixed bottom-20 right-4 z-30 flex flex-col gap-2 items-end">
              <label className="h-10 w-10 rounded-full bg-white border border-gray-200 shadow-sm flex items-center justify-center text-gray-600 active:bg-gray-50 cursor-pointer">
                <Upload size={18} />
                <input type="file" accept=".csv" className="hidden" onChange={handleCsvImport} />
              </label>
              <label
                className={cn(
                  'h-10 w-10 rounded-full border shadow-sm flex items-center justify-center cursor-pointer',
                  scanningBill
                    ? 'bg-brand/10 border-brand text-brand animate-pulse pointer-events-none'
                    : 'bg-white border-gray-200 text-gray-600 active:bg-gray-50',
                )}
              >
                <ScanLine size={18} />
                <input type="file" accept="image/*,.pdf" className="hidden" onChange={handleBillScan} />
              </label>
            </div>
          )}
          {canEdit && (
            <MobileFab
              label={section === 'purchases' ? 'New Purchase' : 'Add Expense'}
              iconOnly
              onClick={() => (section === 'purchases' ? setModalOpen(true) : openExpenseModal())}
            />
          )}
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <h2 className="text-xl font-bold flex items-center gap-2">
                <ShoppingBag size={22} /> {purchasesLabel}
              </h2>
              <p className="text-sm text-gray-500">Track purchases from suppliers + business expenses</p>
            </div>
            <div className="flex gap-2">
              {section === 'purchases' && canEdit && (
                <>
                  <button
                    type="button"
                    onClick={openAddSupplier}
                    className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-bold hover:bg-gray-50"
                  >
                    <Plus size={16} /> Add Supplier
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalOpen(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-brand text-white rounded-xl text-sm font-bold"
                  >
                    <ShoppingBag size={16} /> New Purchase
                  </button>
                  <label className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-bold hover:bg-gray-50 cursor-pointer">
                    <Upload size={16} />
                    Import CSV
                    <input type="file" accept=".csv" className="hidden" onChange={handleCsvImport} />
                  </label>
                  <label
                    className={cn(
                      'flex items-center gap-2 px-4 py-2 border rounded-xl text-sm font-bold cursor-pointer',
                      scanningBill
                        ? 'bg-brand/10 border-brand text-brand animate-pulse pointer-events-none'
                        : 'bg-white border-gray-200 hover:bg-gray-50',
                    )}
                  >
                    <ScanLine size={16} />
                    {scanningBill ? 'Scanning\u2026' : 'Scan Bill'}
                    <input type="file" accept="image/*,.pdf" className="hidden" onChange={handleBillScan} />
                  </label>
                </>
              )}
              {section === 'expenses' && canEdit && (
                <button
                  type="button"
                  onClick={openExpenseModal}
                  className="flex items-center gap-2 px-4 py-2 bg-brand text-white rounded-xl text-sm font-bold"
                >
                  <Plus size={16} /> Add Expense
                </button>
              )}
            </div>
          </div>

          <div className="flex gap-2 mb-2">
            <button
              type="button"
              onClick={() => setSection('purchases')}
              className={`px-4 py-2 rounded-xl text-sm font-bold ${section === 'purchases' ? 'bg-brand text-white' : 'bg-gray-100 text-gray-600'}`}
            >
              Purchases
            </button>
            <button
              type="button"
              onClick={() => setSection('expenses')}
              className={`px-4 py-2 rounded-xl text-sm font-bold ${section === 'expenses' ? 'bg-brand text-white' : 'bg-gray-100 text-gray-600'}`}
            >
              Expenses
            </button>
          </div>

          {section === 'expenses' && (
            <div className="space-y-4">
              {booksExpensesHint}
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                {expenses.length === 0 ? (
                  <div className="py-16 text-center text-gray-400">
                    <Receipt size={40} className="mx-auto mb-3 opacity-30" />
                    <p className="font-medium">No expenses yet</p>
                    <p className="text-sm mt-1.5 max-w-sm mx-auto">
                      Add day-to-day costs here — they also post to Accounts.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="text-xs font-bold text-gray-400 uppercase bg-gray-50 border-b">
                            <th className="px-4 py-3">Category</th>
                            <th className="px-4 py-3">Description</th>
                            <th className="px-4 py-3 text-right">Amount</th>
                            <th className="px-4 py-3">Date</th>
                            <th className="px-4 py-3">Method</th>
                            <th className="px-4 py-3">Notes</th>
                            {canEdit && <th className="px-4 py-3 w-10"></th>}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {expenses.map(e => (
                            <tr key={e.id} className="hover:bg-gray-50">
                              <td className="px-4 py-3">
                                <span className="px-2 py-0.5 bg-amber-50 text-amber-700 rounded-full text-xs font-bold">
                                  {e.category}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-gray-600 text-sm">{e.description || '—'}</td>
                              <td className="px-4 py-3 text-right font-bold">₹{e.amount.toLocaleString('en-IN')}</td>
                              <td className="px-4 py-3 text-gray-500 text-sm">{formatDate(e.expenseDate)}</td>
                              <td className="px-4 py-3">
                                <span className="px-2 py-0.5 bg-gray-100 rounded-full text-xs">{e.paymentMethod}</span>
                              </td>
                              <td className="px-4 py-3 text-gray-400 text-xs">{e.notes || '—'}</td>
                              {canEdit && (
                                <td className="px-4 py-3">
                                  <button
                                    type="button"
                                    onClick={() => deleteExpense(e.id)}
                                    className="p-1 text-rose-400 hover:text-rose-600"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="px-4 py-3 bg-gray-50 border-t text-right font-bold text-sm">
                      Total: ₹{expenses.reduce((s, e) => s + e.amount, 0).toLocaleString('en-IN')}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {section === 'purchases' && (
            <>
              <div className="flex items-center gap-3 flex-wrap">
                {(['unpaid', 'paid'] as const).map(tab => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      setPaymentFilter(tab);
                      setSelectedSupplierId(null);
                    }}
                    className={cn(
                      'px-4 py-2 rounded-xl text-sm font-bold transition-all',
                      paymentFilter === tab
                        ? tab === 'unpaid'
                          ? 'bg-rose-500 text-white'
                          : 'bg-emerald-500 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200',
                    )}
                  >
                    {tab === 'unpaid' ? 'Unpaid' : 'Paid'}
                  </button>
                ))}
                <div className="relative flex-1 min-w-[150px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                  <input
                    type="text"
                    placeholder="Search supplier or bill no…"
                    value={searchText}
                    onChange={e => setSearchText(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-white border border-gray-200 rounded-xl text-sm"
                  />
                </div>
              </div>

              {suppliers.length === 0 || supplierStats.length === 0 ? (
                <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-12 text-center text-gray-400">
                  <ShoppingBag size={48} className="mx-auto mb-3 opacity-30" />
                  <p className="font-medium mb-2">
                    {suppliers.length === 0 ? 'No suppliers yet' : 'No matching bills'}
                  </p>
                  <p className="text-sm mb-4">
                    {suppliers.length === 0
                      ? 'Add your first supplier to start recording purchases'
                      : 'Try another supplier name or bill number'}
                  </p>
                  {suppliers.length === 0 ? (
                    <button
                      type="button"
                      onClick={openAddSupplier}
                      className="px-4 py-2 bg-brand text-white rounded-xl text-sm font-bold hover:bg-brand-dark transition-colors"
                    >
                      + Add Supplier
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {supplierStats.map(s => (
                    <div
                      key={s.id}
                      className="bg-white rounded-xl border border-gray-100 shadow-sm p-5 text-left hover:shadow-md transition-all"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedSupplierId(s.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">{s.name}</p>
                          {s.totalPurchased > 0 && (
                            <div className="mt-2 flex gap-4 text-sm flex-wrap">
                              <span className="text-blue-600">
                                <strong>₹{s.totalPurchased.toLocaleString('en-IN')}</strong> purchased
                              </span>
                              <span className="text-emerald-600">
                                <strong>₹{s.totalPaid.toLocaleString('en-IN')}</strong> paid
                              </span>
                              {s.balance > 0 ? (
                                <span className="text-rose-600">
                                  <strong>₹{s.balance.toLocaleString('en-IN')}</strong> due
                                </span>
                              ) : (
                                s.totalPurchased > 0 && <PaidBadge size="sm" />
                              )}
                            </div>
                          )}
                          {s.batchCount === 0 && <p className="mt-2 text-xs text-gray-400">No purchases yet</p>}
                        </button>
                        {canEdit && (
                          <div className="flex items-center shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditSupplier(s)}
                              className="p-1.5 text-gray-500 hover:bg-gray-100 rounded-lg"
                              title="Edit supplier"
                              aria-label="Edit supplier"
                            >
                              <Pencil size={16} />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteSupplier(s.id, s.name)}
                              className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                              title="Delete supplier"
                              aria-label="Delete supplier"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}

      {expenseModal && (
        <RecordEditorDialog
          title="Add expense"
          subtitle="Record an operating cost and its payment details."
          submitLabel="Save expense"
          values={expenseForm}
          fields={[
            {
              key: 'category',
              label: 'Category',
              required: true,
              options: [
                { value: '', label: 'Select category' },
                ...expenseCategories.map(value => ({ value, label: value })),
              ],
            },
            { key: 'description', label: 'Description' },
            { key: 'amount', label: 'Amount (₹)', type: 'number', min: 0.01, step: '0.01', required: true },
            { key: 'expenseDate', label: 'Expense date', type: 'date' },
            {
              key: 'paymentMethod',
              label: 'Payment method',
              options: ['Cash', 'Bank Transfer', 'UPI', 'Cheque'].map(value => ({ value, label: value })),
            },
            { key: 'notes', label: 'Notes' },
          ]}
          saving={expenseSubmitting}
          onChange={(key, value) => setExpenseForm(previous => ({ ...previous, [key]: value }))}
          onClose={() => setExpenseModal(false)}
          onSubmit={async event => {
            event.preventDefault();
            if (expenseSubmitting) return;
            if (!expenseForm.category) {
              toast('Select a category', 'error');
              return;
            }
            if (!Number.isFinite(Number(expenseForm.amount)) || Number(expenseForm.amount) <= 0) {
              toast('Enter valid amount', 'error');
              return;
            }
            setExpenseSubmitting(true);
            try {
              await api.expenses.create({
                category: expenseForm.category,
                description: expenseForm.description || undefined,
                amount: Number(expenseForm.amount),
                expenseDate: expenseForm.expenseDate,
                paymentMethod: expenseForm.paymentMethod,
                notes: expenseForm.notes || undefined,
              });
              toast('Expense recorded', 'success');
              setExpenseModal(false);
              api.expenses
                .list()
                .then(setExpenses)
                .catch(error => toast(error.message, 'error'));
            } catch (e) {
              toast((e as Error).message, 'error');
            } finally {
              setExpenseSubmitting(false);
            }
          }}
        />
      )}

      {/* New Purchase Modal */}
      <AnimatePresence>
        {modalOpen && (
          <AppModal
            title="Record purchase"
            subtitle="Add supplier details, received products and the payment made."
            closeDisabled={submitting || supplierCreating}
            onClose={closePurchaseModal}
            zIndex={100}
            size="2xl"
            className="purchase-editor-dialog"
            bodyClassName="min-h-[min(60vh,32rem)]"
            footer={
              <ModalActions>
                <ModalActionButton
                  variant="ghost"
                  disabled={submitting || supplierCreating}
                  onClick={closePurchaseModal}
                >
                  Cancel
                </ModalActionButton>
                <ModalActionButton
                  variant="primary"
                  disabled={submitting || supplierCreating}
                  onClick={handleCreatePurchase}
                >
                  {submitting
                    ? 'Saving…'
                    : supplierCreating
                      ? 'Adding supplier…'
                      : `Record purchase (${purchaseTotals.items})`}
                </ModalActionButton>
              </ModalActions>
            }
          >
            <fieldset disabled={submitting || supplierCreating} className="document-editor-fields">
              <PurchaseEditor
                details={
                  <>
                    <h3 className="business-eyebrow">Supplier and bill</h3>
                    <FormGrid
                      className={mobilePurchaseEditor || isElectronAppShell() ? 'sm:grid-cols-1' : 'sm:grid-cols-3'}
                    >
                      <FormField
                        label="Supplier"
                        htmlFor={`${purchaseEditorId}-supplier`}
                        required
                        className="sm:col-span-1"
                      >
                        <SearchSelect
                          id={`${purchaseEditorId}-supplier`}
                          disabled={submitting || supplierCreating}
                          allowCustom
                          value={purchaseForm.supplierId}
                          inputValue={supplierQuery}
                          onInputChange={text => {
                            setSupplierQuery(text);
                            const match = suppliers.find(s => s.name.toLowerCase() === text.trim().toLowerCase());
                            setPurchaseForm(f => ({ ...f, supplierId: match?.id ?? '' }));
                          }}
                          onChange={id => {
                            if (!id) return;
                            const s = suppliers.find(x => x.id === id);
                            setPurchaseForm(f => ({ ...f, supplierId: id }));
                            setSupplierQuery(s?.name ?? supplierQuery);
                          }}
                          onCreateNew={name => void createSupplierFromTypedName(name)}
                          placeholder="Type supplier name…"
                          createNewLabel="supplier"
                          customLabel="supplier"
                          emptyHint={suppliers.length === 0 ? 'No suppliers yet — type a name to add one' : undefined}
                          options={suppliers
                            .filter(s => s.id && s.name)
                            .map(s => ({
                              value: s.id,
                              label: s.name,
                              sublabel: s.gstNumber || s.phone || undefined,
                            }))}
                          className="w-full [&_input]:min-h-11 [&_input]:rounded-xl [&_input]:px-3"
                        />
                      </FormField>
                      <FormField label={purchaseForm.isRcm ? 'Self-invoice no.' : 'Invoice No.'}>
                        <input
                          value={purchaseForm.invoiceNumber}
                          onChange={e => setPurchaseForm({ ...purchaseForm, invoiceNumber: e.target.value })}
                          className={cn(formControlClass, 'font-mono')}
                          placeholder={purchaseForm.isRcm ? 'Auto SI/FY/#### if blank' : 'e.g. INV-001'}
                        />
                      </FormField>
                      <FormField label="Date">
                        <input
                          type="date"
                          value={purchaseForm.date}
                          onChange={e => setPurchaseForm({ ...purchaseForm, date: e.target.value })}
                          className={formControlClass}
                        />
                      </FormField>
                    </FormGrid>
                    <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={purchaseForm.isRcm}
                        onChange={e => setPurchaseForm({ ...purchaseForm, isRcm: e.target.checked })}
                        className="rounded border-gray-300"
                      />
                      Reverse charge (RCM) — GST remitted by you, not the supplier
                    </label>
                  </>
                }
                items={
                  <>
                    <h3 className="business-eyebrow">Received products</h3> {/* Mobile line cards */}
                    <div className={mobilePurchaseEditor ? 'space-y-3' : 'sm:hidden space-y-3'}>
                      {purchaseRows.map((row, idx) => {
                        const p = products.find(x => x.id === row.productId);
                        const ps = p?.packSize ?? 1;
                        const hasPack = ps > 1;
                        const line = linePurchase(row, p, purchaseForm.isRcm);
                        const billed = line.billed;
                        const fields: LineItemCardField[] = [
                          {
                            key: 'product',
                            label: 'Product',
                            wide: true,
                            controlId: `${purchaseEditorId}-card-product-${idx}`,
                            node: purchaseProductSelect(row, idx, 'card'),
                          },
                        ];
                        if (hasPack) {
                          fields.push(
                            {
                              key: 'packs',
                              label: p?.packName || 'Packs',
                              node: (
                                <input
                                  type="number"
                                  min={0}
                                  inputMode="numeric"
                                  aria-label={`Packs for line ${idx + 1}`}
                                  value={row.packs || ''}
                                  onChange={e =>
                                    setPurchaseRows(
                                      purchaseRows.map((r, i) =>
                                        i === idx ? { ...r, packs: parseInt(e.target.value) || 0 } : r,
                                      ),
                                    )
                                  }
                                  className={formControlClass}
                                />
                              ),
                            },
                            {
                              key: 'loose',
                              label: 'Loose pcs',
                              node: (
                                <input
                                  type="number"
                                  min={0}
                                  inputMode="numeric"
                                  aria-label={`Loose pieces for line ${idx + 1}`}
                                  value={row.loosePieces || ''}
                                  onChange={e =>
                                    setPurchaseRows(
                                      purchaseRows.map((r, i) =>
                                        i === idx ? { ...r, loosePieces: parseInt(e.target.value) || 0 } : r,
                                      ),
                                    )
                                  }
                                  className={formControlClass}
                                />
                              ),
                            },
                          );
                        } else {
                          fields.push({
                            key: 'qty',
                            label: 'Quantity',
                            node: (
                              <input
                                type="number"
                                min={1}
                                inputMode="numeric"
                                aria-label={`Quantity for line ${idx + 1}`}
                                value={row.quantity || ''}
                                onChange={e =>
                                  setPurchaseRows(
                                    purchaseRows.map((r, i) =>
                                      i === idx ? { ...r, quantity: parseInt(e.target.value) || 0 } : r,
                                    ),
                                  )
                                }
                                className={formControlClass}
                              />
                            ),
                          });
                        }
                        fields.push(
                          {
                            key: 'cost',
                            label: 'Cost Price',
                            node: (
                              <input
                                type="number"
                                min={0}
                                step={0.01}
                                inputMode="decimal"
                                aria-label={`Unit cost for line ${idx + 1}`}
                                value={row.costPrice}
                                onChange={e =>
                                  setPurchaseRows(
                                    purchaseRows.map((r, i) => (i === idx ? { ...r, costPrice: e.target.value } : r)),
                                  )
                                }
                                placeholder={p ? `₹${Number(p.costPrice) > 0 ? p.costPrice : p.price}` : '—'}
                                className={formControlClass}
                              />
                            ),
                          },
                          {
                            key: 'gst',
                            label: 'GST',
                            node: (
                              <label className="flex items-center gap-2 min-h-11 text-sm">
                                <input
                                  type="checkbox"
                                  aria-label={`Add GST for line ${idx + 1}`}
                                  checked={row.withGst}
                                  onChange={e =>
                                    setPurchaseRows(
                                      purchaseRows.map((r, i) => (i === idx ? { ...r, withGst: e.target.checked } : r)),
                                    )
                                  }
                                  className="rounded text-brand w-5 h-5"
                                />
                                Add GST{p?.gstRate != null ? ` ${p.gstRate}%` : ''}
                              </label>
                            ),
                          },
                          {
                            key: 'lot',
                            label: 'Batch / lot',
                            node: (
                              <input
                                type="text"
                                aria-label={`Batch or lot for line ${idx + 1}`}
                                value={row.lotNumber}
                                onChange={e =>
                                  setPurchaseRows(
                                    purchaseRows.map((r, i) => (i === idx ? { ...r, lotNumber: e.target.value } : r)),
                                  )
                                }
                                placeholder="Batch no."
                                className={formControlClass}
                              />
                            ),
                          },
                          {
                            key: 'expiry',
                            label: 'Expiry',
                            node: (
                              <input
                                type="date"
                                aria-label={`Expiry date for line ${idx + 1}`}
                                value={row.expiryDate}
                                onChange={e =>
                                  setPurchaseRows(
                                    purchaseRows.map((r, i) => (i === idx ? { ...r, expiryDate: e.target.value } : r)),
                                  )
                                }
                                className={formControlClass}
                              />
                            ),
                          },
                        );
                        return (
                          <div key={idx}>
                            <LineItemCard
                              index={idx}
                              title={p?.name || `Product ${idx + 1}`}
                              amountLabel={billed > 0 ? `₹${billed.toLocaleString('en-IN')}` : undefined}
                              canRemove={purchaseRows.length > 1}
                              onRemove={() => setPurchaseRows(purchaseRows.filter((_, i) => i !== idx))}
                              fields={fields}
                            />
                          </div>
                        );
                      })}
                    </div>
                    {/* Desktop table */}
                    <div
                      role="region"
                      aria-label="Purchase product entry table"
                      tabIndex={0}
                      className={
                        mobilePurchaseEditor ? 'hidden' : 'hidden sm:block purchase-editor-table overflow-x-auto'
                      }
                    >
                      <table className="w-full text-left">
                        <thead className="bg-gray-50">
                          <tr className="text-xs font-bold text-gray-400 uppercase">
                            <th className="px-3 py-3 w-8">#</th>
                            <th className="px-3 py-3">Product</th>
                            <th className="px-3 py-3 w-20">Qty</th>
                            <th className="px-3 py-3 w-24">Cost Price</th>
                            <th className="px-3 py-3 w-12 text-center">GST</th>
                            <th className="px-3 py-3 w-24">Batch / expiry</th>
                            <th className="px-3 py-3 w-28 text-right">Billed</th>
                            <th className="px-3 py-3 w-10"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {purchaseRows.map((row, idx) => {
                            const p = products.find(x => x.id === row.productId);
                            const ps = p?.packSize ?? 1;
                            const hasPack = ps > 1;
                            const line = linePurchase(row, p, purchaseForm.isRcm);
                            const actualQty = line.actualQty;
                            const billed = line.billed;
                            return (
                              <tr key={idx} className="hover:bg-gray-50">
                                <td className="px-3 py-2 text-xs text-gray-400">{idx + 1}</td>
                                <td className="px-3 py-2">
                                  <label className="sr-only" htmlFor={`${purchaseEditorId}-table-product-${idx}`}>
                                    Product for line {idx + 1}
                                  </label>
                                  {purchaseProductSelect(row, idx, 'table')}
                                </td>
                                <td className="px-3 py-2">
                                  {hasPack ? (
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="number"
                                        min={0}
                                        aria-label={`Packs for line ${idx + 1}`}
                                        value={row.packs || ''}
                                        onChange={e =>
                                          setPurchaseRows(
                                            purchaseRows.map((r, i) =>
                                              i === idx ? { ...r, packs: parseInt(e.target.value) || 0 } : r,
                                            ),
                                          )
                                        }
                                        className="w-12 px-1 py-1.5 border border-gray-200 rounded-lg text-sm text-center"
                                        placeholder="0"
                                      />
                                      <span className="text-[9px] text-gray-400">{p?.packName}</span>
                                      <span className="text-gray-300">+</span>
                                      <input
                                        type="number"
                                        min={0}
                                        aria-label={`Loose pieces for line ${idx + 1}`}
                                        value={row.loosePieces || ''}
                                        onChange={e =>
                                          setPurchaseRows(
                                            purchaseRows.map((r, i) =>
                                              i === idx ? { ...r, loosePieces: parseInt(e.target.value) || 0 } : r,
                                            ),
                                          )
                                        }
                                        className="w-12 px-1 py-1.5 border border-gray-200 rounded-lg text-sm text-center"
                                        placeholder="0"
                                      />
                                      <span className="text-[9px] text-gray-400">pcs</span>
                                      {actualQty > 0 && (
                                        <span className="text-[9px] text-emerald-500">={actualQty}</span>
                                      )}
                                    </div>
                                  ) : (
                                    <input
                                      type="number"
                                      min={1}
                                      aria-label={`Quantity for line ${idx + 1}`}
                                      value={row.quantity || ''}
                                      onChange={e =>
                                        setPurchaseRows(
                                          purchaseRows.map((r, i) =>
                                            i === idx ? { ...r, quantity: parseInt(e.target.value) || 0 } : r,
                                          ),
                                        )
                                      }
                                      className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-sm text-center"
                                    />
                                  )}
                                </td>
                                <td className="px-3 py-2">
                                  <input
                                    type="number"
                                    min={0}
                                    step={0.01}
                                    aria-label={`Unit cost for line ${idx + 1}`}
                                    value={row.costPrice}
                                    onChange={e =>
                                      setPurchaseRows(
                                        purchaseRows.map((r, i) =>
                                          i === idx ? { ...r, costPrice: e.target.value } : r,
                                        ),
                                      )
                                    }
                                    placeholder={p ? `₹${Number(p.costPrice) > 0 ? p.costPrice : p.price}` : '—'}
                                    className={cn(
                                      'w-full px-2 py-1.5 border rounded-lg text-sm text-center',
                                      row.costPrice ? 'border-amber-300 bg-amber-50' : 'border-gray-200',
                                    )}
                                  />
                                </td>
                                <td className="px-3 py-2 text-center">
                                  <input
                                    type="checkbox"
                                    aria-label={`Add GST for line ${idx + 1}`}
                                    checked={row.withGst}
                                    onChange={e =>
                                      setPurchaseRows(
                                        purchaseRows.map((r, i) =>
                                          i === idx ? { ...r, withGst: e.target.checked } : r,
                                        ),
                                      )
                                    }
                                    className="rounded text-brand"
                                    title={p?.gstRate != null ? `${p.gstRate}%` : 'GST'}
                                  />
                                </td>
                                <td className="px-3 py-2">
                                  <input
                                    type="text"
                                    aria-label={`Batch or lot for line ${idx + 1}`}
                                    value={row.lotNumber}
                                    onChange={e =>
                                      setPurchaseRows(
                                        purchaseRows.map((r, i) =>
                                          i === idx ? { ...r, lotNumber: e.target.value } : r,
                                        ),
                                      )
                                    }
                                    placeholder="Lot"
                                    className="w-full px-2 py-1 mb-1 border border-gray-200 rounded-lg text-sm"
                                  />
                                  <input
                                    type="date"
                                    aria-label={`Expiry date for line ${idx + 1}`}
                                    value={row.expiryDate}
                                    onChange={e =>
                                      setPurchaseRows(
                                        purchaseRows.map((r, i) =>
                                          i === idx ? { ...r, expiryDate: e.target.value } : r,
                                        ),
                                      )
                                    }
                                    className="w-full px-2 py-1 border border-gray-200 rounded-lg text-sm"
                                  />
                                </td>
                                <td className="px-3 py-2 text-right text-sm font-bold">
                                  {billed > 0 ? `₹${billed.toLocaleString('en-IN')}` : '—'}
                                </td>
                                <td className="px-3 py-2">
                                  {purchaseRows.length > 1 && (
                                    <button
                                      type="button"
                                      aria-label={`Remove line ${idx + 1}`}
                                      onClick={() => setPurchaseRows(purchaseRows.filter((_, i) => i !== idx))}
                                      className="p-1 text-rose-400 hover:text-rose-600 rounded"
                                    >
                                      ×
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPurchaseRows([...purchaseRows, emptyPurchaseRow()])}
                      className="text-sm font-bold text-brand min-h-11 inline-flex items-center"
                    >
                      + Add Product
                    </button>
                  </>
                }
                review={
                  <>
                    <h3 className="business-eyebrow">Purchase review</h3>
                    <dl className="record-summary purchase-editor-summary">
                      <div>
                        <dt>Received units</dt>
                        <dd>{purchaseTotals.items}</dd>
                      </div>
                      <div>
                        <dt>Gross value</dt>
                        <dd>₹{purchaseTotals.gross.toLocaleString('en-IN')}</dd>
                      </div>
                      <div>
                        <dt>GST{purchaseForm.isRcm ? ' (RCM)' : ''}</dt>
                        <dd>₹{purchaseTotals.gst.toLocaleString('en-IN')}</dd>
                      </div>
                      <div>
                        <dt>{purchaseForm.isRcm ? 'Supplier bill (excluding GST)' : 'Bill value'}</dt>
                        <dd>₹{purchaseTotals.billed.toLocaleString('en-IN')}</dd>
                      </div>
                    </dl>
                    <FormField label="Amount Paid (₹)">
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        inputMode="decimal"
                        value={purchaseForm.amountPaid}
                        onChange={e => setPurchaseForm({ ...purchaseForm, amountPaid: e.target.value })}
                        placeholder="0"
                        className={formControlClass}
                      />
                    </FormField>
                  </>
                }
              />
            </fieldset>
          </AppModal>
        )}
      </AnimatePresence>

      {supplierModalNode}
      {supplierCsvNode}
      {quickAddProduct && (
        <QuickAddProductModal
          initialName={quickAddProduct.name}
          defaultGstRate={defaultGstRate}
          onClose={() => setQuickAddProduct(null)}
          onCreated={prod => {
            const next = products.some(p => p.id === prod.id) ? products : [prod, ...products];
            setProducts(next);
            setPurchaseRows(prev =>
              prev.map((r, i) => (i === quickAddProduct.idx ? applyProductToRow(r, prod.id, next) : r)),
            );
            setQuickAddProduct(null);
          }}
        />
      )}
      {ConfirmRenderer}
    </motion.div>
  );
}
