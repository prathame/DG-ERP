import { MobileRecordDirectory } from '../../../apps/mobile/src/features/masters/MobileRecordDirectory';
import { DesktopRecordDirectory } from '../../../apps/desktop/src/features/masters/DesktopRecordDirectory';
import { WebRecordDirectory } from '../../../apps/web/features/masters/WebRecordDirectory';
import { isElectronAppShell, isMobileAppShell } from '../../lib/mobileAppShell';
import type { DirectoryRecord } from '../../../packages/design/recordDirectory';
import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  FileText,
  Plus,
  Pencil,
  Send,
  MessageCircle,
  Check,
  Trash2,
  ArrowRight,
  Download,
  Printer,
  Upload,
} from 'lucide-react';
import { cn, formatDate, openPrintWindow, printBillInWindow, PRINT_POPUP_BLOCKED } from '../../lib/utils';
import { isHotelRestaurantBusiness } from '../../../shared/hotelMasters';
import { round2 } from '../../../shared/gstRound';
import { isServiceProductUx } from '../../platforms/service-cloud/mode';
import { api, fetchApi } from '../../api';
import type { BillSettings, Product, Vendor } from '../../types';
import {
  useToast,
  LoadingSpinner,
  AppModal,
  ModalActions,
  ModalActionButton,
  FormGrid,
  FormField,
  formControlClass,
  LineItemCard,
  type LineItemCardField,
  BillLineUnitLabel,
} from '../../components/ui';
import { useEscapeKey } from '../../lib/useEscapeKey';
import { useConfirm } from '../../hooks/useConfirm';
import { session } from '../../lib/session';
import { generateQuotationHtml, quotationToStandalonePrint } from '../../lib/billTemplates';
import { scheduleBakeCapBillPdfCache } from '../../lib/capBillPdfCache';
import { shareStandaloneInvoiceWhatsApp, whatsAppInvoiceShareToast } from '../../lib/printStandaloneInvoice';
import { useTranslation } from '../../i18n';
import { SearchSelect } from '../../components/ui/SearchSelect';
import { CsvImport } from '../../components/ui/CsvImport';
import { importQuotationsFromRows, QUOTATION_IMPORT_COLUMNS } from '../../lib/documentImport';
import { reportActionBlocked, reportActionFailed } from '../../lib/reportActionFailure';
import type { CreateLaunch } from '../../lib/quickAdd';
import { isGstBillingEnabled, quotationLineWithGst } from '../../lib/billSettingsFlags';
import {
  DEFAULT_BILL_UNIT,
  defaultBillUnit,
  formatBillQty,
  normalizeBillUnits,
  normalizeLineUnit,
  parseBillQty,
} from '../../../shared/billUnits';

function asApiList<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (value && typeof value === 'object' && Array.isArray((value as { data?: unknown }).data)) {
    return (value as { data: T[] }).data;
  }
  return [];
}

interface Quotation {
  id: string;
  quotationNumber: string;
  vendorId?: string;
  vendorName?: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  quotationDate: string;
  validUntil?: string;
  status: string;
  items: {
    productId: string;
    productName: string;
    quantity: number;
    unit?: string;
    price: number;
    discountPercent: number;
    withGst: boolean;
    lineNet: number;
    lineGst: number;
    lineTotal: number;
    convertedQty?: number;
  }[];
  subtotal: number;
  gstRate: number;
  gstAmount: number;
  total: number;
  notes?: string;
  convertedBatchId?: string;
  convertedInvoiceId?: string | null;
}

