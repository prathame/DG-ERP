import React, { useState, useEffect, useRef, useId } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Plus,
  FileText,
  Trash2,
  Send,
  X,
  Printer,
  MessageCircle,
  Mail,
  Pencil,
  Search,
  IndianRupee,
  Check,
  Undo2,
  Download,
  RefreshCw,
  CalendarClock,
} from 'lucide-react';
import { cn, formatDate, exportToCsv, getTabLabel } from '../../lib/utils';
import { isServiceProductUx } from '../../platforms/service-cloud/mode';
import { useBusinessConfig } from '../../lib/businessTypeConfig';
import { fetchApi } from '../../api';
import { consumeAnalyticsDeepLink } from '../../lib/analyticsDeepLink';
import {
  useToast,
  LoadingSpinner,
  DateRangeFilter,
  AppModal,
  ModalActions,
  ModalActionButton,
  FormSection,
  FormGrid,
  FormField,
  formControlClass,
  MobileStepper,
  LineItemCard,
  type LineItemCardField,
  MobileEmptyState,
  QuickAddProductModal,
  BillLineUnitLabel,
} from '../../components/ui';
import { pinFromAddress } from '../../lib/pincode';
import { useGstEinvoiceEnabled } from '../../lib/gstEinvoiceEnabled';
import { GstEinvoiceToolbar } from '../../components/gst/GstEinvoiceToolbar';
import { useEscapeKey } from '../../lib/useEscapeKey';
import { suggestHsnRate } from '../../lib/hsnRates';
import { invoiceHasGst, isGstBillingEnabled } from '../../lib/billSettingsFlags';
import { canEditInvoice } from '../../../shared/invoiceEdit';
import { phoneValidationError } from '../../../shared/phone';
import {
  DEFAULT_BILL_UNIT,
  defaultBillUnit,
  formatBillQty,
  normalizeBillUnits,
  normalizeLineUnit,
  parseBillQty,
} from '../../../shared/billUnits';
import { scheduleBakeCapBillPdfCache } from '../../lib/capBillPdfCache';
import {
  printStandaloneInvoice,
  shareStandaloneInvoiceWhatsApp,
  whatsAppInvoiceShareToast,
} from '../../lib/printStandaloneInvoice';
import { reportActionBlocked, reportActionFailed } from '../../lib/reportActionFailure';
import { session } from '../../lib/session';
import { api } from '../../api';
import type { CreateLaunch } from '../../lib/quickAdd';
import { matchByName, parsePrefillQty, prefillCustomerName, prefillProductName } from '../../lib/aiFormPrefill';
import {
  defaultDateRangeFromReportingPeriod,
  resolveReportingRange,
  localDateISO,
  type ReportingPeriodPreset,
} from '../../lib/reportingPeriod';
import { deliveryPrintAvailability, printDistributionDocs } from '../../lib/printDistributionDocs';
import { shareDistributionDocsWhatsApp } from '../../lib/shareDistributionWhatsApp';
import { useTranslation } from '../../i18n';
import type { Product, Vendor, Customer } from '../../types';
import { SearchSelect } from '../../components/ui/SearchSelect';
import { CreateUnifiedBillModal } from './CreateUnifiedBillModal';

/** Normalize list API payloads (array or { data: [] }) so party dropdowns never go empty on shape mismatch. */
function asApiList<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (value && typeof value === 'object' && Array.isArray((value as { data?: unknown }).data)) {
    return (value as { data: T[] }).data;
  }
  return [];
}

type Invoice = {
  id: string;
  invoiceNumber: string;
  customerName: string;
  customerGstin?: string;
  customerAddress?: string;
  customerPhone?: string;
  customerEmail?: string;
  items: LineItem[];
  subtotal: number;
  taxTotal: number;
  taxCgst?: number;
  taxSgst?: number;
  taxIgst?: number;
  isInterstate?: boolean;
  /** Frozen at create — print/PDF must follow this, not live bill settings */
  gstEnabled?: boolean;
  grandTotal: number;
  notes?: string;
  terms?: string;
  status: string;
  invoiceDate: string;
  dueDate?: string;
  /** Offline: allocated payments / advance applied (from local router) */
  paidAmount?: number;
  advanceApplied?: number;
  outstanding?: number;
  irn?: string | null;
  irnAckNo?: string | null;
  irnAckDt?: string | null;
  irnQr?: string | null;
  ewbNumber?: string | null;
  partyType?: 'vendor' | 'customer' | null;
  partyId?: string | null;
  /** Sale/distribution batch shown on Invoices (no second books posting). */
  source?: 'invoice' | 'sale';
  batchId?: string;
  /** True when credit notes cover the whole bill — hide Return. */
  fullyReturned?: boolean;
};
type LineItem = {
  description: string;
  hsnSac?: string;
  qty: number;
  unit?: string;
  rate: number;
  gstPercent: number;
  discountPercent?: number;
  productId?: string;
  taxable: number;
  tax: number;
  total: number;
};

type InvoiceLineRow = {
  description: string;
  hsnSac: string;
  qty: number;
  unit: string;
  rate: number;
  gstPercent: number;
  discountPercent: number;
  /** Empty = custom line; otherwise Masters product id (price from price list when available) */
  productId: string;
};

type PriceRule = {
  id: string;
  productId: string;
  vendorId?: string;
  minQty: number;
  maxQty: number | null;
  price: number;
  isActive: boolean;
};

const emptyRow = (gstOn = true, unit = DEFAULT_BILL_UNIT): InvoiceLineRow => ({
  description: '',
  hsnSac: '',
  qty: 1,
  unit,
  rate: 0,
  gstPercent: gstOn ? 18 : 0,
  discountPercent: 0,
  productId: '',
});

function lineTaxable(qty: number, rate: number, discountPercent: number): number {
  const disc = Math.min(100, Math.max(0, discountPercent || 0));
  return Math.round((((qty || 0) * (rate || 0) * (100 - disc)) / 100) * 100) / 100;
}

/** Mirror server /price-lists/resolve: vendor slab > general slab > product.price */
function resolveCatalogPrice(product: Product, rules: PriceRule[], vendorId: string | null, qty: number): number {
  const q = qty > 0 ? qty : 1;
  const candidates = rules.filter(
    r =>
      r.isActive !== false &&
      r.productId === product.id &&
      r.minQty <= q &&
      (r.maxQty == null || r.maxQty >= q) &&
      (!r.vendorId || (vendorId && r.vendorId === vendorId)),
  );
  candidates.sort((a, b) => {
    const aV = vendorId && a.vendorId === vendorId ? 0 : 1;
    const bV = vendorId && b.vendorId === vendorId ? 0 : 1;
    if (aV !== bV) return aV - bV;
    return b.minQty - a.minQty;
  });
  return candidates[0]?.price ?? product.price ?? 0;
}

function invoiceHasPayments(inv: Invoice): boolean {
  return (Number(inv.paidAmount) || 0) > 0.001;
}

function isSaleInvoice(inv: { id: string; source?: string }): boolean {
  return inv.source === 'sale' || inv.id.startsWith('sale:');
}

function canReturnSale(inv: Invoice): boolean {
  return isSaleInvoice(inv) && !inv.fullyReturned;
}

function saleBatchIdOf(inv: { id: string; batchId?: string }): string {
  if (inv.batchId) return inv.batchId;
  return inv.id.startsWith('sale:') ? inv.id.slice('sale:'.length) : inv.id;
}

function invoiceDue(inv: Invoice): number {
  if (typeof inv.outstanding === 'number') return Math.max(0, Math.round(inv.outstanding * 100) / 100);
  return Math.max(0, Math.round(((inv.grandTotal || 0) - (Number(inv.paidAmount) || 0)) * 100) / 100);
}

function canRecordPayment(inv: Invoice): boolean {
  return inv.status !== 'cancelled' && invoiceDue(inv) > 0.001;
}

function isOverdueInvoice(inv: Invoice, today = localDateISO()): boolean {
  return (
    inv.status !== 'draft' &&
    inv.status !== 'paid' &&
    !isSaleInvoice(inv) &&
    !!inv.dueDate &&
    String(inv.dueDate).slice(0, 10) < today &&
    invoiceDue(inv) > 0.001
  );
}

function invoiceListDateBounds(filter: { range: string; from: string; to: string }): { from: string; to: string } {
  if (filter.range === 'all') return { from: '', to: '' };
  if (filter.range === 'custom') return { from: filter.from || '', to: filter.to || '' };
  if (filter.range === 'today' || filter.range === 'week' || filter.range === 'month') {
    const r = resolveReportingRange(filter.range as ReportingPeriodPreset);
    return { from: r.from || '', to: r.to || '' };
  }
  return { from: filter.from || '', to: filter.to || '' };
}

function isPaymentsBlockDeleteError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /delete payments first|with payments/i.test(msg);
}

/** E-Invoice + E-Way for standalone tax invoices (shared toolbar). */
function InvoiceEInvoiceButtons({
  invoice,
  onUpdated,
}: {
  invoice: Invoice;
  onUpdated: (patch: Partial<Invoice>) => void;
}) {
  const { enabled: einvoiceEnabled, loading: einvoiceLoading } = useGstEinvoiceEnabled();
  const [sellerPin, setSellerPin] = useState('');
  const [buyerAddress, setBuyerAddress] = useState(invoice.customerAddress || '');

  useEffect(() => {
    if (!einvoiceEnabled) return;
    api.gst
      .getSettings()
      .then(s => setSellerPin(s.sellerPin || ''))
      .catch(() => {});
  }, [einvoiceEnabled]);

  useEffect(() => {
    setBuyerAddress(invoice.customerAddress || '');
    if (invoice.customerAddress) return;
    if (isSaleInvoice(invoice)) return;
    fetchApi<Invoice>(`/invoices/${invoice.id}`)
      .then(full => setBuyerAddress(full.customerAddress || ''))
      .catch(() => {});
  }, [invoice.id, invoice.customerAddress]);

  if (einvoiceLoading || !einvoiceEnabled) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 mb-4">
      <GstEinvoiceToolbar
        kind="invoice"
        id={invoice.id}
        initialIrn={invoice.irn}
        initialQr={invoice.irnQr}
        initialEwb={invoice.ewbNumber}
        fromPin={sellerPin}
        toPin={pinFromAddress(buyerAddress)}
        onUpdated={onUpdated}
      />
    </div>
  );
}