export function QuotationsView({
  launchCreate,
  onLaunchConsumed,
}: {
  launchCreate?: CreateLaunch | null;
  onLaunchConsumed?: () => void;
} = {}) {
  const { toast } = useToast();
  const { t } = useTranslation();
  const { confirm, ConfirmRenderer } = useConfirm();
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Quotation | null>(null);
  const [quoteSearch, setQuoteSearch] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailBusy, setDetailBusy] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const detailRequest = useRef(0);
  useEffect(
    () => () => {
      detailRequest.current += 1;
    },
    [],
  );
  const closeDetail = () => {
    if (detailBusy) return;
    detailRequest.current += 1;
    setSelectedId(null);
    setSelected(null);
    setItemSearch('');
  };
  const openDetail = (quote: Pick<Quotation, 'id'>) => {
    const request = ++detailRequest.current;
    setSelectedId(quote.id);
    setSelected(null);
    setDetailError(null);
    setDetailLoading(true);
    fetchApi<Quotation>(`/quotations/${quote.id}`)
      .then(value => {
        if (request === detailRequest.current) setSelected(value);
      })
      .catch(error => {
        if (request === detailRequest.current)
          setDetailError(error instanceof Error ? error.message : 'Unable to load quotation');
      })
      .finally(() => {
        if (request === detailRequest.current) setDetailLoading(false);
      });
  };

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'Draft' | 'Sent' | 'Accepted' | 'Rejected' | 'Expired' | 'Converted'
  >('all');
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [partialConvert, setPartialConvert] = useState<{
    quote: Quotation;
    lines: { lineIndex: number; productId: string; productName: string; remaining: number; qty: number }[];
  } | null>(null);

  const [form, setForm] = useState({
    vendorId: '',
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    date: new Date().toISOString().slice(0, 10),
    validUntil: '',
    notes: '',
  });
  type QuoteLineRow = {
    productId: string;
    description: string;
    quantity: number;
    unit: string;
    customPrice: string;
    discount: number;
    withGst: boolean;
  };
  /** Same bill-settings GST flag as invoices (`showGst` / legacy `showHsnSac`). */
  const [gstBilling, setGstBilling] = useState(() => isGstBillingEnabled(null));
  const [billUnits, setBillUnits] = useState<string[]>(() => normalizeBillUnits(undefined));
  const emptyQuoteRow = (): QuoteLineRow => ({
    productId: '',
    description: '',
    quantity: 1,
    unit: defaultBillUnit(billUnits),
    customPrice: '',
    discount: 0,
    withGst: gstBilling,
  });
  const [rows, setRows] = useState<QuoteLineRow[]>(() => [
    {
      productId: '',
      description: '',
      quantity: 1,
      unit: DEFAULT_BILL_UNIT,
      customPrice: '',
      discount: 0,
      withGst: isGstBillingEnabled(null),
    },
  ]);
  const [billSettings, setBillSettings] = useState<BillSettings | null>(null);
  const [whatsappBusyId, setWhatsappBusyId] = useState<string | null>(null);
  /** New quotes follow settings; draft edits keep GST controls if lines already have GST. */
  const showGstControls = gstBilling || (!!editingId && rows.some(r => r.withGst));

  const [loadError, setLoadError] = useState<string | null>(null);
  const sessionUser = session.getUser() as Record<string, unknown> | null;
  const companyName = String(sessionUser?.companyName || '');
  const businessType = String(sessionUser?.businessType || '');
  const isService = businessType === 'service';
  const isHotel = isHotelRestaurantBusiness(businessType);
  const isDirectSell = businessType === 'dealer' || businessType === 'retail' || businessType === 'silver_casting';
  const offlinePdf = isServiceProductUx(businessType);
  /** Free-text lines for service Cap / hotel party catering (no product barcodes). */
  const allowCustomLines = offlinePdf || isHotel;
  const partyLabel = isHotel || isDirectSell ? 'Customer' : isService ? 'Client' : 'Vendor';
  const convertLabel = isService || isHotel || isDirectSell ? 'Convert to Invoice' : 'Convert to Distribution';

  useEscapeKey(() => {
    if (csvImportOpen) {
      setCsvImportOpen(false);
      return true;
    }
    if (partialConvert) {
      setPartialConvert(null);
      return true;
    }
    if (modalOpen) {
      setModalOpen(false);
      setEditingId(null);
      return true;
    }
    if (selectedId) {
      closeDetail();
      return true;
    }
    return false;
  });

  const load = () => {
    setLoadError(null);
    // allSettled: products failure must not wipe vendors (empty Client dropdown)
    Promise.allSettled([
      fetchApi<Quotation[]>('/quotations'),
      api.products.list(),
      api.vendors.list(),
      api.settings.getBillSettings(),
    ])
      .then(results => {
        const q = asApiList<Quotation>(results[0].status === 'fulfilled' ? results[0].value : []);
        const p = asApiList<Product>(results[1].status === 'fulfilled' ? results[1].value : []);
        const v = asApiList<Vendor>(results[2].status === 'fulfilled' ? results[2].value : []);
        setQuotations(q);
        setProducts(p);
        setVendors(v.filter(x => x && x.id && x.id !== 'OWNER'));
        if (results[3].status === 'fulfilled' && results[3].value) {
          const s = results[3].value as BillSettings;
          setBillSettings(s);
          const on = isGstBillingEnabled(s);
          const units = normalizeBillUnits(s.billUnits);
          const unitDefault = defaultBillUnit(units);
          setGstBilling(on);
          setBillUnits(units);
          // Match invoices: only stamp GST defaults on a fresh (unedited) single empty row.
          if (!modalOpen && !editingId) {
            setRows(prev =>
              prev.length === 1 && !prev[0]?.productId && !prev[0]?.description.trim()
                ? [{ ...prev[0]!, withGst: on, unit: normalizeLineUnit(prev[0]!.unit, unitDefault) }]
                : prev.map(r => ({ ...r, unit: normalizeLineUnit(r.unit, unitDefault) })),
            );
          }
        }
        if (results[0].status === 'rejected') {
          setLoadError(results[0].reason instanceof Error ? results[0].reason.message : 'Failed to load quotations');
        }
      })
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    load();
  }, []);

  const refreshVendors = () => {
    void api.vendors
      .list()
      .then(rows => setVendors(asApiList<Vendor>(rows).filter(x => x && x.id && x.id !== 'OWNER')))
      .catch(() => {});
  };

  const printQuotation = async (q: Quotation) => {
    // A4 quote/invoice layout for all business types (incl. hotel Party Quotes).
    // Do NOT use hospThermalPrint / 80mm — that path is table guest bills + KOT only.
    const w = openPrintWindow('Preparing quotation…', { hidePdfDownload: true });
    if (!w) {
      reportActionBlocked('quote.print', PRINT_POPUP_BLOCKED, { quotationNumber: q.quotationNumber });
      toast(PRINT_POPUP_BLOCKED, 'error');
      return;
    }
    try {
      const user = session.getUser() as Record<string, unknown> | null;
      const bs = (billSettings || {}) as Record<string, unknown>;
      const html = generateQuotationHtml(
        {
          quotationNumber: q.quotationNumber,
          quotationDate: q.quotationDate,
          validUntil: q.validUntil,
          status: q.status,
          customerName: q.customerName,
          customerPhone: q.customerPhone,
          customerEmail: q.customerEmail,
          vendorName: q.vendorName,
          items: q.items,
          subtotal: q.subtotal,
          gstRate: q.gstRate,
          gstAmount: q.gstAmount,
          total: q.total,
          // Offline: do not print per-quote notes; T&C come from bill settings
          notes: offlinePdf ? undefined : q.notes,
          company: {
            name: String(user?.companyName || 'Dhandho'),
            phone: (user?.phone as string) || null,
            address: (user?.address as string) || null,
            gstNumber: (user?.gstNumber as string) || null,
            email: (user?.email as string) || null,
          },
          billSettings: bs,
        },
        { hideNotes: offlinePdf },
      );
      printBillInWindow(w, html, `Quotation-${q.quotationNumber}`);
    } catch (err) {
      try {
        w.close();
      } catch {
        /* ignore */
      }
      toast((err as Error).message || 'Print failed', 'error');
      void reportActionFailed('quote.print', err, { quotationNumber: q.quotationNumber });
    }
  };

  const shareQuotationWhatsApp = async (q: Quotation) => {
    if (whatsappBusyId) return;
    setWhatsappBusyId(q.id);
    try {
      const printable = {
        ...quotationToStandalonePrint({
          quotationNumber: q.quotationNumber,
          quotationDate: q.quotationDate,
          validUntil: q.validUntil,
          status: q.status,
          customerName: q.customerName,
          customerPhone: q.customerPhone,
          customerEmail: q.customerEmail,
          vendorName: q.vendorName,
          items: q.items,
          subtotal: q.subtotal,
          gstRate: q.gstRate,
          gstAmount: q.gstAmount,
          total: q.total,
          notes: offlinePdf ? undefined : q.notes,
          company: { name: companyName || 'Dhandho' },
          billSettings: (billSettings || {}) as Record<string, unknown>,
        }),
        id: q.id,
        taxTotal: q.gstAmount,
        customerPhone: q.customerPhone,
        grandTotal: q.total,
      };
      const { how, errorHint } = await shareStandaloneInvoiceWhatsApp(printable, {
        billSettings: (billSettings || {}) as Record<string, unknown>,
        businessType: String(sessionUser?.businessType || ''),
        docType: 'quotation',
        onPreparing: () => toast('Preparing PDF…', 'info'),
      });
      if (how === 'cancelled') return;
      toast(whatsAppInvoiceShareToast(how, errorHint), how === 'pdf_fallback' ? 'info' : 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not share quotation';
      toast(msg.length > 100 ? `${msg.slice(0, 99)}…` : msg, 'error');
      void reportActionFailed('quote.whatsapp', err, { quotationNumber: q.quotationNumber });
    } finally {
      setWhatsappBusyId(null);
    }
  };

  const defaultGstRate = 18;

  const resolveTokenRef = useRef<Record<number, number>>({});

  /** Default line price: vendor slab → generic → inventory (same as dist / invoice). */
  const resolveQuoteRowPrice = (idx: number, productId: string, vendorId: string, quantity: number) => {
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
          if (!row || row.productId !== productId || (row.quantity || 0) !== quantity) return prev;
          return prev.map((r, i) => (i === idx ? { ...r, customPrice: String(d.price) } : r));
        });
      })
      .catch(() => {});
  };

  /** Match server unitPricesAfterDiscount (inclusive MRP supported). */
  const lineAmounts = (r: (typeof rows)[0]) => {
    const p = products.find(x => x.id === r.productId);
    const basePrice = r.customPrice ? parseFloat(r.customPrice) : (p?.price ?? 0);
    const qty = r.quantity || 0;
    const disc = Math.min(100, Math.max(0, r.discount || 0));
    const afterDisc = Math.round(((basePrice * (100 - disc)) / 100) * 100) / 100;
    const inclGst = !!p?.priceIncludesGst;
    const withGst = showGstControls && r.withGst;
    let netPer = afterDisc;
    let billedPer = afterDisc;
    if (withGst && inclGst) {
      billedPer = afterDisc;
      netPer = Math.round((afterDisc / (1 + defaultGstRate / 100)) * 100) / 100;
    } else if (withGst) {
      netPer = afterDisc;
      billedPer = round2((afterDisc * (100 + defaultGstRate)) / 100);
    }
    const net = Math.round(netPer * qty * 100) / 100;
    const total = Math.round(billedPer * qty * 100) / 100;
    return { net, gst: Math.round((total - net) * 100) / 100, total };
  };

  const totals = rows.reduce(
    (acc, r) => {
      const a = lineAmounts(r);
      acc.net += a.net;
      acc.gst += a.gst;
      acc.total += a.total;
      acc.items += r.quantity || 0;
      return acc;
    },
    { net: 0, gst: 0, total: 0, items: 0 },
  );

  const resetForm = () => {
    setEditingId(null);
    setRows([emptyQuoteRow()]);
    setForm({
      vendorId: '',
      customerName: '',
      customerPhone: '',
      customerEmail: '',
      date: new Date().toISOString().slice(0, 10),
      validUntil: '',
      notes: '',
    });
  };

  const openCreate = () => {
    resetForm();
    refreshVendors();
    setModalOpen(true);
  };

  useEffect(() => {
    if (launchCreate !== 'quote') return;
    openCreate();
    onLaunchConsumed?.();
    // openCreate is a one-shot launch; resetForm/refreshVendors are not in deps
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launchCreate, onLaunchConsumed]);

  const openEditDraft = (q: Quotation) => {
    setEditingId(q.id);
    setForm({
      vendorId: q.vendorId || '',
      customerName: q.customerName || '',
      customerPhone: q.customerPhone || '',
      customerEmail: q.customerEmail || '',
      date: String(q.quotationDate).slice(0, 10),
      validUntil: q.validUntil ? String(q.validUntil).slice(0, 10) : '',
      notes: q.notes || '',
    });
    setRows(
      q.items.map(i => ({
        productId: i.productId || '',
        description: i.productId ? '' : i.productName || '',
        quantity: i.quantity,
        unit: normalizeLineUnit(i.unit, defaultBillUnit(billUnits)),
        customPrice: String(i.price),
        discount: i.discountPercent || 0,
        withGst: i.withGst !== false,
      })),
    );
    refreshVendors();
    setModalOpen(true);
  };

  const handleCreate = async () => {
    const validRows = rows.filter(r => {
      if (!(r.quantity > 0)) return false;
      if (r.productId) return true;
      // Offline (and service): custom free-text line with rate
      return Boolean(r.description.trim() && parseFloat(r.customPrice) > 0);
    });
    if (validRows.length === 0) {
      const reason = allowCustomLines
        ? isHotel
          ? 'Add at least one party line (description + rate)'
          : 'Add at least one line (Price List item or custom)'
        : 'Add at least one product';
      reportActionBlocked('quote.save', reason);
      toast(reason, 'error');
      return;
    }
    if (!allowCustomLines && validRows.some(r => !r.productId)) {
      reportActionBlocked('quote.save', 'Select a product for each line');
      toast('Select a product for each line', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const body = {
        vendorId: form.vendorId || undefined,
        customerName: form.customerName || undefined,
        customerPhone: form.customerPhone || undefined,
        customerEmail: form.customerEmail || undefined,
        quotationDate: form.date,
        validUntil: form.validUntil || undefined,
        gstRate: defaultGstRate,
        // Offline: notes / T&C / bank details come from Bill Customization settings
        notes: offlinePdf ? undefined : form.notes || undefined,
        items: validRows.map(r => ({
          ...(r.productId ? { productId: r.productId } : { description: r.description.trim() }),
          quantity: r.quantity,
          unit: editingId ? normalizeLineUnit(r.unit, defaultBillUnit(billUnits)) : defaultBillUnit(billUnits),
          customPrice: r.customPrice ? parseFloat(r.customPrice) : undefined,
          discountPercent: r.discount > 0 ? r.discount : undefined,
          withGst: quotationLineWithGst(gstBilling, !!editingId, r.withGst),
        })),
      };
      const saved = editingId
        ? await fetchApi<Quotation>(`/quotations/${editingId}`, { method: 'PUT', body: JSON.stringify(body) })
        : await fetchApi<Quotation>('/quotations', { method: 'POST', body: JSON.stringify(body) });
      toast(editingId ? 'Quotation updated' : 'Quotation created', 'success');
      // Cap: bake PDF under Documents/Dhandho/invoices/ for faster WhatsApp (failure ignored).
      if (saved?.id) {
        scheduleBakeCapBillPdfCache(
          {
            ...quotationToStandalonePrint({
              quotationNumber: saved.quotationNumber,
              quotationDate: saved.quotationDate,
              validUntil: saved.validUntil,
              status: saved.status,
              customerName: saved.customerName,
              customerPhone: saved.customerPhone,
              customerEmail: saved.customerEmail,
              vendorName: saved.vendorName,
              items: saved.items,
              subtotal: saved.subtotal,
              gstRate: saved.gstRate,
              gstAmount: saved.gstAmount,
              total: saved.total,
              notes: offlinePdf ? undefined : saved.notes,
              company: { name: companyName || 'Dhandho' },
              billSettings: (billSettings || {}) as Record<string, unknown>,
            }),
            id: saved.id,
            taxTotal: saved.gstAmount,
            grandTotal: saved.total,
          },
          { billSettings: (billSettings || {}) as Record<string, unknown>, docType: 'quotation' },
        );
      }
      setModalOpen(false);
      resetForm();
      load();
      if (editingId && selectedId === editingId) {
        setSelected(saved);
      }
    } catch (err) {
      toast((err as Error).message, 'error');
      void reportActionFailed('quote.save', err, { editing: Boolean(editingId) });
    } finally {
      setSubmitting(false);
    }
  };

  const openConvert = (q: Quotation) => {
    if (q.status !== 'Accepted') {
      const reason =
        q.status === 'Draft'
          ? 'Mark as Sent, then Accepted before converting'
          : q.status === 'Sent'
            ? 'Mark as Accepted first'
            : `Cannot convert while status is ${q.status}`;
      reportActionBlocked('quote.convert', reason, { status: q.status, quotationNumber: q.quotationNumber });
      toast(reason, 'error');
      return;
    }
    if (!isService && !q.vendorId) {
      reportActionBlocked('quote.convert', 'Link a vendor before converting', {
        quotationNumber: q.quotationNumber,
      });
      toast('Link a vendor before converting', 'error');
      return;
    }
    const lines = q.items
      .map((i, lineIndex) => {
        const remaining = i.quantity - (Number(i.convertedQty) || 0);
        return {
          lineIndex,
          productId: i.productId,
          productName: i.productName,
          remaining,
          qty: remaining,
        };
      })
      .filter(l => l.remaining > 0);
    if (lines.length === 0) {
      reportActionBlocked('quote.convert', 'Nothing left to convert', { quotationNumber: q.quotationNumber });
      toast('Nothing left to convert', 'error');
      return;
    }
    setPartialConvert({ quote: q, lines });
  };

  const handleConvertSubmit = async (full: boolean) => {
    if (!partialConvert) return;
    const q = partialConvert.quote;
    const items = full
      ? undefined
      : partialConvert.lines
          .filter(l => l.qty > 0)
          .map(l => ({ productId: l.productId, quantity: l.qty, lineIndex: l.lineIndex }));
    if (!full && (!items || items.length === 0)) {
      reportActionBlocked('quote.convert', 'Select at least one quantity to convert', {
        quotationNumber: q.quotationNumber,
      });
      toast('Select at least one quantity to convert', 'error');
      return;
    }
    const msg =
      isService || isHotel
        ? `Convert ${q.quotationNumber} to a standalone invoice?`
        : isDirectSell
          ? `Convert ${q.quotationNumber} to a tax invoice? It will show on Invoices and deduct stock.`
          : `Convert ${q.quotationNumber}? This will deduct stock.`;
    if (!(await confirm({ title: convertLabel, message: msg, confirmLabel: 'Convert', variant: 'warning' }))) return;
    try {
      const result = await fetchApi<{
        batchId?: string;
        invoiceId?: string;
        invoiceNumber?: string;
        total?: number;
        billValue?: number;
        grandTotal?: number;
        fullyConverted?: boolean;
        target?: string;
      }>(`/quotations/${q.id}/convert`, {
        method: 'POST',
        body: JSON.stringify(items ? { items } : {}),
      });
      if (result.target === 'invoice') {
        toast(
          `Invoice ${result.invoiceNumber} created${result.fullyConverted ? '' : ' (partial)'} — ₹${result.grandTotal}`,
          'success',
        );
      } else if (isDirectSell) {
        toast(
          `Invoice saved — it will show on Invoices. ₹${result.billValue}${result.fullyConverted ? '' : ' (partial)'}`,
          'success',
        );
      } else {
        toast(
          `Distribution ${result.batchId} — ${result.total} items, ₹${result.billValue}${result.fullyConverted ? '' : ' (partial)'}`,
          'success',
        );
      }
      setPartialConvert(null);
      load();
      setSelectedId(null);
      setSelected(null);
    } catch (err) {
      toast((err as Error).message, 'error');
      void reportActionFailed('quote.convert', err, { quotationNumber: q.quotationNumber });
    }
  };

  const handleStatusChange = async (q: Quotation, status: string) => {
    if (detailBusy) return;
    setDetailBusy(true);
    try {
      await fetchApi(`/quotations/${q.id}/status`, { method: 'PUT', body: JSON.stringify({ status }) });
      load();
      setSelected(current => (current?.id === q.id ? { ...current, status } : current));
      toast(`Status updated to ${status}`, 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
      void reportActionFailed('quote.status', err, { status, quotationNumber: q.quotationNumber });
    } finally {
      setDetailBusy(false);
    }
  };

  const handleDelete = async (q: Quotation) => {
    if (detailBusy) return;
    setDetailBusy(true);
    try {
      if (!(await confirm({ message: `Delete ${q.quotationNumber}? This cannot be undone.`, confirmLabel: 'Delete' })))
        return;
      await fetchApi(`/quotations/${q.id}`, { method: 'DELETE' });
      load();
      setSelectedId(null);
      setSelected(null);
      toast('Deleted', 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setDetailBusy(false);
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
        <p className="text-rose-600 font-medium mb-2">{t('quotations.loadFailed')}</p>
        <p className="text-sm text-gray-500 mb-4">{loadError}</p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            load();
          }}
          className="px-4 py-2 bg-brand text-white rounded-xl text-sm font-bold hover:bg-brand-dark"
        >
          {t('common.retry')}
        </button>
      </div>
    );

  const statusColors: Record<string, string> = {
    Draft: 'bg-gray-100 text-gray-600',
    Sent: 'bg-blue-50 text-blue-600',
    Accepted: 'bg-emerald-50 text-emerald-600',
    Rejected: 'bg-rose-50 text-rose-600',
    Expired: 'bg-amber-50 text-amber-600',
    Converted: 'bg-purple-50 text-purple-600',
  };
  const statusBadge = (status: string) => (
    <span
      className={cn(
        'shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide',
        statusColors[status] || 'bg-gray-100 text-gray-600',
      )}
    >
      {status}
    </span>
  );
  const filtered = statusFilter === 'all' ? quotations : quotations.filter(q => q.status === statusFilter);

  const Directory = isMobileAppShell()
    ? MobileRecordDirectory
    : isElectronAppShell()
      ? DesktopRecordDirectory
      : WebRecordDirectory;
  const money = (value: number) => `₹${value.toLocaleString('en-IN')}`;
  const directoryRows: DirectoryRecord[] = filtered
    .filter(q =>
      [q.quotationNumber, q.customerName, q.vendorName]
        .join(' ')
        .toLowerCase()
        .includes(quoteSearch.trim().toLowerCase()),
    )
    .map(q => ({
      id: q.id,
      name: q.quotationNumber,
      summary: q.customerName || q.vendorName || 'No customer',
      fields: {
        party: q.customerName || q.vendorName || 'No customer',
        date: formatDate(q.quotationDate),
        validity: q.validUntil ? formatDate(q.validUntil) : '—',
        total: money(q.total),
        status: statusBadge(q.status),
        items: q.items.length,
      },
      actions: [
        { label: 'View', icon: FileText, onClick: () => openDetail(q) },
        {
          label: offlinePdf ? t('common.downloadPdf') : 'Print',
          icon: offlinePdf ? Download : Printer,
          onClick: () => void printQuotation(q),
        },
        ...(q.status === 'Draft' ? [{ label: 'Edit draft', icon: Pencil, onClick: () => void openEditDraft(q) }] : []),
        {
          label: 'WhatsApp',
          icon: MessageCircle,
          disabled: !!whatsappBusyId,
          onClick: () => void shareQuotationWhatsApp(q),
        },
      ],
    }));
  const detailPane = selectedId ? (
    <Directory
      title={selected?.quotationNumber || 'Quotation details'}
      subtitle={
        selected
          ? `${selected.customerName || selected.vendorName || 'No customer'} · ${selected.status}`
          : 'Items, validity and conversion history'
      }
      backLabel="Back to quotations"
      onBack={closeDetail}
      search={itemSearch}
      onSearch={setItemSearch}
      searchLabel="Search quotation items"
      searchPlaceholder="Product…"
      loading={detailLoading}
      emptyTitle={detailError ? 'Unable to load quotation' : 'No matching items'}
      rows={(selected?.items || [])
        .map((item, index) => ({
          id: String(index),
          name: item.productName,
          summary: `Line ${index + 1}`,
          fields: {
            quantity: `${formatBillQty(Number(item.quantity) || 0)}${item.unit ? ` ${item.unit}` : ''}`,
            price: money(item.price),
            discount: `${item.discountPercent}%`,
            net: money(item.lineNet),
            gst: money(item.lineGst),
            total: money(item.lineTotal),
            converted: Number(item.convertedQty) || 0,
            remaining: item.quantity - (Number(item.convertedQty) || 0),
          },
          actions: [],
        }))
        .filter(item => item.name.toLowerCase().includes(itemSearch.trim().toLowerCase()))}
      columns={[
        { key: 'quantity', label: 'Quantity' },
        { key: 'price', label: 'Unit price' },
        { key: 'discount', label: 'Discount' },
        { key: 'net', label: 'Net' },
        { key: 'gst', label: 'GST' },
        { key: 'total', label: 'Total' },
        { key: 'converted', label: 'Converted' },
        { key: 'remaining', label: 'Remaining' },
      ]}
      filters={
        <>
          {detailError && (
            <div className="business-sheet business-empty" role="alert">
              <p>{detailError}</p>
              <div className="business-actions">
                <button
                  type="button"
                  onClick={() => {
                    if (selectedId) openDetail({ id: selectedId });
                  }}
                >
                  Retry loading quotation
                </button>
              </div>
            </div>
          )}
          {selected && (
            <dl className="business-sheet record-summary">
              <div>
                <dt>Issued</dt>
                <dd>{formatDate(selected.quotationDate)}</dd>
              </div>
              <div>
                <dt>Valid until</dt>
                <dd>{selected.validUntil ? formatDate(selected.validUntil) : '—'}</dd>
              </div>
              <div>
                <dt>Subtotal</dt>
                <dd>{money(selected.subtotal)}</dd>
              </div>
              <div>
                <dt>GST</dt>
                <dd>{money(selected.gstAmount)}</dd>
              </div>
              <div>
                <dt>Total</dt>
                <dd>{money(selected.total)}</dd>
              </div>
              {selected.customerPhone && (
                <div>
                  <dt>Phone</dt>
                  <dd>{selected.customerPhone}</dd>
                </div>
              )}
              {selected.vendorName && (
                <div>
                  <dt>{partyLabel}</dt>
                  <dd>{selected.vendorName}</dd>
                </div>
              )}
              {selected.notes && (
                <div>
                  <dt>Notes</dt>
                  <dd className="whitespace-pre-wrap">{selected.notes}</dd>
                </div>
              )}
              {selected.convertedBatchId && (
                <div>
                  <dt>Distribution batch</dt>
                  <dd>{selected.convertedBatchId}</dd>
                </div>
              )}
            </dl>
          )}
        </>
      }
      tools={
        selected && (
          <>
            {selected.status === 'Draft' && (
              <>
                <button type="button" disabled={detailBusy} onClick={() => openEditDraft(selected)}>
                  <Pencil size={16} />
                  Edit draft
                </button>
                <button type="button" disabled={detailBusy} onClick={() => handleStatusChange(selected, 'Sent')}>
                  <Send size={16} />
                  Mark sent
                </button>
              </>
            )}
            {selected.status === 'Sent' && (
              <button type="button" disabled={detailBusy} onClick={() => handleStatusChange(selected, 'Accepted')}>
                <Check size={16} />
                Accept
              </button>
            )}
            {['Draft', 'Sent', 'Accepted'].includes(selected.status) && (
              <button
                type="button"
                className="business-primary"
                disabled={detailBusy}
                onClick={() => openConvert(selected)}
              >
                <ArrowRight size={16} />
                {convertLabel}
              </button>
            )}
            <button type="button" onClick={() => void printQuotation(selected)}>
              {offlinePdf ? <Download size={16} /> : <Printer size={16} />}
              {offlinePdf ? t('common.downloadPdf') : 'Print / PDF'}
            </button>
            <button type="button" disabled={!!whatsappBusyId} onClick={() => void shareQuotationWhatsApp(selected)}>
              <MessageCircle size={16} />
              {whatsappBusyId === selected.id ? 'Preparing…' : 'WhatsApp'}
            </button>
            {['Draft', 'Rejected'].includes(selected.status) && (
              <button type="button" disabled={detailBusy} onClick={() => handleDelete(selected)}>
                <Trash2 size={16} />
                Delete
              </button>
            )}
          </>
        )
      }
    />
  ) : null;
  const listPane = (
    <Directory
      title="Quotations"
      subtitle="Prepare quotes, share with customers and follow conversions."
      search={quoteSearch}
      onSearch={setQuoteSearch}
      loading={loading}
      emptyTitle={quotations.length === 0 ? t('quotations.noQuotationsYet') : t('quotations.noMatching')}
      rows={directoryRows}
      columns={[
        { key: 'party', label: 'Customer' },
        { key: 'date', label: 'Issued' },
        { key: 'validity', label: 'Valid until' },
        { key: 'total', label: 'Total' },
        { key: 'status', label: 'Status' },
        { key: 'items', label: 'Items' },
      ]}
      filters={
        <div className="business-actions record-scope-tabs" role="group" aria-label="Quotation status">
          {(['all', 'Draft', 'Sent', 'Accepted', 'Rejected', 'Expired', 'Converted'] as const).map(status => (
            <button
              type="button"
              key={status}
              className={statusFilter === status ? 'business-primary' : ''}
              aria-pressed={statusFilter === status}
              onClick={() => setStatusFilter(status)}
            >
              {status === 'all'
                ? t('common.all')
                : status === 'Draft'
                  ? t('common.draft')
                  : status === 'Sent'
                    ? t('common.sent')
                    : status === 'Accepted'
                      ? t('common.accepted')
                      : status === 'Converted'
                        ? t('common.converted')
                        : status}{' '}
              ({status === 'all' ? quotations.length : quotations.filter(q => q.status === status).length})
            </button>
          ))}
        </div>
      }
      tools={
        <>
          <button type="button" onClick={() => setCsvImportOpen(true)}>
            <Upload size={16} />
            Import
          </button>
          <button type="button" className="business-primary" onClick={openCreate}>
            <Plus size={16} />
            New quotation
          </button>
        </>
      }
    />
  );

  return (
    <>
      {detailPane || listPane}
      {/* Create Quotation Modal — must mount on detail too (Convert / Edit Draft / confirm) */}
      <AnimatePresence>
        {modalOpen && (
          <AppModal
            title={editingId ? 'Edit Draft Quotation' : 'New Quotation'}
            onClose={() => {
              setModalOpen(false);
              resetForm();
            }}
            zIndex={100}
            size="lg"
            footer={
              <ModalActions>
                <ModalActionButton
                  variant="ghost"
                  onClick={() => {
                    setModalOpen(false);
                    resetForm();
                  }}
                >
                  Cancel
                </ModalActionButton>
                <ModalActionButton variant="primary" disabled={submitting} onClick={handleCreate}>
                  {submitting ? 'Saving…' : editingId ? 'Save Changes' : 'Create Quotation'}
                </ModalActionButton>
              </ModalActions>
            }
          >
            <div className="space-y-4">
              <FormGrid>
                <FormField label="Customer Name" required className="sm:col-span-2">
                  <SearchSelect
                    allowCustom
                    value={form.vendorId}
                    inputValue={form.customerName}
                    onInputChange={text => setForm(f => ({ ...f, customerName: text }))}
                    placeholder={isService ? 'Type client name…' : 'Type vendor or customer name…'}
                    emptyHint={
                      vendors.length === 0
                        ? `No ${isService ? 'clients' : 'vendors'} yet — type a name, or add in Masters`
                        : 'Type a name — pick a match or leave as custom'
                    }
                    customLabel={isService ? 'client' : 'customer'}
                    options={vendors.map(v => ({
                      value: v.id,
                      label: v.name,
                      sublabel: v.phone || undefined,
                    }))}
                    onChange={nextVendor => {
                      if (!nextVendor) {
                        setForm(f => ({ ...f, vendorId: '' }));
                        return;
                      }
                      const v = vendors.find(x => x.id === nextVendor);
                      setForm(f => ({
                        ...f,
                        vendorId: nextVendor,
                        customerName: v?.name || f.customerName,
                        customerPhone: v?.phone || f.customerPhone,
                      }));
                      rows.forEach((row, idx) => {
                        if (row.productId && (row.quantity || 0) > 0) {
                          resolveQuoteRowPrice(idx, row.productId, nextVendor, row.quantity || 1);
                        }
                      });
                    }}
                    className="w-full [&_input]:min-h-11 [&_input]:rounded-xl [&_input]:px-3 [&_input]:sm:px-4 [&_button]:min-h-11 [&_button]:rounded-xl"
                  />
                </FormField>
                <FormField label="Phone">
                  <input
                    type="tel"
                    value={form.customerPhone}
                    onChange={e => setForm({ ...form, customerPhone: e.target.value })}
                    className={formControlClass}
                  />
                </FormField>
                <FormField label="Date">
                  <input
                    type="date"
                    value={form.date}
                    onChange={e => setForm({ ...form, date: e.target.value })}
                    className={formControlClass}
                  />
                </FormField>
                <FormField label="Valid Until">
                  <input
                    type="date"
                    value={form.validUntil}
                    onChange={e => setForm({ ...form, validUntil: e.target.value })}
                    className={formControlClass}
                  />
                </FormField>
              </FormGrid>
              <p className="text-xs text-gray-500">
                {isHotel
                  ? 'Party / bulk catering: type each line (e.g. Veg thali × 50) with rate. Customer name & mobile optional.'
                  : allowCustomLines
                    ? 'Pick a Price List item (Catalog / Clients rates) or type a custom line.'
                    : 'Defaults: vendor/client price list → generic → inventory. Edit any line to negotiate.'}
              </p>

              <div className="sm:hidden space-y-3">
                {rows.map((row, idx) => {
                  const p = products.find(x => x.id === row.productId);
                  const { total: lineTotal } = lineAmounts(row);
                  const qFields: LineItemCardField[] = [
                    {
                      key: 'product',
                      label: allowCustomLines ? (isHotel ? 'Menu / package' : 'Price List item') : 'Product',
                      wide: true,
                      node: (
                        <select
                          value={row.productId}
                          onChange={e => {
                            const pid = e.target.value;
                            const sel = products.find(x => x.id === pid);
                            setRows(
                              rows.map((r, i) =>
                                i === idx
                                  ? {
                                      ...r,
                                      productId: pid,
                                      description: pid ? '' : r.description,
                                      customPrice: sel ? String(sel.price) : r.customPrice,
                                    }
                                  : r,
                              ),
                            );
                            if (pid) resolveQuoteRowPrice(idx, pid, form.vendorId, row.quantity || 1);
                          }}
                          className={formControlClass}
                        >
                          <option value="">
                            {allowCustomLines ? (isHotel ? 'Custom party line' : 'Custom item') : 'Select'}
                          </option>
                          {products.map(pr => (
                            <option key={pr.id} value={pr.id}>
                              {pr.name} (₹{pr.price.toLocaleString('en-IN')})
                            </option>
                          ))}
                        </select>
                      ),
                    },
                    ...(allowCustomLines && !row.productId
                      ? [
                          {
                            key: 'description',
                            label: 'Description',
                            wide: true as const,
                            node: (
                              <input
                                value={row.description}
                                onChange={e =>
                                  setRows(rows.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r)))
                                }
                                className={formControlClass}
                                placeholder="Type custom service"
                              />
                            ),
                          },
                        ]
                      : []),
                    {
                      key: 'qty',
                      label: 'Quantity',
                      node: (
                        <input
                          type="number"
                          min={0.001}
                          step="any"
                          inputMode="decimal"
                          value={row.quantity || ''}
                          onChange={e => {
                            const newQty = parseBillQty(e.target.value, 0);
                            setRows(rows.map((r, i) => (i === idx ? { ...r, quantity: newQty } : r)));
                            if (row.productId && newQty > 0) {
                              resolveQuoteRowPrice(idx, row.productId, form.vendorId, newQty);
                            }
                          }}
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
                      key: 'price',
                      label: 'Price',
                      node: (
                        <input
                          type="number"
                          inputMode="decimal"
                          value={row.customPrice}
                          onChange={e =>
                            setRows(rows.map((r, i) => (i === idx ? { ...r, customPrice: e.target.value } : r)))
                          }
                          placeholder={p ? `₹${p.price}` : allowCustomLines ? 'Rate' : '—'}
                          className={formControlClass}
                        />
                      ),
                    },
                    {
                      key: 'disc',
                      label: 'Discount %',
                      node: (
                        <input
                          type="number"
                          min={0}
                          max={100}
                          inputMode="decimal"
                          value={row.discount || ''}
                          onChange={e =>
                            setRows(
                              rows.map((r, i) => (i === idx ? { ...r, discount: parseFloat(e.target.value) || 0 } : r)),
                            )
                          }
                          className={formControlClass}
                        />
                      ),
                    },
                    ...(showGstControls
                      ? [
                          {
                            key: 'gst',
                            label: 'GST',
                            node: (
                              <label className="flex items-center gap-2 min-h-11 text-sm">
                                <input
                                  type="checkbox"
                                  checked={row.withGst}
                                  onChange={e =>
                                    setRows(rows.map((r, i) => (i === idx ? { ...r, withGst: e.target.checked } : r)))
                                  }
                                  className="rounded w-5 h-5"
                                />
                                Include GST
                              </label>
                            ),
                          } satisfies LineItemCardField,
                        ]
                      : []),
                  ];
                  return (
                    <div key={idx}>
                      <LineItemCard
                        index={idx}
                        title={p?.name || row.description || `Item ${idx + 1}`}
                        amountLabel={lineTotal > 0 ? `₹${lineTotal.toLocaleString('en-IN')}` : undefined}
                        canRemove={rows.length > 1}
                        onRemove={() => setRows(rows.filter((_, i) => i !== idx))}
                        fields={qFields}
                      />
                    </div>
                  );
                })}
              </div>

              <div className="hidden sm:block border border-gray-200 rounded-xl overflow-hidden overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-gray-50">
                    <tr className="text-xs font-bold text-gray-400 uppercase">
                      <th className="px-3 py-3 w-8">#</th>
                      <th className="px-3 py-3">{allowCustomLines ? 'Item' : 'Product'}</th>
                      <th className="px-3 py-3 w-16">Qty</th>
                      <th className="px-3 py-3 w-20">Unit</th>
                      <th className="px-3 py-3 w-24">Price</th>
                      <th className="px-3 py-3 w-16">Disc%</th>
                      {showGstControls && <th className="px-3 py-3 w-12 text-center">GST</th>}
                      <th className="px-3 py-3 w-24 text-right">Total</th>
                      <th className="px-3 py-3 w-12 text-center">
                        <span className="sr-only">Delete</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {rows.map((row, idx) => {
                      const p = products.find(x => x.id === row.productId);
                      const { total: lineTotal } = lineAmounts(row);
                      return (
                        <tr key={idx}>
                          <td className="px-3 py-2 text-xs text-gray-400">{idx + 1}</td>
                          <td className="px-3 py-2 space-y-1.5">
                            <select
                              value={row.productId}
                              onChange={e => {
                                const pid = e.target.value;
                                const sel = products.find(x => x.id === pid);
                                setRows(
                                  rows.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          productId: pid,
                                          description: pid ? '' : r.description,
                                          customPrice: sel ? String(sel.price) : r.customPrice,
                                        }
                                      : r,
                                  ),
                                );
                                if (pid) resolveQuoteRowPrice(idx, pid, form.vendorId, row.quantity || 1);
                              }}
                              className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-sm"
                            >
                              <option value="">
                                {allowCustomLines ? (isHotel ? 'Custom party line' : 'Custom item') : 'Select'}
                              </option>
                              {products.map(pr => (
                                <option key={pr.id} value={pr.id}>
                                  {pr.name} (₹{pr.price.toLocaleString('en-IN')})
                                </option>
                              ))}
                            </select>
                            {allowCustomLines && !row.productId && (
                              <input
                                value={row.description}
                                onChange={e =>
                                  setRows(rows.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r)))
                                }
                                className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-sm"
                                placeholder="Type custom service"
                              />
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min={0.001}
                              step="any"
                              value={row.quantity || ''}
                              onChange={e => {
                                const newQty = parseBillQty(e.target.value, 0);
                                setRows(rows.map((r, i) => (i === idx ? { ...r, quantity: newQty } : r)));
                                if (row.productId && newQty > 0) {
                                  resolveQuoteRowPrice(idx, row.productId, form.vendorId, newQty);
                                }
                              }}
                              className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-sm text-center"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <BillLineUnitLabel unit={normalizeLineUnit(row.unit, defaultBillUnit(billUnits))} />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              value={row.customPrice}
                              onChange={e =>
                                setRows(rows.map((r, i) => (i === idx ? { ...r, customPrice: e.target.value } : r)))
                              }
                              placeholder={p ? `₹${p.price}` : '—'}
                              className={cn(
                                'w-full px-2 py-1.5 border rounded-lg text-sm text-center',
                                row.customPrice ? 'border-amber-300 bg-amber-50' : 'border-gray-200',
                              )}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={row.discount || ''}
                              onChange={e =>
                                setRows(
                                  rows.map((r, i) =>
                                    i === idx ? { ...r, discount: parseFloat(e.target.value) || 0 } : r,
                                  ),
                                )
                              }
                              className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-sm text-center"
                            />
                          </td>
                          {showGstControls && (
                            <td className="px-3 py-2 text-center">
                              <input
                                type="checkbox"
                                checked={row.withGst}
                                onChange={e =>
                                  setRows(rows.map((r, i) => (i === idx ? { ...r, withGst: e.target.checked } : r)))
                                }
                                className="rounded"
                              />
                            </td>
                          )}
                          <td className="px-3 py-2 text-right text-sm font-bold">
                            {lineTotal > 0 ? `₹${lineTotal.toLocaleString('en-IN')}` : '—'}
                          </td>
                          <td className="px-3 py-2 text-center">
                            {rows.length > 1 ? (
                              <button
                                type="button"
                                onClick={() => setRows(rows.filter((_, i) => i !== idx))}
                                aria-label={`Delete row ${idx + 1}`}
                                title="Delete row"
                                className="inline-flex items-center justify-center min-h-9 min-w-9 rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 size={16} />
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <button
                type="button"
                onClick={() => setRows([...rows, emptyQuoteRow()])}
                className="text-sm font-bold text-brand min-h-11 inline-flex items-center"
              >
                {allowCustomLines ? '+ Add Line' : '+ Add Product'}
              </button>
              <div className="bg-gray-50 rounded-xl p-3 sm:p-4 flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs sm:text-sm text-gray-600">
                  {totals.items} items · Net ₹{totals.net.toLocaleString('en-IN')}
                  {showGstControls ? ` · GST ₹${totals.gst.toLocaleString('en-IN')}` : ''}
                  {!showGstControls && (
                    <span className="block text-[10px] text-gray-400 mt-0.5">
                      GST off — enable in Settings → Bill Customization for tax quotations
                    </span>
                  )}
                </span>
                <span className="text-lg font-bold text-brand tabular-nums">
                  ₹{totals.total.toLocaleString('en-IN')}
                </span>
              </div>
              {/* Offline: Notes / T&C / bank details come from Settings → Bill Customization */}
              {!allowCustomLines && (
                <FormField label="Notes">
                  <textarea
                    value={form.notes}
                    onChange={e => setForm({ ...form, notes: e.target.value })}
                    rows={2}
                    className={cn(formControlClass, 'min-h-[4.5rem]')}
                    placeholder="Terms, conditions, remarks..."
                  />
                </FormField>
              )}
            </div>
          </AppModal>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {partialConvert && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto"
            >
              <h3 className="text-lg font-bold mb-1">{convertLabel}</h3>
              <p className="text-sm text-gray-500 mb-4">
                {partialConvert.quote.quotationNumber} — adjust quantities for a partial convert, or convert all
                remaining.
              </p>
              <div className="space-y-3 mb-4 max-h-64 overflow-y-auto">
                {partialConvert.lines.map((line, idx) => (
                  <div key={line.lineIndex} className="flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <div className="font-medium truncate">{line.productName}</div>
                      <div className="text-xs text-gray-400">Remaining {line.remaining}</div>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={line.remaining}
                      value={line.qty || ''}
                      onChange={e => {
                        const qty = Math.min(line.remaining, Math.max(0, parseBillQty(e.target.value, 0)));
                        setPartialConvert(pc =>
                          pc
                            ? {
                                ...pc,
                                lines: pc.lines.map((l, i) => (i === idx ? { ...l, qty } : l)),
                              }
                            : pc,
                        );
                      }}
                      className="w-20 px-2 py-1.5 border border-gray-200 rounded-lg text-center"
                    />
                  </div>
                ))}
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => setPartialConvert(null)}
                  className="flex-1 py-2.5 border border-gray-200 rounded-xl font-medium"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleConvertSubmit(false)}
                  className="flex-1 py-2.5 bg-purple-600 text-white rounded-xl font-bold"
                >
                  Convert selected
                </button>
                <button
                  type="button"
                  onClick={() => handleConvertSubmit(true)}
                  className="flex-1 py-2.5 bg-brand text-white rounded-xl font-bold"
                >
                  Convert all remaining
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {csvImportOpen && (
        <CsvImport
          templateName="quotations"
          itemLabel="quotations"
          columns={[...QUOTATION_IMPORT_COLUMNS]}
          requireAnyOf={[['productName', 'barcode']]}
          onClose={() => setCsvImportOpen(false)}
          onImport={async rows => {
            const result = await importQuotationsFromRows(rows, {
              products,
              vendors,
              allowCustomLines,
              gstRate: 18,
              post: body => fetchApi('/quotations', { method: 'POST', body: JSON.stringify(body) }),
            });
            if (result.success > 0) load();
            return result;
          }}
        />
      )}
      {ConfirmRenderer}
    </>
  );
}