export function InvoicesView({
  onOpenFinance,
  onEditSale,
  onCreatePurchase,
  launchCreate,
  launchPrefill,
  onLaunchConsumed,
  accessLevel = 'full',
}: {
  onOpenFinance?: () => void;
  /** Open Sales edit for a bill that was created as a customer sale (not a standalone invoice). */
  onEditSale?: (batchId: string) => void;
  /** Jump to Purchases and open New Purchase (sale bills stay on this tab). */
  onCreatePurchase?: () => void;
  launchCreate?: CreateLaunch | null;
  launchPrefill?: Record<string, string> | null;
  onLaunchConsumed?: () => void;
  accessLevel?: 'hidden' | 'view' | 'print' | 'full';
} = {}) {
  const canEdit = accessLevel === 'full';
  const { toast } = useToast();
  const { t } = useTranslation();
  const invoicesLabel = getTabLabel('invoices', t('invoices.title'));
  const cfg = useBusinessConfig();
  const serviceProductUx = isServiceProductUx(cfg.type);
  /** Non-service only: unified create (sale vs standalone). Service paths stay frozen. */
  const useUnifiedCreate = cfg.type !== 'service';
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [openPrefill, setOpenPrefill] = useState<Record<string, string> | null>(null);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [billSettings, setBillSettings] = useState<Record<string, unknown>>({});
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Invoice | null>(null);
  const [pdfStyle, setPdfStyle] = useState<'modern' | 'classic' | 'minimal'>('modern');
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'sent' | 'paid' | 'overdue'>('all');
  const [customerQuery, setCustomerQuery] = useState('');
  const [customerFilter, setCustomerFilter] = useState('');
  const [dateFilter, setDateFilter] = useState(() => {
    const { from, to } = defaultDateRangeFromReportingPeriod();
    return { range: 'custom', from, to };
  });
  const [whatsappBusyId, setWhatsappBusyId] = useState<string | null>(null);
  const [payTarget, setPayTarget] = useState<Invoice | null>(null);
  const [paySubmitting, setPaySubmitting] = useState(false);
  const [payForm, setPayForm] = useState({
    amount: '',
    paymentDate: localDateISO(),
    paymentMethod: 'Cash',
    referenceNumber: '',
    notes: '',
  });
  const [returnTarget, setReturnTarget] = useState<{
    batchId: string;
    title: string;
    items: { productId: string; name: string; maxQty: number; qty: number }[];
  } | null>(null);
  const [returnBusy, setReturnBusy] = useState(false);

  useEffect(() => {
    if (!canEdit || launchCreate !== 'invoice') return;
    setEditingInvoice(null);
    setOpenPrefill(launchPrefill ?? null);
    setCreateOpen(true);
    onLaunchConsumed?.();
  }, [canEdit, launchCreate, launchPrefill, onLaunchConsumed]);

  useEffect(() => {
    const link = consumeAnalyticsDeepLink();
    if (link?.kind !== 'invoice') return;
    fetchApi<Invoice>(`/invoices/${encodeURIComponent(link.invoiceId)}`)
      .then(inv => {
        if (inv?.id) setSelectedInvoice(inv);
      })
      .catch(() => {});
  }, []);

  useEscapeKey(() => {
    if (returnTarget) {
      setReturnTarget(null);
      return true;
    }
    if (payTarget) {
      setPayTarget(null);
      return true;
    }
    if (deleteTarget) {
      setDeleteTarget(null);
      return true;
    }
    if (selectedInvoice) {
      setSelectedInvoice(null);
      return true;
    }
    if (createOpen) {
      setCreateOpen(false);
      setEditingInvoice(null);
      return true;
    }
    return false;
  });

  const load = () => {
    setLoadError('');
    const { from, to } = invoiceListDateBounds(dateFilter);
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    if (customerFilter) q.set('customer', customerFilter);
    if (useUnifiedCreate) q.set('includeSales', '1');
    const qs = q.toString();
    fetchApi<Invoice[]>(`/invoices${qs ? `?${qs}` : ''}`)
      .then(rows => setInvoices(Array.isArray(rows) ? rows : []))
      .catch(err => {
        setInvoices([]);
        setLoadError(err instanceof Error ? err.message : 'Could not load invoices. Try again.');
      })
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    const t = setTimeout(() => setCustomerFilter(customerQuery.trim()), 250);
    return () => clearTimeout(t);
  }, [customerQuery]);
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload when list filters change
  }, [customerFilter, dateFilter.range, dateFilter.from, dateFilter.to, useUnifiedCreate]);
  useEffect(() => {
    api.settings
      .getBillSettings()
      .then(s => {
        setBillSettings(s || {});
        const style = (s as { invoiceTemplateStyle?: string } | null)?.invoiceTemplateStyle;
        const legacy = localStorage.getItem('dg_inv_style');
        const next =
          style === 'classic' || style === 'minimal' || style === 'modern'
            ? style
            : legacy === 'classic' || legacy === 'minimal' || legacy === 'modern'
              ? legacy
              : 'modern';
        setPdfStyle(next);
      })
      .catch(() => {});
  }, []);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    if (isSaleInvoice(deleteTarget)) {
      toast('Edit or delete this bill from Sales', 'error');
      return;
    }
    if (invoiceHasPayments(deleteTarget)) {
      const reason = 'Cannot delete invoice with payments. Delete payments in Finance first.';
      toast(reason, 'error');
      reportActionBlocked('invoice.delete', reason, { invoiceNumber: deleteTarget.invoiceNumber });
      return;
    }
    try {
      await fetchApi(`/invoices/${deleteTarget.id}`, { method: 'DELETE' });
      setInvoices(prev => prev.filter(i => i.id !== deleteTarget.id));
      setDeleteTarget(null);
      toast('Invoice deleted', 'success');
    } catch (err) {
      const msg = (err as Error).message;
      toast(msg, 'error');
      if (isPaymentsBlockDeleteError(err)) {
        reportActionBlocked('invoice.delete', msg, { invoiceNumber: deleteTarget.invoiceNumber });
        return;
      }
      void reportActionFailed('invoice.delete', err, { invoiceNumber: deleteTarget.invoiceNumber });
    }
  };

  const openSaleReturn = async (inv: Invoice) => {
    if (!isSaleInvoice(inv)) {
      toast('Standalone invoices cannot be returned here', 'error');
      return;
    }
    try {
      const detail = await api.distribution.getBatch(saleBatchIdOf(inv));
      const items = (detail.items || [])
        .filter(it => it.productId && it.quantity > 0)
        .map(it => ({
          productId: it.productId,
          name: it.productName,
          maxQty: Math.floor(Number(it.quantity) || 0),
          qty: 0,
        }));
      if (!items.length) {
        toast('No products to return on this bill', 'error');
        return;
      }
      setReturnTarget({ batchId: detail.batchId, title: inv.invoiceNumber, items });
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  const submitSaleReturn = async () => {
    if (!returnTarget) return;
    const items = returnTarget.items
      .filter(it => it.qty >= 1)
      .map(it => ({ productId: it.productId, quantity: it.qty }));
    if (!items.length) {
      toast('Enter a return quantity of at least 1', 'error');
      return;
    }
    setReturnBusy(true);
    try {
      await api.distribution.returnBatch(returnTarget.batchId, items);
      toast('Return saved', 'success');
      setReturnTarget(null);
      load();
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setReturnBusy(false);
    }
  };

  const handleStatus = async (inv: Invoice, status: string) => {
    try {
      await fetchApi(`/invoices/${inv.id}/status`, { method: 'PUT', body: JSON.stringify({ status }) });
      setInvoices(prev =>
        prev.map(i => {
          if (i.id !== inv.id) return i;
          // Offline Mark Paid auto-writes invoice_payments — keep list paidAmount in sync
          // so delete UX can block without a 400 round-trip.
          if (status === 'paid') {
            return { ...i, status, paidAmount: i.grandTotal, outstanding: 0 };
          }
          return { ...i, status };
        }),
      );
      toast(`Invoice marked as ${status}`, 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
      void reportActionFailed('invoice.status', err, { status, invoiceNumber: inv.invoiceNumber });
    }
  };

  const closeCreate = () => {
    setCreateOpen(false);
    setEditingInvoice(null);
    setOpenPrefill(null);
  };

  const openEdit = (inv: Invoice) => {
    if (!canEdit) return;
    setSelectedInvoice(null);
    if (isSaleInvoice(inv)) {
      onEditSale?.(saleBatchIdOf(inv));
      if (!onEditSale) toast('Edit this bill from Sales', 'info');
      return;
    }
    setEditingInvoice(inv);
    setCreateOpen(true);
  };

  const openRecordPayment = (inv: Invoice) => {
    if (!canEdit) return;
    const due = invoiceDue(inv);
    if (due <= 0.001) {
      toast('This bill is already paid', 'info');
      return;
    }
    if (isSaleInvoice(inv) && !inv.partyId) {
      toast('Customer is missing on this sale', 'error');
      return;
    }
    setSelectedInvoice(null);
    setPayTarget(inv);
    setPayForm({
      amount: String(due),
      paymentDate: localDateISO(),
      paymentMethod: 'Cash',
      referenceNumber: '',
      notes: '',
    });
  };

  const submitRecordPayment = async () => {
    if (!payTarget) return;
    const amt = parseFloat(payForm.amount);
    const due = invoiceDue(payTarget);
    if (!amt || amt <= 0) {
      toast('Enter a valid amount', 'error');
      return;
    }
    if (amt > due + 0.01) {
      toast(`Amount exceeds due of ₹${due.toLocaleString('en-IN')}`, 'error');
      return;
    }
    setPaySubmitting(true);
    try {
      if (isSaleInvoice(payTarget)) {
        await api.vendorFinance.recordPayment(payTarget.partyId as string, {
          amount: amt,
          paymentDate: payForm.paymentDate,
          paymentMethod: payForm.paymentMethod,
          referenceNumber: payForm.referenceNumber.trim() || undefined,
          notes: payForm.notes.trim() || undefined,
          batchId: saleBatchIdOf(payTarget),
        });
      } else {
        await api.invoiceFinance.recordPayment({
          invoiceId: payTarget.id,
          amount: amt,
          paymentDate: payForm.paymentDate,
          paymentMethod: payForm.paymentMethod,
          referenceNumber: payForm.referenceNumber.trim() || undefined,
          notes: payForm.notes.trim() || undefined,
        });
      }
      setPayTarget(null);
      setSelectedInvoice(null);
      load();
      toast('Payment recorded', 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
      void reportActionFailed('invoice.payment', err, { invoiceNumber: payTarget.invoiceNumber });
    } finally {
      setPaySubmitting(false);
    }
  };

  const statusBadge = (s: string, overdue = false) => {
    const m: Record<string, string> = {
      draft: 'bg-gray-100 text-gray-600',
      sent: 'bg-blue-100 text-blue-700',
      paid: 'bg-emerald-100 text-emerald-700',
      cancelled: 'bg-rose-100 text-rose-700',
    };
    return (
      <span
        className={cn(
          'text-[10px] font-bold px-2 py-0.5 rounded-full uppercase',
          overdue ? 'bg-rose-100 text-rose-700' : m[s] || m.draft,
        )}
      >
        {overdue ? 'Overdue' : s}
      </span>
    );
  };

  const loadSaleBill = (inv: Invoice) =>
    api.distribution.getBill({
      batchId: saleBatchIdOf(inv),
      vendorId: inv.partyId || undefined,
    });

  const printInvoice = async (inv: Invoice) => {
    try {
      if (isSaleInvoice(inv)) {
        const bill = await loadSaleBill(inv);
        const avail = deliveryPrintAvailability(bill);
        const kind = avail.isDual ? 'both' : avail.hasGst ? 'gst' : 'bos';
        await printDistributionDocs(bill, kind, (inv.outstanding || 0) < 0.01);
        return;
      }
      await printStandaloneInvoice(inv, { billSettings, businessType: cfg.type });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Print failed', 'error');
      void reportActionFailed('invoice.print', err, { invoiceNumber: inv.invoiceNumber });
    }
  };

  const shareInvoiceWhatsApp = async (inv: Invoice) => {
    if (whatsappBusyId) return;
    setWhatsappBusyId(inv.id);
    try {
      if (isSaleInvoice(inv)) {
        const bill = await loadSaleBill(inv);
        const avail = deliveryPrintAvailability(bill);
        const kind = avail.isDual ? 'both' : avail.hasGst ? 'gst' : 'bos';
        const { how, errorHint } = await shareDistributionDocsWhatsApp(bill, kind, {
          billSettings,
          onPreparing: () => toast('Preparing PDF…', 'info'),
        });
        if (how === 'cancelled') return;
        toast(whatsAppInvoiceShareToast(how, errorHint), how === 'pdf_fallback' ? 'info' : 'success');
        return;
      }
      const { how, errorHint } = await shareStandaloneInvoiceWhatsApp(inv, {
        billSettings,
        businessType: cfg.type,
        onPreparing: () => toast('Preparing PDF…', 'info'),
      });
      if (how === 'cancelled') return;
      toast(whatsAppInvoiceShareToast(how, errorHint), how === 'pdf_fallback' ? 'info' : 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not share invoice';
      toast(msg.length > 100 ? `${msg.slice(0, 99)}…` : msg, 'error');
      void reportActionFailed('invoice.whatsapp', err, { invoiceNumber: inv.invoiceNumber });
    } finally {
      setWhatsappBusyId(null);
    }
  };

  const [emailBusyId, setEmailBusyId] = useState<string | null>(null);

  const shareInvoiceEmail = async (inv: Invoice) => {
    if (emailBusyId) return;
    if (isSaleInvoice(inv)) {
      toast('Email this bill from Sales', 'error');
      return;
    }
    const email = inv.customerEmail;
    if (!email) {
      toast('Customer email not set on this invoice', 'warn' as never);
      return;
    }
    setEmailBusyId(inv.id);
    toast('Preparing email…', 'info');
    try {
      // Use HTML template path so logo + signature render correctly (same as print button)
      const { standaloneInvoicePdfBasename } = await import('../../lib/printStandaloneInvoice');
      const { htmlToBase64Pdf } = await import('../../lib/utils');
      const { generateStandaloneInvoiceHtml } = await import('../../lib/billTemplates');
      const { session } = await import('../../lib/session');
      const { api: apiInner } = await import('../../api');
      const bs =
        billSettings ?? ((await apiInner.settings.getBillSettings().catch(() => ({}))) as Record<string, unknown>);
      const user = session.getUser() as {
        companyName?: string;
        address?: string;
        phone?: string;
        email?: string;
        gstNumber?: string;
      } | null;
      const { resolveUpiQrDataUrl } = await import('../../lib/upiQr');
      const color = /^#[0-9a-fA-F]{3,8}$/.test(String(bs.primaryColor || '')) ? String(bs.primaryColor) : '#F27D26';
      const logoSrc = typeof bs.logoBase64 === 'string' && bs.logoBase64.startsWith('data:image/') ? bs.logoBase64 : '';
      const sigSrc =
        typeof bs.signatureBase64 === 'string' && bs.signatureBase64.startsWith('data:image/')
          ? bs.signatureBase64
          : '';
      const upiQrDataUrl = bs.bankUpiId ? await resolveUpiQrDataUrl(bs) : '';
      const html = generateStandaloneInvoiceHtml(
        inv,
        {
          companyName: user?.companyName,
          address: user?.address,
          phone: user?.phone,
          email: user?.email,
          gstNumber: user?.gstNumber,
        },
        {
          ...bs,
          logoBase64: logoSrc || bs.logoBase64,
          signatureBase64: sigSrc || bs.signatureBase64,
          primaryColor: color,
        },
        { qrDataUrl: upiQrDataUrl || undefined, hasGst: !!(inv as unknown as { taxTotal?: number }).taxTotal },
      );
      const filename = standaloneInvoicePdfBasename(inv.customerName, undefined, inv.invoiceNumber) + '.pdf';
      const pdfBase64 = await htmlToBase64Pdf(html, filename);
      if (!pdfBase64) throw new Error('Could not generate PDF');
      const { fetchApi } = await import('../../api');
      await fetchApi('/email/send-invoice', {
        method: 'POST',
        body: JSON.stringify({ toEmail: email, toName: inv.customerName, invoiceId: inv.id, pdfBase64, filename }),
      });
      toast('Email sent ✅', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Email failed', 'error');
    } finally {
      setEmailBusyId(null);
    }
  };

  const openInvoice = async (inv: Invoice) => {
    if (!isSaleInvoice(inv) || (inv.items && inv.items.length > 0)) {
      setSelectedInvoice(inv);
      return;
    }
    try {
      const bill = await loadSaleBill(inv);
      const items: LineItem[] = (bill.groupedItems || []).map(g => ({
        description: g.productName,
        qty: g.quantity,
        rate: g.netPrice,
        gstPercent: bill.gstRate || 0,
        discountPercent: g.discountPercent,
        taxable: g.lineTotal,
        tax: 0,
        total: g.lineTotal,
      }));
      setSelectedInvoice({
        ...inv,
        items,
        customerPhone: bill.vendor.phone || inv.customerPhone,
        customerAddress: bill.vendor.address || inv.customerAddress,
        customerGstin: bill.vendor.gstNumber || inv.customerGstin,
        subtotal: bill.totalValue || inv.subtotal,
        grandTotal: bill.totalBilled || bill.totalValue || inv.grandTotal,
        gstEnabled: bill.items.some(i => i.gstApplied === true),
      });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not open bill', 'error');
      setSelectedInvoice(inv);
    }
  };

  if (loading)
    return (
      <div className="py-20">
        <LoadingSpinner />
      </div>
    );

  // Deleted invoices are soft-cancelled — never show them in the working list.
  const activeInvoices = invoices.filter(i => i.status !== 'cancelled');
  const outstanding = activeInvoices
    .filter(i => i.status !== 'draft' && i.status !== 'paid')
    .reduce((s, i) => s + invoiceDue(i), 0);
  const paidTotal = activeInvoices.reduce((s, i) => s + (Number(i.paidAmount) || 0), 0);
  const overdueInvoices = activeInvoices.filter(i => isOverdueInvoice(i));
  const filteredInvoices = activeInvoices.filter(i => {
    if (statusFilter === 'all') return true;
    if (statusFilter === 'overdue') return isOverdueInvoice(i);
    return i.status === statusFilter;
  });
  const invoiceStatusTabs = [
    { id: 'all', label: 'All', count: activeInvoices.length },
    { id: 'draft', label: 'Draft', count: activeInvoices.filter(i => i.status === 'draft').length },
    { id: 'sent', label: 'Sent', count: activeInvoices.filter(i => i.status === 'sent').length },
    { id: 'overdue', label: 'Overdue', count: overdueInvoices.length },
    { id: 'paid', label: 'Paid', count: activeInvoices.filter(i => i.status === 'paid').length },
  ] as const;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-4 sm:space-y-6 pb-14 sm:pb-0"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">{invoicesLabel}</h1>
          <p className="mt-1 text-sm text-gray-500">Create bills, follow payments, and spot overdue balances.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportToCsv(
                filteredInvoices.map(inv => ({
                  Invoice: inv.invoiceNumber,
                  Customer: inv.customerName,
                  Date: String(inv.invoiceDate || '').slice(0, 10),
                  Due: inv.dueDate ? String(inv.dueDate).slice(0, 10) : '',
                  Status: isOverdueInvoice(inv) ? 'Overdue' : inv.status,
                  Total: inv.grandTotal,
                  Paid: Number(inv.paidAmount) || 0,
                  Balance: invoiceDue(inv),
                })),
                'invoices',
              )
            }
            disabled={filteredInvoices.length === 0}
            className="inline-flex items-center gap-2 px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-45"
          >
            <Download size={16} /> <span className="hidden sm:inline">Export CSV</span>
          </button>
          <button
            type="button"
            onClick={load}
            aria-label="Refresh invoices"
            title="Refresh invoices"
            className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
          >
            <RefreshCw size={16} />
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 bg-brand text-white rounded-xl text-sm font-bold shadow-sm hover:bg-brand-dark whitespace-nowrap"
            >
              <Plus size={16} /> {t('invoices.newInvoice')}
            </button>
          )}
          {onCreatePurchase && (
            <button
              type="button"
              onClick={onCreatePurchase}
              className="hidden lg:inline-flex items-center gap-1.5 px-4 py-2.5 border border-gray-200 bg-white text-gray-800 rounded-xl text-sm font-bold"
            >
              <Plus size={16} /> New Purchase
            </button>
          )}
        </div>
      </div>

      {!loadError && (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-2 sm:gap-3">
          {[
            {
              label: 'Invoices',
              value: String(activeInvoices.length),
              detail: `${activeInvoices.filter(i => i.status === 'draft').length} drafts`,
              tone: 'text-gray-900',
              icon: <FileText size={17} />,
            },
            {
              label: t('invoices.collected'),
              value: `₹${paidTotal.toLocaleString('en-IN')}`,
              detail: 'Payments recorded',
              tone: 'text-emerald-700',
              icon: <Check size={17} />,
            },
            {
              label: t('invoices.outstanding'),
              value: `₹${outstanding.toLocaleString('en-IN')}`,
              detail: 'Unpaid sent invoices',
              tone: 'text-amber-700',
              icon: <IndianRupee size={17} />,
            },
            {
              label: 'Overdue',
              value: `₹${overdueInvoices.reduce((sum, inv) => sum + invoiceDue(inv), 0).toLocaleString('en-IN')}`,
              detail: `${overdueInvoices.length} invoice${overdueInvoices.length === 1 ? '' : 's'} past due`,
              tone: 'text-rose-700',
              icon: <CalendarClock size={17} />,
            },
          ].map(card => (
            <div
              key={card.label}
              className="min-w-0 rounded-2xl border border-gray-200/80 bg-white p-3 sm:p-4 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2 text-gray-400">
                <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wide">{card.label}</span>
                {card.icon}
              </div>
              <p className={cn('mt-2 text-lg sm:text-2xl font-bold tabular-nums truncate', card.tone)}>{card.value}</p>
              <p className="mt-1 text-[10px] sm:text-xs text-gray-500 truncate">{card.detail}</p>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-2xl border border-gray-200/80 bg-white p-3 sm:p-4 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
          <label className="relative block flex-1 min-w-0">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <input
              type="search"
              value={customerQuery}
              onChange={e => setCustomerQuery(e.target.value)}
              placeholder={t('invoices.filterCustomer')}
              aria-label={t('invoices.filterCustomer')}
              className="w-full min-h-11 pl-10 pr-3 border border-gray-200 rounded-xl text-sm bg-gray-50/60 focus:bg-white focus:ring-2 focus:ring-brand focus:outline-none"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <DateRangeFilter value={dateFilter} onChange={setDateFilter} />
            {!serviceProductUx && (
              <select
                value={pdfStyle}
                onChange={e => {
                  const v = e.target.value as 'modern' | 'classic' | 'minimal';
                  setPdfStyle(v);
                  localStorage.setItem('dg_inv_style', v);
                  void api.settings
                    .updateBillSettings({ ...billSettings, invoiceTemplateStyle: v })
                    .then(saved => setBillSettings(saved || { ...billSettings, invoiceTemplateStyle: v }))
                    .catch(() => {});
                }}
                className="px-3 py-2.5 border border-gray-200 rounded-xl text-sm bg-white focus:ring-2 focus:ring-brand"
                aria-label="Invoice template"
              >
                <option value="modern">Modern template</option>
                <option value="classic">Classic (Tally)</option>
                <option value="minimal">Minimal template</option>
              </select>
            )}
          </div>
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="Filter invoices by status">
          {invoiceStatusTabs.map(tab => {
            const selected = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setStatusFilter(tab.id)}
                className={cn(
                  'inline-flex items-center gap-2 shrink-0 rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold transition-colors',
                  selected ? 'bg-gray-900 text-white' : 'bg-gray-50 text-gray-600 hover:bg-gray-100',
                )}
              >
                {tab.label}
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[10px]',
                    selected ? 'bg-white/15 text-white' : 'bg-white text-gray-500',
                  )}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {loadError && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="font-semibold text-rose-800">Invoices could not be loaded</p>
            <p className="mt-1 text-sm text-rose-700">{loadError}</p>
          </div>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-700 px-4 py-2.5 text-sm font-semibold text-white"
          >
            <RefreshCw size={15} /> Try again
          </button>
        </div>
      )}

      {/* Invoice list */}
      {!loadError &&
        (activeInvoices.length === 0 ? (
          <>
            <div className="sm:hidden">
              <MobileEmptyState
                icon={<FileText />}
                title={customerFilter ? t('invoices.noMatching') : t('invoices.noInvoicesYet')}
                subtitle={customerFilter ? t('invoices.noMatching') : t('invoices.emptySubtitle')}
              />
            </div>
            <div className="hidden sm:block bg-white rounded-2xl border border-gray-100 shadow-sm p-12 text-center">
              <FileText size={48} className="mx-auto mb-3 text-gray-300" />
              <p className="text-gray-500 font-medium text-lg">
                {customerFilter ? t('invoices.noMatching') : t('invoices.noInvoicesYet')}
              </p>
              <p className="text-gray-400 text-sm mt-1">
                {customerFilter ? t('invoices.filterCustomer') : t('invoices.emptySubtitle')}
              </p>
            </div>
          </>
        ) : (
          <>
            {filteredInvoices.length === 0 ? (
              <div className="sm:hidden py-8 text-center text-[12px] text-gray-400 font-medium">
                {t('invoices.noMatching')}
              </div>
            ) : (
              <div className="sm:hidden space-y-2">
                {filteredInvoices.map(inv => (
                  <div key={inv.id} className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                    <button
                      type="button"
                      onClick={() => void openInvoice(inv)}
                      className="w-full text-left px-2.5 py-2 active:bg-gray-50"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-mono font-semibold text-[12px] text-gray-900 truncate">
                            {inv.invoiceNumber}
                          </p>
                          <p className="text-[13px] font-bold text-gray-800 truncate">{inv.customerName}</p>
                          <p className="text-[10px] text-gray-400 mt-0.5">
                            {formatDate(inv.invoiceDate)}
                            {inv.dueDate ? ` · Due ${formatDate(inv.dueDate)}` : ''}
                          </p>
                        </div>
                        <div className="text-right shrink-0 space-y-0.5">
                          <p className="text-[13px] font-bold text-gray-900 tabular-nums">
                            ₹{inv.grandTotal.toLocaleString('en-IN')}
                          </p>
                          {(inv.advanceApplied || 0) > 0.001 && (
                            <p className="text-[10px] text-emerald-600">
                              Adv ₹{Number(inv.advanceApplied).toLocaleString('en-IN')}
                            </p>
                          )}
                          {statusBadge(inv.status, isOverdueInvoice(inv))}
                        </div>
                      </div>
                      {invoiceDue(inv) > 0.001 && inv.status !== 'draft' && (
                        <p className="mt-1.5 text-[11px] font-semibold text-gray-600">
                          Balance due{' '}
                          <span
                            className={cn('tabular-nums', isOverdueInvoice(inv) ? 'text-rose-700' : 'text-amber-700')}
                          >
                            ₹{invoiceDue(inv).toLocaleString('en-IN')}
                          </span>
                        </p>
                      )}
                    </button>
                    <div className="flex items-center justify-end gap-0.5 border-t border-gray-50 px-1.5 py-0.5">
                      <button
                        type="button"
                        onClick={() => printInvoice(inv)}
                        className="p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-brand hover:bg-orange-50 rounded-lg"
                        title={t('invoices.printPdf')}
                        aria-label={t('common.print')}
                      >
                        <Printer size={14} />
                      </button>
                      {canEdit && canReturnSale(inv) && (
                        <button
                          type="button"
                          onClick={() => void openSaleReturn(inv)}
                          className="p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-amber-700 hover:bg-amber-50 rounded-lg"
                          title="Return"
                          aria-label="Return sale"
                        >
                          <Undo2 size={14} />
                        </button>
                      )}
                      {canEdit && canEditInvoice(inv) && (
                        <button
                          type="button"
                          onClick={() => openEdit(inv)}
                          className="p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-gray-600 hover:bg-gray-50 rounded-lg"
                          title={t('invoices.editInvoice')}
                          aria-label={t('common.edit')}
                        >
                          <Pencil size={14} />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={whatsappBusyId === inv.id}
                        onClick={() => shareInvoiceWhatsApp(inv)}
                        className="p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-green-600 hover:bg-green-50 rounded-lg disabled:opacity-50"
                        title="Share on WhatsApp"
                        aria-label="Share invoice on WhatsApp"
                      >
                        <MessageCircle size={14} />
                      </button>
                      {!isSaleInvoice(inv) && (
                        <button
                          type="button"
                          disabled={emailBusyId === inv.id}
                          onClick={() => shareInvoiceEmail(inv)}
                          className="p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-blue-600 hover:bg-blue-50 rounded-lg disabled:opacity-50"
                          title="Send by Email"
                          aria-label="Send invoice by email"
                        >
                          <Mail size={14} />
                        </button>
                      )}
                      {canEdit && inv.status === 'draft' && !isSaleInvoice(inv) && (
                        <button
                          type="button"
                          onClick={() => handleStatus(inv, 'sent')}
                          className="p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-blue-600 hover:bg-blue-50 rounded-lg"
                          title="Mark Sent"
                          aria-label="Mark sent"
                        >
                          <Send size={14} />
                        </button>
                      )}
                      {canEdit && canRecordPayment(inv) && (
                        <button
                          type="button"
                          onClick={() => openRecordPayment(inv)}
                          className="p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-emerald-600 hover:bg-emerald-50 rounded-lg"
                          title={t('finance.recordPayment')}
                          aria-label={t('finance.recordPayment')}
                        >
                          <IndianRupee size={14} />
                        </button>
                      )}
                      {canEdit && !isSaleInvoice(inv) && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(inv)}
                          className="p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-rose-500 hover:bg-rose-50 rounded-lg"
                          title={invoiceHasPayments(inv) ? 'Has payments — delete payments in Finance first' : 'Delete'}
                          aria-label={
                            invoiceHasPayments(inv) ? 'Cannot delete invoice with payments' : 'Delete invoice'
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Desktop / tablet table */}
            {filteredInvoices.length === 0 ? (
              <div className="hidden sm:block rounded-2xl border border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
                No invoices match this filter. Choose another status or adjust your search and date range.
              </div>
            ) : (
              <div className="hidden sm:block bg-white rounded-2xl border border-gray-200/80 shadow-sm overflow-x-auto">
                <table className="w-full text-sm min-w-[920px]">
                  <thead>
                    <tr className="bg-gray-50/80 border-b-2 border-gray-200">
                      <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase text-left">Invoice</th>
                      <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase text-left">Customer</th>
                      <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase">Date</th>
                      <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase">Due date</th>
                      <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase text-right">Total</th>
                      <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase text-right">Balance</th>
                      <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase text-center">Status</th>
                      <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredInvoices.map(inv => (
                      <tr
                        key={inv.id}
                        className="hover:bg-gray-50/80 transition-colors cursor-pointer"
                        onClick={() => void openInvoice(inv)}
                      >
                        <td className="px-4 py-3 font-mono font-semibold text-sm text-gray-900">{inv.invoiceNumber}</td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-gray-900">{inv.customerName}</p>
                          {inv.customerGstin && (
                            <p className="text-[10px] text-gray-400 font-mono">{inv.customerGstin}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center text-gray-600">{formatDate(inv.invoiceDate)}</td>
                        <td
                          className={cn(
                            'px-4 py-3 text-center',
                            isOverdueInvoice(inv) ? 'font-semibold text-rose-700' : 'text-gray-600',
                          )}
                        >
                          {inv.dueDate ? formatDate(inv.dueDate) : <span className="text-gray-400">—</span>}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums">
                          ₹{inv.grandTotal.toLocaleString('en-IN')}
                        </td>
                        <td
                          className={cn(
                            'px-4 py-3 text-right font-semibold tabular-nums',
                            isOverdueInvoice(inv) ? 'text-rose-700' : 'text-gray-700',
                          )}
                        >
                          {invoiceDue(inv) > 0.001 ? `₹${invoiceDue(inv).toLocaleString('en-IN')}` : '—'}
                        </td>
                        <td className="px-4 py-3 text-center">{statusBadge(inv.status, isOverdueInvoice(inv))}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1" onClick={e => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => printInvoice(inv)}
                              className="p-1.5 text-brand hover:bg-orange-50 rounded-lg"
                              title="Print"
                              aria-label="Print invoice"
                            >
                              <Printer size={15} />
                            </button>
                            {canEdit && canReturnSale(inv) && (
                              <button
                                type="button"
                                onClick={() => void openSaleReturn(inv)}
                                className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-50 rounded-lg"
                                title="Return"
                                aria-label="Return sale"
                              >
                                <Undo2 size={15} /> Return
                              </button>
                            )}
                            {canEdit && canEditInvoice(inv) && (
                              <button
                                type="button"
                                onClick={() => openEdit(inv)}
                                className="p-1.5 text-gray-600 hover:bg-gray-50 rounded-lg"
                                title={t('invoices.editInvoice')}
                                aria-label={t('common.edit')}
                              >
                                <Pencil size={15} />
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={whatsappBusyId === inv.id}
                              onClick={() => shareInvoiceWhatsApp(inv)}
                              className="p-1.5 text-green-600 hover:bg-green-50 rounded-lg disabled:opacity-50"
                              title="Share on WhatsApp"
                              aria-label="Share invoice on WhatsApp"
                            >
                              <MessageCircle size={15} />
                            </button>
                            {canEdit && inv.status === 'draft' && !isSaleInvoice(inv) && (
                              <button
                                type="button"
                                onClick={() => handleStatus(inv, 'sent')}
                                className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg"
                                title="Mark Sent"
                              >
                                <Send size={15} />
                              </button>
                            )}
                            {canEdit && canRecordPayment(inv) && (
                              <button
                                type="button"
                                onClick={() => openRecordPayment(inv)}
                                className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg"
                                title={t('finance.recordPayment')}
                              >
                                <IndianRupee size={15} />
                              </button>
                            )}
                            {canEdit && !isSaleInvoice(inv) && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(inv)}
                                className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                                title={
                                  invoiceHasPayments(inv) ? 'Has payments — delete payments in Finance first' : 'Delete'
                                }
                              >
                                <Trash2 size={15} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ))}

      {/* Create / edit modal — edit always uses standalone form; create stays unified for non-service */}
      <AnimatePresence>
        {createOpen &&
          (editingInvoice || !useUnifiedCreate ? (
            <CreateInvoiceModal
              editingInvoice={editingInvoice}
              initialParty={openPrefill ? { customerName: prefillCustomerName(openPrefill) } : undefined}
              initialPrefill={openPrefill}
              onClose={closeCreate}
              onCreated={() => {
                closeCreate();
                load();
              }}
            />
          ) : (
            <CreateUnifiedBillModal
              initialPrefill={openPrefill}
              onClose={closeCreate}
              onCreated={() => {
                closeCreate();
                load();
              }}
            />
          ))}
      </AnimatePresence>

      {/* Detail modal */}
      <AnimatePresence>
        {selectedInvoice && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"
            onClick={() => setSelectedInvoice(null)}
          >
            <motion.div
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.95 }}
              onClick={e => e.stopPropagation()}
              className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6"
            >
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-lg font-bold">{selectedInvoice.invoiceNumber}</h3>
                  <p className="text-sm text-gray-500">{selectedInvoice.customerName}</p>
                </div>
                <div className="flex items-center gap-2">
                  {statusBadge(selectedInvoice.status, isOverdueInvoice(selectedInvoice))}
                  <button
                    type="button"
                    onClick={() => setSelectedInvoice(null)}
                    className="p-1.5 text-gray-400 hover:bg-gray-100 rounded-lg"
                    aria-label="Close"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>
              {invoiceHasGst(selectedInvoice) &&
                selectedInvoice.status !== 'cancelled' &&
                !isSaleInvoice(selectedInvoice) && (
                  <InvoiceEInvoiceButtons
                    invoice={selectedInvoice}
                    onUpdated={patch => {
                      setSelectedInvoice(prev => (prev ? { ...prev, ...patch } : prev));
                      setInvoices(prev =>
                        prev.map(inv => (inv.id === selectedInvoice.id ? { ...inv, ...patch } : inv)),
                      );
                    }}
                  />
                )}
              <div className="overflow-x-auto mb-4">
                <table className="w-full text-sm min-w-[420px]">
                  <thead>
                    <tr className="border-b border-gray-200 text-xs text-gray-400 uppercase">
                      <th className="py-2 text-left">Item</th>
                      <th className="py-2 text-right">Qty</th>
                      <th className="py-2 text-right">Rate</th>
                      {invoiceHasGst(selectedInvoice) && <th className="py-2 text-right">GST</th>}
                      <th className="py-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedInvoice.items.map((it, i) => (
                      <tr key={i} className="border-b border-gray-50">
                        <td className="py-2">{it.description}</td>
                        <td className="py-2 text-right">
                          {formatBillQty(Number(it.qty) || 0)}
                          {it.unit ? ` ${it.unit}` : ''}
                        </td>
                        <td className="py-2 text-right">₹{Number(it.rate).toLocaleString('en-IN')}</td>
                        {invoiceHasGst(selectedInvoice) && <td className="py-2 text-right">{it.gstPercent}%</td>}
                        <td className="py-2 text-right font-medium">₹{Number(it.total).toLocaleString('en-IN')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="text-right space-y-1 mb-4">
                <p className="text-sm text-gray-500">Subtotal: ₹{selectedInvoice.subtotal.toLocaleString('en-IN')}</p>
                {invoiceHasGst(selectedInvoice) && (
                  <p className="text-sm text-gray-500">Tax: ₹{selectedInvoice.taxTotal.toLocaleString('en-IN')}</p>
                )}
                <p className="text-lg font-bold">Total: ₹{selectedInvoice.grandTotal.toLocaleString('en-IN')}</p>
                {selectedInvoice.dueDate && (
                  <p
                    className={cn(
                      'text-sm',
                      isOverdueInvoice(selectedInvoice) ? 'font-semibold text-rose-700' : 'text-gray-500',
                    )}
                  >
                    Due {formatDate(selectedInvoice.dueDate)}
                    {isOverdueInvoice(selectedInvoice) ? ' · overdue' : ''}
                  </p>
                )}
                {(selectedInvoice.advanceApplied || 0) > 0.001 && (
                  <p className="text-sm text-emerald-600">
                    Advance payment: ₹{Number(selectedInvoice.advanceApplied).toLocaleString('en-IN')}
                  </p>
                )}
                {(invoiceDue(selectedInvoice) || 0) > 0.001 && (
                  <p className="text-sm font-bold text-rose-600">
                    Outstanding: ₹{invoiceDue(selectedInvoice).toLocaleString('en-IN')}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                {canEdit && canRecordPayment(selectedInvoice) && (
                  <button
                    type="button"
                    onClick={() => openRecordPayment(selectedInvoice)}
                    className="flex-1 py-2.5 bg-emerald-600 text-white rounded-xl font-bold flex items-center justify-center gap-2"
                  >
                    <IndianRupee size={16} /> {t('finance.recordPayment')}
                  </button>
                )}
                {canEdit && canReturnSale(selectedInvoice) && (
                  <button
                    type="button"
                    onClick={() => void openSaleReturn(selectedInvoice)}
                    className="flex-1 py-2.5 border border-amber-200 text-amber-800 rounded-xl font-bold flex items-center justify-center gap-2"
                  >
                    <Undo2 size={16} /> Return
                  </button>
                )}
                {canEdit && canEditInvoice(selectedInvoice) && (
                  <button
                    type="button"
                    onClick={() => openEdit(selectedInvoice)}
                    className="flex-1 py-2.5 border border-gray-200 text-gray-800 rounded-xl font-bold flex items-center justify-center gap-2"
                  >
                    <Pencil size={16} /> {t('common.edit')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => printInvoice(selectedInvoice)}
                  className="flex-1 py-2.5 bg-brand text-white rounded-xl font-bold flex items-center justify-center gap-2"
                >
                  <Printer size={16} /> Print
                </button>
                <button
                  type="button"
                  disabled={whatsappBusyId === selectedInvoice.id}
                  onClick={() => shareInvoiceWhatsApp(selectedInvoice)}
                  className="px-4 py-2.5 border border-green-200 text-green-700 rounded-xl font-medium text-sm inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <MessageCircle size={16} />
                  {whatsappBusyId === selectedInvoice.id ? 'Preparing…' : 'WhatsApp'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {returnTarget && (
        <AppModal title={`Return — ${returnTarget.title}`} onClose={() => setReturnTarget(null)} size="md">
          <div className="space-y-3">
            {returnTarget.items.map((it, idx) => (
              <div key={it.productId} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium truncate">{it.name}</p>
                  <p className="text-xs text-gray-500">Sold {it.maxQty}</p>
                </div>
                <input
                  type="number"
                  min={0}
                  max={it.maxQty}
                  value={it.qty || ''}
                  onChange={e => {
                    const n = Math.min(it.maxQty, Math.max(0, parseInt(e.target.value, 10) || 0));
                    setReturnTarget(prev =>
                      prev
                        ? { ...prev, items: prev.items.map((row, i) => (i === idx ? { ...row, qty: n } : row)) }
                        : prev,
                    );
                  }}
                  className="w-24 px-2 py-2 border border-gray-200 rounded-lg text-sm text-center"
                  aria-label={`Return qty for ${it.name}`}
                />
              </div>
            ))}
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setReturnTarget(null)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={returnBusy}
                onClick={() => void submitSaleReturn()}
                className="flex-1 py-2.5 bg-amber-600 text-white rounded-xl font-bold disabled:opacity-60"
              >
                {returnBusy ? 'Saving…' : 'Save return'}
              </button>
            </div>
          </div>
        </AppModal>
      )}

      {/* Record Payment — sale bills use vendor-finance (same as Sales); standalone use invoice-finance */}
      {payTarget && (
        <AppModal
          title={t('finance.recordPayment')}
          onClose={() => setPayTarget(null)}
          size="md"
          zIndex={110}
          footer={
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl font-medium"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                form="invoice-record-payment"
                disabled={paySubmitting}
                className="flex-1 py-2.5 bg-emerald-600 text-white rounded-xl font-bold disabled:opacity-60"
              >
                {paySubmitting ? t('common.saving') : t('finance.recordPayment')}
              </button>
            </div>
          }
        >
          <p className="text-sm text-gray-500 text-center mb-4">
            {payTarget.invoiceNumber} — {payTarget.customerName}
            <br />
            Bill: ₹{payTarget.grandTotal.toLocaleString('en-IN')} • Due: ₹
            {invoiceDue(payTarget).toLocaleString('en-IN')}
          </p>
          <form
            id="invoice-record-payment"
            onSubmit={e => {
              e.preventDefault();
              void submitRecordPayment();
            }}
            className="space-y-3"
          >
            <div>
              <label htmlFor="invoice-payment-amount" className="block text-xs font-medium text-gray-600 mb-1">
                {t('finance.amount')} (₹)
              </label>
              <input
                id="invoice-payment-amount"
                type="number"
                min="0.01"
                step="0.01"
                required
                value={payForm.amount}
                onChange={e => setPayForm({ ...payForm, amount: e.target.value })}
                className={formControlClass}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="invoice-payment-date" className="block text-xs font-medium text-gray-600 mb-1">
                  {t('finance.paymentDate')}
                </label>
                <input
                  id="invoice-payment-date"
                  type="date"
                  value={payForm.paymentDate}
                  onChange={e => setPayForm({ ...payForm, paymentDate: e.target.value })}
                  className={formControlClass}
                />
              </div>
              <div>
                <label htmlFor="invoice-payment-method" className="block text-xs font-medium text-gray-600 mb-1">
                  {t('finance.paymentMethod')}
                </label>
                <select
                  id="invoice-payment-method"
                  value={payForm.paymentMethod}
                  onChange={e => setPayForm({ ...payForm, paymentMethod: e.target.value })}
                  className={formControlClass}
                >
                  <option value="Cash">{t('finance.cash')}</option>
                  <option value="Bank Transfer">{t('finance.bankTransfer')}</option>
                  <option value="UPI">{t('finance.upi')}</option>
                  <option value="Cheque">{t('finance.cheque')}</option>
                  <option value="Other">{t('finance.other')}</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="invoice-payment-reference" className="block text-xs font-medium text-gray-600 mb-1">
                {t('finance.reference')}
              </label>
              <input
                id="invoice-payment-reference"
                type="text"
                value={payForm.referenceNumber}
                onChange={e => setPayForm({ ...payForm, referenceNumber: e.target.value })}
                placeholder="Optional"
                className={formControlClass}
              />
            </div>
            <div>
              <label htmlFor="invoice-payment-notes" className="block text-xs font-medium text-gray-600 mb-1">
                {t('finance.notes')}
              </label>
              <input
                id="invoice-payment-notes"
                type="text"
                value={payForm.notes}
                onChange={e => setPayForm({ ...payForm, notes: e.target.value })}
                placeholder="Optional"
                className={formControlClass}
              />
            </div>
          </form>
        </AppModal>
      )}

      {/* Delete confirm — blocked when payments exist (ledger guard) */}
      {deleteTarget && (
        <AppModal
          title={invoiceHasPayments(deleteTarget) ? t('invoices.cannotDeleteTitle') : t('invoices.deleteInvoiceTitle')}
          onClose={() => setDeleteTarget(null)}
          size="sm"
          footer={
            invoiceHasPayments(deleteTarget) ? (
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="flex-1 py-2.5 border border-gray-200 rounded-xl font-medium"
                >
                  {t('common.ok')}
                </button>
                {onOpenFinance && (
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteTarget(null);
                      onOpenFinance();
                    }}
                    className="flex-1 py-2.5 bg-brand text-white rounded-xl font-bold"
                  >
                    {t('invoices.openFinance')}
                  </button>
                )}
              </div>
            ) : (
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="flex-1 py-2.5 border border-gray-200 rounded-xl font-medium"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="flex-1 py-2.5 bg-rose-600 text-white rounded-xl font-bold"
                >
                  {t('common.delete')}
                </button>
              </div>
            )
          }
        >
          {invoiceHasPayments(deleteTarget) ? (
            <div className="text-center">
              <p className="text-sm text-gray-500 mb-1">
                {deleteTarget.invoiceNumber} — ₹{deleteTarget.grandTotal.toLocaleString('en-IN')}
              </p>
              <p className="text-sm text-gray-600">
                {t('invoices.deleteBlockedPrefix')} ₹{Number(deleteTarget.paidAmount).toLocaleString('en-IN')}{' '}
                {t('invoices.deleteBlockedSuffix')}
                {serviceProductUx ? ` ${t('invoices.deleteBlockedFinanceHint')}` : ''}
              </p>
            </div>
          ) : (
            <p className="text-sm text-gray-500 text-center">
              {deleteTarget.invoiceNumber} — ₹{deleteTarget.grandTotal.toLocaleString('en-IN')}
            </p>
          )}
        </AppModal>
      )}
    </motion.div>
  );
}

export type InvoicePartyPrefill = {
  partyType?: 'vendor' | 'customer' | null;
  partyId?: string | null;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  customerAddress?: string;
  customerGstin?: string;
};

type InvoiceParty = {
  key: string; // vendor:ID | customer:ID
  label: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  gstin: string;
  partyType: 'vendor' | 'customer';
  partyId: string;
};

// Create Invoice Modal
export function CreateInvoiceModal({
  onClose,
  onCreated,
  initialParty,
  initialPrefill,
  editingInvoice,
}: {
  onClose: () => void;
  onCreated: () => void;
  initialParty?: InvoicePartyPrefill | null;
  initialPrefill?: Record<string, string> | null;
  editingInvoice?: Invoice | null;
}) {
  const { toast } = useToast();
  const { t } = useTranslation();
  const cfg = useBusinessConfig();
  const isService = cfg.type === 'service';
  const serviceProductUx = isServiceProductUx(cfg.type);
  const vendorPartyKind = isService ? 'Client' : 'Vendor';
  const [invoiceNumber, setInvoiceNumber] = useState(() => editingInvoice?.invoiceNumber || '');
  const [createdInvoice, setCreatedInvoice] = useState<Invoice | null>(null);
  const [form, setForm] = useState({
    customerName:
      editingInvoice?.customerName || initialParty?.customerName || prefillCustomerName(initialPrefill) || '',
    customerGstin: editingInvoice?.customerGstin || initialParty?.customerGstin || '',
    customerAddress: editingInvoice?.customerAddress || initialParty?.customerAddress || '',
    customerPhone: editingInvoice?.customerPhone || initialParty?.customerPhone || '',
    customerEmail: editingInvoice?.customerEmail || initialParty?.customerEmail || '',
    invoiceDate: editingInvoice?.invoiceDate ? String(editingInvoice.invoiceDate).slice(0, 10) : localDateISO(),
    dueDate: editingInvoice?.dueDate ? String(editingInvoice.dueDate).slice(0, 10) : '',
    notes: editingInvoice?.notes || '',
    terms: editingInvoice?.terms || '',
  });
  const [gstBilling, setGstBilling] = useState(() =>
    editingInvoice ? invoiceHasGst(editingInvoice) : isGstBillingEnabled(null),
  );
  const [billUnits, setBillUnits] = useState<string[]>(() => normalizeBillUnits(undefined));
  const [rows, setRows] = useState<InvoiceLineRow[]>(() => {
    if (editingInvoice?.items?.length) {
      const gstOn = invoiceHasGst(editingInvoice);
      return editingInvoice.items.map(it => ({
        description: it.description || '',
        hsnSac: it.hsnSac || '',
        qty: Number(it.qty) || 1,
        unit: normalizeLineUnit(it.unit, DEFAULT_BILL_UNIT),
        rate: Number(it.rate) || 0,
        gstPercent: gstOn ? Number(it.gstPercent) || 0 : 0,
        discountPercent: Number(it.discountPercent) || 0,
        productId: it.productId || '',
      }));
    }
    const gstOn = isGstBillingEnabled(null);
    const pname = prefillProductName(initialPrefill);
    const qty = parsePrefillQty(initialPrefill?.qty);
    if (!pname) return [emptyRow(gstOn)];
    return [{ ...emptyRow(gstOn), description: pname, qty }];
  });
  const [submitting, setSubmitting] = useState(false);
  const [parties, setParties] = useState<InvoiceParty[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [priceRules, setPriceRules] = useState<PriceRule[]>([]);
  const [quickAdd, setQuickAdd] = useState<{ idx: number; name: string } | null>(null);
  const [partyKey, setPartyKey] = useState(() => {
    if (editingInvoice?.partyType && editingInvoice?.partyId) {
      return `${editingInvoice.partyType}:${editingInvoice.partyId}`;
    }
    if (initialParty?.partyType && initialParty?.partyId) {
      return `${initialParty.partyType}:${initialParty.partyId}`;
    }
    return '';
  });
  /** Phone stepper only; desktop shows all sections. */
  const [step, setStep] = useState(0);
  const INVOICE_STEPS = ['Party', 'Items', 'Review'];
  const resolveTokenRef = useRef<Record<number, number>>({});

  const pricingVendorId = partyKey.startsWith('vendor:') ? partyKey.slice('vendor:'.length) : null;

  /** Prefer server resolve (Offline → local router); fall back to client catalog rules. */
  const resolveRowPrice = (idx: number, productId: string, vendorId: string | null, quantity: number) => {
    if (!productId || quantity <= 0) return;
    const token = (resolveTokenRef.current[idx] = (resolveTokenRef.current[idx] || 0) + 1);
    const qs = new URLSearchParams({
      productId,
      quantity: String(quantity),
    });
    if (vendorId) qs.set('vendorId', vendorId);
    fetchApi<{ price: number }>(`/price-lists/resolve?${qs}`)
      .then(d => {
        if (resolveTokenRef.current[idx] !== token) return;
        if (!d || typeof d.price !== 'number') return;
        setRows(prev => {
          const row = prev[idx];
          if (!row || row.productId !== productId || (row.qty || 0) !== quantity) return prev;
          return prev.map((r, i) => (i === idx ? { ...r, rate: d.price } : r));
        });
      })
      .catch(() => {
        const p = products.find(x => x.id === productId);
        if (!p) return;
        const rate = resolveCatalogPrice(p, priceRules, vendorId, quantity);
        setRows(prev => {
          const row = prev[idx];
          if (!row || row.productId !== productId) return prev;
          return prev.map((r, i) => (i === idx ? { ...r, rate } : r));
        });
      });
  };

  useEffect(() => {
    let cancelled = false;
    if (!editingInvoice) {
      fetchApi<{ number: string }>('/invoices/next-number')
        .then(r => {
          if (!cancelled) setInvoiceNumber(r.number);
        })
        .catch(() => {});
    }
    api.settings
      .getBillSettings()
      .then(s => {
        if (cancelled) return;
        const on = isGstBillingEnabled(s);
        const units = normalizeBillUnits(s?.billUnits);
        const unitDefault = defaultBillUnit(units);
        setBillUnits(units);
        if (editingInvoice) {
          setRows(prev => prev.map(r => ({ ...r, unit: normalizeLineUnit(r.unit, unitDefault) })));
          return;
        }
        setGstBilling(on);
        setRows(prev =>
          prev.map(r => ({
            ...r,
            gstPercent: on ? r.gstPercent || 18 : 0,
            hsnSac: on ? r.hsnSac : '',
            unit: unitDefault,
          })),
        );
      })
      .catch(() => {});
    // allSettled: one failing list must not wipe parties/products
    Promise.allSettled([
      api.vendors.list(),
      api.customers.list(),
      api.products.list(),
      fetchApi<PriceRule[]>('/price-lists'),
    ]).then(results => {
      if (cancelled) return;
      const vendors = asApiList<Vendor>(results[0].status === 'fulfilled' ? results[0].value : []);
      const customers = asApiList<Customer>(results[1].status === 'fulfilled' ? results[1].value : []);
      const productList = asApiList<Product>(results[2].status === 'fulfilled' ? results[2].value : []);
      const rules = asApiList<PriceRule>(results[3].status === 'fulfilled' ? results[3].value : []);

      try {
        const fromVendors: InvoiceParty[] = vendors
          .filter(v => v && v.id && v.id !== 'OWNER' && v.name)
          .map(v => ({
            key: `vendor:${v.id}`,
            label: `${v.name} (${vendorPartyKind})`,
            name: String(v.name),
            phone: v.phone || '',
            email: v.email || '',
            address: v.address || '',
            gstin: v.gstNumber || (v as { gstin?: string }).gstin || '',
            partyType: 'vendor' as const,
            partyId: v.id,
          }));
        const fromCustomers: InvoiceParty[] = customers
          .filter(c => c && c.id && c.name)
          .map(c => ({
            key: `customer:${c.id}`,
            label: `${c.name} (${isService ? 'Customer' : 'Client'})`,
            name: String(c.name),
            phone: c.phone || '',
            email: c.email || '',
            address: c.address || '',
            gstin: '',
            partyType: 'customer' as const,
            partyId: c.id,
          }));
        const list = [...fromVendors, ...fromCustomers].sort((a, b) =>
          String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' }),
        );
        setParties(list);
        setProducts(productList);
        setPriceRules(rules.filter(r => r && r.isActive !== false));
        if (initialParty?.partyType && initialParty?.partyId) {
          const key = `${initialParty.partyType}:${initialParty.partyId}`;
          const party = list.find(p => p.key === key);
          if (party) {
            setPartyKey(key);
            setForm(f => ({
              ...f,
              customerName: party.name || f.customerName,
              customerPhone: party.phone || f.customerPhone,
              customerEmail: party.email || f.customerEmail,
              customerAddress: party.address || f.customerAddress,
              customerGstin: party.gstin || f.customerGstin,
            }));
          }
        } else {
          const cname = prefillCustomerName(initialPrefill) || initialParty?.customerName;
          const party = matchByName(list, cname);
          if (party) {
            setPartyKey(party.key);
            setForm(f => ({
              ...f,
              customerName: party.name || f.customerName,
              customerPhone: party.phone || f.customerPhone,
              customerEmail: party.email || f.customerEmail,
              customerAddress: party.address || f.customerAddress,
              customerGstin: party.gstin || f.customerGstin,
            }));
          }
        }
        const pname = prefillProductName(initialPrefill);
        if (pname && !editingInvoice) {
          const p = matchByName(productList, pname);
          if (p) {
            const qty = parsePrefillQty(initialPrefill?.qty);
            const gstOn = isGstBillingEnabled(null);
            const hint = p.hsnCode ? suggestHsnRate(p.hsnCode) : null;
            setRows([
              {
                ...emptyRow(gstOn),
                productId: p.id,
                description: p.name,
                hsnSac: gstOn ? p.hsnCode || '' : '',
                qty,
                rate: resolveCatalogPrice(
                  p,
                  rules.filter(r => r && r.isActive !== false),
                  null,
                  qty,
                ),
                gstPercent: gstOn ? (p.gstRate ?? hint?.rate ?? 18) : 0,
              },
            ]);
          }
        }
      } catch {
        setParties([]);
        setProducts(productList);
        setPriceRules([]);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [initialParty?.partyType, initialParty?.partyId, vendorPartyKind, isService, editingInvoice]);

  const selectParty = (key: string) => {
    setPartyKey(key);
    if (!key) return;
    const party = parties.find(p => p.key === key);
    if (!party) return;
    setForm(f => ({
      ...f,
      customerName: party.name,
      customerPhone: party.phone || f.customerPhone,
      customerEmail: party.email || '',
      customerAddress: party.address || f.customerAddress,
      customerGstin: party.gstin || f.customerGstin,
    }));
    // Re-price catalog lines when vendor party changes (vendor-specific price list)
    const vendorId = party.partyType === 'vendor' ? party.partyId : null;
    const nextRows = rows.map(r => {
      if (!r.productId) return r;
      const p = products.find(x => x.id === r.productId);
      if (!p) return r;
      return { ...r, rate: resolveCatalogPrice(p, priceRules, vendorId, r.qty) };
    });
    setRows(nextRows);
    nextRows.forEach((r, i) => {
      if (r.productId) resolveRowPrice(i, r.productId, vendorId, r.qty || 1);
    });
  };

  const applyProduct = (idx: number, p: Product) => {
    const qty = rows[idx]?.qty || 1;
    const rate = resolveCatalogPrice(p, priceRules, pricingVendorId, qty);
    const hint = p.hsnCode ? suggestHsnRate(p.hsnCode) : null;
    setRows(prev =>
      prev.map((r, i) =>
        i === idx
          ? {
              ...r,
              productId: p.id,
              description: p.name,
              hsnSac: gstBilling ? p.hsnCode || r.hsnSac || '' : '',
              qty,
              rate,
              gstPercent: gstBilling ? (p.gstRate ?? hint?.rate ?? r.gstPercent ?? 18) : 0,
            }
          : r,
      ),
    );
    resolveRowPrice(idx, p.id, pricingVendorId, qty);
  };

  const applyCatalogItem = (idx: number, productId: string) => {
    if (!productId) {
      setRows(
        rows.map((r, i) =>
          i === idx
            ? {
                ...emptyRow(gstBilling, defaultBillUnit(billUnits)),
                qty: r.qty || 1,
                unit: r.unit || defaultBillUnit(billUnits),
              }
            : r,
        ),
      );
      return;
    }
    const p = products.find(x => x.id === productId);
    if (!p) return;
    applyProduct(idx, p);
  };

  const updateRowQty = (idx: number, qty: number) => {
    setRows(
      rows.map((r, i) => {
        if (i !== idx) return r;
        const next = { ...r, qty };
        if (r.productId) {
          const p = products.find(x => x.id === r.productId);
          if (p) next.rate = resolveCatalogPrice(p, priceRules, pricingVendorId, qty);
        }
        return next;
      }),
    );
    const row = rows[idx];
    if (row?.productId && qty > 0) {
      resolveRowPrice(idx, row.productId, pricingVendorId, qty);
    }
  };

  const totals = rows.reduce(
    (acc, r) => {
      const taxable = lineTaxable(r.qty, r.rate, r.discountPercent);
      const tax = Math.round(((taxable * (r.gstPercent || 0)) / 100) * 100) / 100;
      return { subtotal: acc.subtotal + taxable, tax: acc.tax + tax, grand: acc.grand + taxable + tax };
    },
    { subtotal: 0, tax: 0, grand: 0 },
  );

  const finishCreated = () => {
    setCreatedInvoice(null);
    onCreated();
  };

  const handleSubmit = async (status: 'draft' | 'sent') => {
    if (!form.customerName.trim()) {
      toast('Customer name is required', 'error');
      setStep(0);
      return;
    }
    const phoneErr = phoneValidationError(form.customerPhone);
    if (phoneErr) {
      toast(phoneErr, 'error');
      setStep(0);
      return;
    }
    const validRows = rows.filter(r => r.description.trim() && r.rate > 0);
    if (!validRows.length) {
      toast('Add at least one line item', 'error');
      setStep(1);
      return;
    }
    setSubmitting(true);
    try {
      const selected = parties.find(p => p.key === partyKey);
      let partyType: 'vendor' | 'customer' | null = selected?.partyType || null;
      let partyId: string | null = selected?.partyId || null;
      // Typed name not in Masters → create Client/Vendor so Collections & Clients stay in sync.
      if (!partyId && form.customerName.trim()) {
        const needle = form.customerName.trim().toLowerCase();
        const existing = parties.find(p => p.name.trim().toLowerCase() === needle);
        if (existing) {
          partyType = existing.partyType;
          partyId = existing.partyId;
        } else {
          try {
            const createdParty = await api.vendors.create({
              name: form.customerName.trim(),
              phone: form.customerPhone?.trim() || undefined,
              email: form.customerEmail?.trim() || undefined,
              address: form.customerAddress?.trim() || undefined,
              gstNumber: form.customerGstin?.trim() || undefined,
            });
            partyType = 'vendor';
            partyId = createdParty.id;
          } catch (createErr) {
            // Race / duplicate name — attach the existing row if we can find it.
            const listed = await api.vendors.list(form.customerName.trim());
            const hit = listed.find(v => v.name.trim().toLowerCase() === needle);
            if (!hit) throw createErr;
            partyType = 'vendor';
            partyId = hit.id;
          }
        }
      }
      // Offline: Notes / T&C / bank / payment terms come from Bill Customization settings, not the form.
      const payload = {
        ...form,
        ...(serviceProductUx ? { notes: '', terms: '' } : {}),
        gstEnabled: gstBilling,
        items: validRows.map(({ description, hsnSac, qty, unit, rate, gstPercent, discountPercent, productId }) => ({
          description,
          hsnSac: gstBilling ? hsnSac : '',
          qty,
          unit: editingInvoice ? normalizeLineUnit(unit, defaultBillUnit(billUnits)) : defaultBillUnit(billUnits),
          rate,
          gstPercent: gstBilling ? gstPercent : 0,
          discountPercent: discountPercent || 0,
          ...(productId ? { productId } : {}),
        })),
        partyType,
        partyId,
      };
      const created = editingInvoice
        ? await fetchApi<Invoice>(`/invoices/${editingInvoice.id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : await fetchApi<Invoice>('/invoices', {
            method: 'POST',
            body: JSON.stringify({ ...payload, invoiceNumber, status }),
          });
      toast(
        editingInvoice ? t('invoices.invoiceUpdated') : `Invoice ${created?.invoiceNumber || invoiceNumber} created`,
        'success',
      );
      // Cap: bake PDF under Documents/Dhandho/invoices/ for faster WhatsApp (failure ignored).
      if (created?.id) {
        scheduleBakeCapBillPdfCache(created);
      }
      if (editingInvoice) {
        onCreated();
        return;
      }
      // Stay open so vendor/client create can Print immediately
      if (created?.items && Array.isArray(created.items)) {
        setCreatedInvoice(created);
      } else {
        onCreated();
      }
    } catch (err) {
      toast((err as Error).message, 'error');
      void reportActionFailed('invoice.save', err);
    } finally {
      setSubmitting(false);
    }
  };

  const printCreated = async () => {
    if (!createdInvoice) return;
    try {
      await printStandaloneInvoice(createdInvoice, { businessType: cfg.type });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Print failed', 'error');
      void reportActionFailed('invoice.print', err, { invoiceNumber: createdInvoice.invoiceNumber });
    }
  };

  const goNext = () => {
    if (step === 0 && !form.customerName.trim()) {
      reportActionBlocked('invoice.save', 'Customer name is required');
      toast('Customer name is required', 'error');
      return;
    }
    if (step === 0) {
      const phoneErr = phoneValidationError(form.customerPhone);
      if (phoneErr) {
        toast(phoneErr, 'error');
        return;
      }
    }
    if (step === 1) {
      const validRows = rows.filter(r => r.description.trim() && r.rate > 0);
      if (!validRows.length) {
        reportActionBlocked('invoice.save', 'Add at least one line item');
        toast('Add at least one line item', 'error');
        return;
      }
    }
    setStep(s => Math.min(2, s + 1));
  };

  const productSelectOptions = (qty: number) =>
    products.map(p => {
      const listPrice = resolveCatalogPrice(p, priceRules, pricingVendorId, qty || 1);
      const fromList = priceRules.some(r => r.productId === p.id && (!r.vendorId || r.vendorId === pricingVendorId));
      return (
        <option key={p.id} value={p.id}>
          {p.name} — ₹{listPrice.toLocaleString('en-IN')}
          {fromList ? ' (price list)' : ''}
        </option>
      );
    });

  const lineFieldPrefix = useId();
  const renderLineItemFields = (row: InvoiceLineRow, idx: number): LineItemCardField[] => {
    const catalogPrice =
      row.productId && products.find(p => p.id === row.productId)
        ? resolveCatalogPrice(
            products.find(p => p.id === row.productId)!,
            priceRules,
            pricingVendorId,
            row.qty || 1,
          )
        : null;
    const fields: LineItemCardField[] = [
      {
        key: 'product',
        label: serviceProductUx ? 'Price List item' : 'Product',
        wide: true as const,
        controlId: `${lineFieldPrefix}-${idx}-product`,
        node: (
          <>
            <select
              id={`${lineFieldPrefix}-${idx}-product`}
              value={row.productId}
              onChange={e => applyCatalogItem(idx, e.target.value)}
              className={formControlClass}
            >
              <option value="">Custom item</option>
              {productSelectOptions(row.qty || 1)}
            </select>
            <button
              type="button"
              onClick={() => setQuickAdd({ idx, name: row.description })}
              className="text-xs font-bold text-brand mt-1"
            >
              + Add new product
            </button>
            {catalogPrice != null && row.rate !== catalogPrice && (
              <p className="text-[10px] text-amber-600 mt-1">
                Rate edited from price list ₹{catalogPrice.toLocaleString('en-IN')}
              </p>
            )}
          </>
        ),
      },
    ];
    // Service + catalog pick: one control only (name comes from Price List). Custom / non-service keep description.
    if (!serviceProductUx || !row.productId) {
      fields.push({
        key: 'description',
        label: serviceProductUx ? 'Item name' : 'Description',
        wide: true as const,
        controlId: `${lineFieldPrefix}-${idx}-description`,
        node: (
          <input
            id={`${lineFieldPrefix}-${idx}-description`}
            value={row.description}
            onChange={e => setRows(rows.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r)))}
            className={formControlClass}
            placeholder={serviceProductUx ? 'Type custom service' : 'Type custom service or item'}
          />
        ),
      });
    }
    if (gstBilling) {
      fields.push({
        key: 'hsn',
        label: 'HSN/SAC',
        controlId: `${lineFieldPrefix}-${idx}-hsn`,
        node: (
          <input
            id={`${lineFieldPrefix}-${idx}-hsn`}
            value={row.hsnSac}
            onChange={e => {
              const v = e.target.value;
              const hint = suggestHsnRate(v);
              setRows(
                rows.map((r, i) =>
                  i === idx
                    ? {
                        ...r,
                        hsnSac: v,
                        ...(hint && r.gstPercent === 18 ? { gstPercent: hint.rate } : {}),
                      }
                    : r,
                ),
              );
            }}
            className={cn(formControlClass, 'font-mono')}
            placeholder="9983"
          />
        ),
      });
    }
    fields.push(
      {
        key: 'qty',
        label: 'Quantity',
        controlId: `${lineFieldPrefix}-${idx}-qty`,
        node: (
          <input
            id={`${lineFieldPrefix}-${idx}-qty`}
            type="number"
            min={0.001}
            step="any"
            inputMode="decimal"
            value={row.qty || ''}
            onChange={e => updateRowQty(idx, parseBillQty(e.target.value, 0))}
            className={formControlClass}
          />
        ),
      },
      {
        key: 'unit',
        label: 'Unit',
        node: <BillLineUnitLabel unit={normalizeLineUnit(row.unit, defaultBillUnit(billUnits))} />,
      },
      {
        key: 'rate',
        label: 'Rate',
        controlId: `${lineFieldPrefix}-${idx}-rate`,
        node: (
          <input
            id={`${lineFieldPrefix}-${idx}-rate`}
            type="number"
            min={0}
            inputMode="decimal"
            value={row.rate || ''}
            disabled={!editingInvoice && !!row.productId}
            title={!editingInvoice && row.productId ? 'Rate comes from the product' : undefined}
            onChange={e => {
              if (!editingInvoice && row.productId) return;
              const rate = parseFloat(e.target.value) || 0;
              setRows(rows.map((r, i) => (i === idx ? { ...r, rate } : r)));
            }}
            className={cn(
              formControlClass,
              !editingInvoice && row.productId && 'bg-gray-50 text-gray-600 cursor-not-allowed',
            )}
          />
        ),
      },
      {
        key: 'disc',
        label: 'Discount %',
        controlId: `${lineFieldPrefix}-${idx}-disc`,
        node: (
          <input
            id={`${lineFieldPrefix}-${idx}-disc`}
            type="number"
            min={0}
            max={100}
            inputMode="decimal"
            value={row.discountPercent || ''}
            onChange={e =>
              setRows(
                rows.map((r, i) =>
                  i === idx
                    ? {
                        ...r,
                        discountPercent: Math.min(100, Math.max(0, parseFloat(e.target.value) || 0)),
                      }
                    : r,
                ),
              )
            }
            className={formControlClass}
            placeholder="0"
          />
        ),
      },
    );
    if (gstBilling) {
      fields.push({
        key: 'gst',
        label: 'GST %',
        controlId: `${lineFieldPrefix}-${idx}-gst`,
        node: (
          <input
            id={`${lineFieldPrefix}-${idx}-gst`}
            type="number"
            min={0}
            max={40}
            inputMode="numeric"
            value={row.gstPercent}
            onChange={e =>
              setRows(rows.map((r, i) => (i === idx ? { ...r, gstPercent: parseInt(e.target.value) || 0 } : r)))
            }
            className={formControlClass}
          />
        ),
      });
    }
    return fields;
  };

  const totalsBar = (
    <div className="bg-gray-50 rounded-xl p-3 sm:p-4 flex items-center justify-between gap-3">
      <div className="text-xs sm:text-sm text-gray-600 min-w-0">
        Subtotal: ₹{totals.subtotal.toLocaleString('en-IN')}
        {gstBilling && (
          <>
            <span className="hidden xs:inline"> • </span>
            <br className="sm:hidden" />
            Tax: ₹{totals.tax.toLocaleString('en-IN')}
          </>
        )}
        {!gstBilling && (
          <span className="block text-[10px] text-gray-400 mt-0.5">
            GST off — enable in Settings → Bill Customization for tax invoices
          </span>
        )}
      </div>
      <div className="text-lg sm:text-xl font-bold text-brand shrink-0 tabular-nums">
        ₹{totals.grand.toLocaleString('en-IN')}
      </div>
    </div>
  );

  const footer = createdInvoice ? (
    <ModalActions>
      <ModalActionButton variant="ghost" onClick={finishCreated}>
        Done
      </ModalActionButton>
      <ModalActionButton variant="primary" onClick={() => void printCreated()}>
        <Printer size={14} className="inline mr-1" /> Print
      </ModalActionButton>
    </ModalActions>
  ) : (
    <>
      {/* Phone stepper actions */}
      <div className="sm:hidden">
        <ModalActions>
          {step === 0 ? (
            <ModalActionButton variant="ghost" onClick={onClose}>
              {t('common.cancel')}
            </ModalActionButton>
          ) : (
            <ModalActionButton variant="ghost" onClick={() => setStep(s => Math.max(0, s - 1))}>
              {t('common.back')}
            </ModalActionButton>
          )}
          {step < 2 ? (
            <ModalActionButton variant="primary" onClick={goNext}>
              {t('common.next')}
            </ModalActionButton>
          ) : editingInvoice ? (
            <ModalActionButton variant="primary" disabled={submitting} onClick={() => handleSubmit('draft')}>
              {submitting ? t('common.saving') : t('invoices.saveChanges')}
            </ModalActionButton>
          ) : (
            <>
              <ModalActionButton variant="secondary" disabled={submitting} onClick={() => handleSubmit('draft')}>
                {submitting ? t('common.saving') : t('invoices.saveDraft')}
              </ModalActionButton>
              <ModalActionButton variant="primary" disabled={submitting} onClick={() => handleSubmit('sent')}>
                {submitting ? t('common.saving') : t('invoices.createAndSend')}
              </ModalActionButton>
            </>
          )}
        </ModalActions>
      </div>
      {/* Desktop actions */}
      <div className="hidden sm:block">
        <ModalActions>
          <ModalActionButton variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </ModalActionButton>
          {editingInvoice ? (
            <ModalActionButton variant="primary" disabled={submitting} onClick={() => handleSubmit('draft')}>
              {submitting ? t('common.saving') : t('invoices.saveChanges')}
            </ModalActionButton>
          ) : (
            <>
              <ModalActionButton variant="secondary" disabled={submitting} onClick={() => handleSubmit('draft')}>
                {submitting ? t('common.saving') : t('invoices.saveAsDraft')}
              </ModalActionButton>
              <ModalActionButton variant="primary" disabled={submitting} onClick={() => handleSubmit('sent')}>
                {submitting ? t('common.saving') : t('invoices.createAndSend')}
              </ModalActionButton>
            </>
          )}
        </ModalActions>
      </div>
    </>
  );

  return (
    <>
      <AppModal
        title={
          createdInvoice
            ? t('invoices.invoiceCreated')
            : editingInvoice
              ? t('invoices.editInvoice')
              : t('invoices.newInvoice')
        }
        subtitle={<span className="font-mono">{createdInvoice?.invoiceNumber || invoiceNumber}</span>}
        onClose={createdInvoice ? finishCreated : onClose}
        footer={footer}
        size="2xl"
        className="max-w-[calc(100vw-2rem)] sm:w-[calc(100vw-2rem)]"
      >
        <div className="space-y-4">
          {createdInvoice ? (
            <div className="text-center py-8 space-y-3">
              <div className="mx-auto w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <Check size={24} />
              </div>
              <p className="font-bold text-lg">Invoice {createdInvoice.invoiceNumber} is ready</p>
              <p className="text-sm text-gray-500">
                {createdInvoice.customerName} · ₹{Number(createdInvoice.grandTotal || 0).toLocaleString('en-IN')}
              </p>
              <p className="text-xs text-gray-400">
                Print the bill now (Save as PDF from the print dialog), or tap Done.
              </p>
            </div>
          ) : null}
          {!createdInvoice && (
            <MobileStepper
              className="sm:hidden"
              steps={INVOICE_STEPS}
              current={step}
              onStepClick={i => {
                if (i <= step) setStep(i);
              }}
            />
          )}
          {!createdInvoice && (
            <>
              {/* Step 0 — Party */}
              <div className={cn(step !== 0 && 'hidden', 'sm:block space-y-4')}>
                <FormSection title={t('masters.customer')} description="Type a name — pick a match or leave as custom">
                  <FormGrid>
                    <FormField label={t('invoices.customerName')} required className="sm:col-span-2">
                      <SearchSelect
                        allowCustom
                        value={partyKey}
                        onChange={selectParty}
                        inputValue={form.customerName}
                        onInputChange={text =>
                          setForm(f => ({
                            ...f,
                            customerName: text,
                            customerEmail:
                              text.trim().toLowerCase() === f.customerName.trim().toLowerCase() ? f.customerEmail : '',
                          }))
                        }
                        placeholder={isService ? 'Type client name…' : 'Type customer or vendor name…'}
                        emptyHint={
                          parties.length === 0
                            ? `No ${isService ? 'clients' : 'parties'} yet — type a name, or add in Masters`
                            : undefined
                        }
                        customLabel={isService ? 'client' : 'customer'}
                        options={parties.map(p => ({
                          value: p.key,
                          label: p.name,
                          sublabel: p.phone || undefined,
                        }))}
                        className="w-full [&_input]:min-h-11 [&_input]:rounded-xl [&_input]:px-3 [&_input]:sm:px-4 [&_button]:min-h-11 [&_button]:rounded-xl"
                      />
                    </FormField>
                    <FormField label="GSTIN">
                      <input
                        value={form.customerGstin}
                        onChange={e => setForm({ ...form, customerGstin: e.target.value.toUpperCase() })}
                        maxLength={15}
                        className={cn(formControlClass, 'font-mono')}
                        placeholder="Optional"
                      />
                    </FormField>
                    <FormField label={t('common.address')} className="sm:col-span-2">
                      <input
                        value={form.customerAddress}
                        onChange={e => setForm({ ...form, customerAddress: e.target.value })}
                        className={formControlClass}
                        placeholder="Street, City, State"
                      />
                    </FormField>
                    <FormField label={t('common.phone')}>
                      <input
                        type="tel"
                        value={form.customerPhone}
                        onChange={e => setForm({ ...form, customerPhone: e.target.value })}
                        className={formControlClass}
                        placeholder="Optional"
                      />
                    </FormField>
                    <FormField label="Email">
                      <input
                        type="email"
                        value={form.customerEmail}
                        onChange={e => setForm({ ...form, customerEmail: e.target.value })}
                        className={formControlClass}
                        placeholder="Optional"
                      />
                    </FormField>
                    <FormField label={t('invoices.invoiceDate')} required>
                      <input
                        type="date"
                        value={form.invoiceDate}
                        onChange={e => setForm({ ...form, invoiceDate: e.target.value })}
                        className={formControlClass}
                        required
                      />
                    </FormField>
                    <FormField label="Due date">
                      <input
                        type="date"
                        min={form.invoiceDate || undefined}
                        value={form.dueDate}
                        onChange={e => setForm({ ...form, dueDate: e.target.value })}
                        className={formControlClass}
                      />
                      <span className="mt-1 block text-[11px] text-gray-400">
                        Leave blank to use the party’s credit terms.
                      </span>
                    </FormField>
                  </FormGrid>
                </FormSection>
              </div>

              {/* Step 1 — Items */}
              <div className={cn(step !== 1 && 'hidden', 'sm:block space-y-3')}>
                <FormSection
                  title={t('invoices.lineItems')}
                  description={
                    serviceProductUx
                      ? 'Pick from Price List (Catalog / Clients rates), or type a custom line'
                      : 'Pick from Masters / Price List, or choose Custom'
                  }
                >
                  {/* Mobile cards */}
                  <div className="sm:hidden space-y-3">
                    {rows.map((row, idx) => {
                      const taxable = lineTaxable(row.qty, row.rate, row.discountPercent);
                      const tax = Math.round(((taxable * (row.gstPercent || 0)) / 100) * 100) / 100;
                      return (
                        <div key={idx}>
                          <LineItemCard
                            index={idx}
                            title={row.description || `Item ${idx + 1}`}
                            amountLabel={taxable + tax > 0 ? `₹${(taxable + tax).toLocaleString('en-IN')}` : undefined}
                            canRemove={rows.length > 1}
                            onRemove={() => setRows(rows.filter((_, i) => i !== idx))}
                            fields={renderLineItemFields(row, idx)}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop table — wide item column so long service names stay readable */}
                  <div className="hidden sm:block border border-gray-200 rounded-xl overflow-hidden overflow-x-auto">
                    <table className="w-full text-sm min-w-[960px] table-fixed">
                      <thead className="bg-gray-50">
                        <tr className="text-xs font-bold text-gray-400 uppercase">
                          <th className="px-3 py-2 text-left w-[44%]">Item</th>
                          {gstBilling && <th className="px-3 py-2 w-[9%]">HSN/SAC</th>}
                          <th className="px-3 py-2 w-[7%]">Qty</th>
                          <th className="px-3 py-2 w-[8%]">Unit</th>
                          <th className="px-3 py-2 w-[11%]">Rate</th>
                          <th className="px-3 py-2 w-[7%]">Disc%</th>
                          {gstBilling && <th className="px-3 py-2 w-[8%]">GST%</th>}
                          <th className="px-3 py-2 w-[12%] text-right">Total</th>
                          <th className="px-3 py-2 w-10"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {rows.map((row, idx) => {
                          const taxable = lineTaxable(row.qty, row.rate, row.discountPercent);
                          const tax = Math.round(((taxable * (row.gstPercent || 0)) / 100) * 100) / 100;
                          const catalogPrice =
                            row.productId && products.find(p => p.id === row.productId)
                              ? resolveCatalogPrice(
                                  products.find(p => p.id === row.productId)!,
                                  priceRules,
                                  pricingVendorId,
                                  row.qty || 1,
                                )
                              : null;
                          return (
                            <tr key={idx}>
                              <td className="px-3 py-2 space-y-1.5 align-top w-[44%] min-w-0">
                                <select
                                  value={row.productId}
                                  onChange={e => applyCatalogItem(idx, e.target.value)}
                                  title={
                                    row.productId
                                      ? products.find(p => p.id === row.productId)?.name || row.description
                                      : 'Custom item'
                                  }
                                  className="w-full min-w-0 px-2 py-1.5 border border-gray-200 rounded-lg text-sm bg-white"
                                >
                                  <option value="">Custom item</option>
                                  {productSelectOptions(row.qty || 1)}
                                </select>
                                <button
                                  type="button"
                                  onClick={() => setQuickAdd({ idx, name: row.description })}
                                  className="text-[11px] font-bold text-brand"
                                >
                                  + Add new product
                                </button>
                                {(!serviceProductUx || !row.productId) && (
                                  <input
                                    value={row.description}
                                    onChange={e =>
                                      setRows(
                                        rows.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r)),
                                      )
                                    }
                                    title={row.description}
                                    className="w-full min-w-0 px-2 py-1.5 border border-gray-200 rounded-lg text-sm"
                                    placeholder={
                                      serviceProductUx ? 'Type custom service' : 'Type custom service or item'
                                    }
                                  />
                                )}
                                {catalogPrice != null && row.rate !== catalogPrice && (
                                  <p className="text-[10px] text-amber-600">
                                    Rate edited from price list ₹{catalogPrice.toLocaleString('en-IN')}
                                  </p>
                                )}
                              </td>
                              {gstBilling && (
                                <td className="px-3 py-2">
                                  <input
                                    value={row.hsnSac}
                                    onChange={e => {
                                      const v = e.target.value;
                                      const hint = suggestHsnRate(v);
                                      setRows(
                                        rows.map((r, i) =>
                                          i === idx
                                            ? {
                                                ...r,
                                                hsnSac: v,
                                                ...(hint && r.gstPercent === 18 ? { gstPercent: hint.rate } : {}),
                                              }
                                            : r,
                                        ),
                                      );
                                    }}
                                    className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-sm font-mono"
                                    placeholder="9983"
                                  />
                                </td>
                              )}
                              <td className="px-3 py-2">
                                <input
                                  type="number"
                                  min={0.001}
                                  step="any"
                                  value={row.qty || ''}
                                  onChange={e => updateRowQty(idx, parseBillQty(e.target.value, 0))}
                                  className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-sm text-center"
                                />
                              </td>
                              <td className="px-3 py-2">
                                <BillLineUnitLabel unit={normalizeLineUnit(row.unit, defaultBillUnit(billUnits))} />
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="number"
                                  min={0}
                                  value={row.rate || ''}
                                  disabled={!editingInvoice && !!row.productId}
                                  title={!editingInvoice && row.productId ? 'Rate comes from the product' : undefined}
                                  onChange={e => {
                                    if (!editingInvoice && row.productId) return;
                                    const rate = parseFloat(e.target.value) || 0;
                                    setRows(rows.map((r, i) => (i === idx ? { ...r, rate } : r)));
                                  }}
                                  className={cn(
                                    'w-full px-2 py-1.5 border border-gray-200 rounded-lg text-sm text-center',
                                    !editingInvoice && row.productId && 'bg-gray-50 text-gray-600 cursor-not-allowed',
                                  )}
                                />
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={row.discountPercent || ''}
                                  onChange={e =>
                                    setRows(
                                      rows.map((r, i) =>
                                        i === idx
                                          ? {
                                              ...r,
                                              discountPercent: Math.min(
                                                100,
                                                Math.max(0, parseFloat(e.target.value) || 0),
                                              ),
                                            }
                                          : r,
                                      ),
                                    )
                                  }
                                  className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-sm text-center"
                                  placeholder="0"
                                />
                              </td>
                              {gstBilling && (
                                <td className="px-3 py-2">
                                  <input
                                    type="number"
                                    min={0}
                                    max={40}
                                    value={row.gstPercent}
                                    onChange={e =>
                                      setRows(
                                        rows.map((r, i) =>
                                          i === idx ? { ...r, gstPercent: parseInt(e.target.value) || 0 } : r,
                                        ),
                                      )
                                    }
                                    className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-sm text-center"
                                  />
                                </td>
                              )}
                              <td className="px-3 py-2 text-right text-sm font-medium">
                                {taxable + tax > 0 ? `₹${(taxable + tax).toLocaleString('en-IN')}` : '—'}
                              </td>
                              <td className="px-3 py-2">
                                {rows.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => setRows(rows.filter((_, i) => i !== idx))}
                                    className="text-rose-400 hover:text-rose-600 min-h-9 min-w-9"
                                    aria-label="Remove line"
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
                    onClick={() => setRows([...rows, emptyRow(gstBilling, defaultBillUnit(billUnits))])}
                    className="text-sm font-bold text-brand min-h-11 inline-flex items-center"
                  >
                    + Add Line
                  </button>
                  <div className={cn(step !== 1 && 'max-sm:hidden')}>{totalsBar}</div>
                </FormSection>
              </div>

              {/* Step 2 — Review */}
              <div className={cn(step !== 2 && 'hidden', 'sm:block space-y-4')}>
                <div className="sm:hidden space-y-2 text-sm">
                  <p className="font-medium text-gray-800">{form.customerName || '—'}</p>
                  <p className="text-xs text-gray-500">
                    {rows.filter(r => r.description.trim()).length} item(s) · Invoice date {form.invoiceDate || '—'}
                  </p>
                </div>
                {totalsBar}
                {/* Offline: Notes / payment terms / bank / T&C are set in Settings → Bill Customization */}
                {!serviceProductUx && (
                  <FormGrid>
                    <FormField label="Notes">
                      <textarea
                        value={form.notes}
                        onChange={e => setForm({ ...form, notes: e.target.value })}
                        rows={3}
                        className={cn(formControlClass, 'min-h-[5rem]')}
                        placeholder="Payment terms, bank details..."
                      />
                    </FormField>
                    <FormField label="Terms & Conditions">
                      <textarea
                        value={form.terms}
                        onChange={e => setForm({ ...form, terms: e.target.value })}
                        rows={3}
                        className={cn(formControlClass, 'min-h-[5rem]')}
                        placeholder="E&OE, goods once sold..."
                      />
                    </FormField>
                  </FormGrid>
                )}
              </div>
            </>
          )}
        </div>
      </AppModal>
      {quickAdd && (
        <QuickAddProductModal
          initialName={quickAdd.name}
          defaultGstRate={18}
          onClose={() => setQuickAdd(null)}
          onCreated={p => {
            setProducts(prev => (prev.some(x => x.id === p.id) ? prev : [...prev, p]));
            applyProduct(quickAdd.idx, p);
            setQuickAdd(null);
          }}
        />
      )}
    </>
  );
}
