import type { DirectoryRecord } from '../../../packages/design/recordDirectory';
import { RecordEditorDialog } from './components/RecordEditorDialog';
import { VendorCredentialsDialog } from './components/VendorCredentialsDialog';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { WebRecordDirectory } from '../../../apps/web/features/masters/WebRecordDirectory';
import { DesktopRecordDirectory } from '../../../apps/desktop/src/features/masters/DesktopRecordDirectory';
import { MobileRecordDirectory } from '../../../apps/mobile/src/features/masters/MobileRecordDirectory';
import { isMobileAppShell, isElectronAppShell } from '../../lib/mobileAppShell';
import { PartyEditorDialog } from './components/PartyEditorDialog';
import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, Pencil, Trash2, MessageCircle, Download, Upload, IndianRupee, Printer } from 'lucide-react';
import { cn, exportToCsv, shareViaWhatsApp, formatDate } from '../../lib/utils';
import { api, fetchApi } from '../../api';
import type { Vendor } from '../../types';
import { useToast, LoadingSpinner, isBillFullyPaid, partyBillDue } from '../../components/ui';
import { useConfirm } from '../../hooks/useConfirm';
import { CsvImport } from '../../components/ui/CsvImport';
import { useDebounce } from '../../hooks/useDebounce';
import { session } from '../../lib/session';
import { canWriteAccess, type AccessLevel } from '../../lib/tabAccess';
import { useBusinessConfig } from '../../lib/businessTypeConfig';
import { phoneValidationError } from '../../../shared/phone';
import { useTranslation } from '../../i18n';
import { tb } from '../../i18n/businessLabels';
import { CreateInvoiceModal, type InvoicePartyPrefill } from '../invoices/InvoicesView';
import {
  printStandaloneInvoiceById,
  shareStandaloneInvoiceWhatsAppById,
  whatsAppInvoiceShareToast,
} from '../../lib/printStandaloneInvoice';
import { isServiceMobileMode } from '../../platforms/service-mobile/mode';
import { isDesktopGlassUi } from '../../lib/desktopGlass';
import { useEscapeKey } from '../../lib/useEscapeKey';

type ClientDetail = Awaited<ReturnType<typeof api.invoiceFinance.client>>;
type PayModal = {
  invoiceId: string | null;
  invoiceNumber: string;
  balance: number;
  isAdvance: boolean;
};

const fmt = (n: number) => `₹${Math.abs(n).toLocaleString('en-IN')}`;

export function VendorMasterView({
  onBack,
  onRefresh,
  businessType: _businessType = 'manufacturer',
  initialVendorId,
  accessLevel = 'full',
}: {
  onBack: () => void;
  onRefresh: () => void;
  /** @deprecated Label comes from session businessType via useBusinessConfig */
  businessType?: string;
  /** Open this client’s invoice hub immediately (e.g. Masters hub row tap). */
  initialVendorId?: string;
  accessLevel?: AccessLevel;
}) {
  const canWrite = canWriteAccess(accessLevel);
  const cfg = useBusinessConfig();
  const { t } = useTranslation();
  // service → Client | dealer/retail → Customer | manufacturer → Vendor
  const label = tb(cfg.labels.vendors || 'Vendors', t).replace(/s$/i, '');
  const { toast } = useToast();
  const { confirm, ConfirmRenderer } = useConfirm();
  const [list, setList] = useState<Vendor[]>([]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Vendor | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Vendor | null>(null);
  const [credsModal, setCredsModal] = useState<{
    vendorName: string;
    email: string;
    password: string;
    phone?: string;
  } | null>(null);
  const [form, setForm] = useState({
    name: '',
    contactPerson: '',
    phone: '',
    email: '',
    address: '',
    gstNumber: '',
    creditLimit: '',
    creditPeriodDays: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [selected, setSelected] = useState<Vendor | null>(null);
  const [detail, setDetail] = useState<ClientDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [focusedInitial, setFocusedInitial] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createPrefill, setCreatePrefill] = useState<InvoicePartyPrefill | null>(null);
  const [payModal, setPayModal] = useState<PayModal | null>(null);
  const offlineAdvance = isServiceMobileMode();
  /** Vendor-tile New Invoice is service business type only (all shells). */
  const isServiceBusiness = cfg.type === 'service';
  const desktopGlass = isDesktopGlassUi(cfg.type);
  const [payForm, setPayForm] = useState({
    amount: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'Cash',
    referenceNumber: '',
    notes: '',
  });
  const [paySubmitting, setPaySubmitting] = useState(false);
  const [detailTab, setDetailTab] = useState<'invoices' | 'payments'>('invoices');
  const [detailSearch, setDetailSearch] = useState('');
  const detailRequest = useRef(0);
  useEffect(
    () => () => {
      detailRequest.current += 1;
    },
    [],
  );

  const load = () => {
    api.vendors
      .list(debouncedSearch || undefined)
      .then(rows => setList(Array.isArray(rows) ? rows : []))
      .catch((err: unknown) => {
        setList([]);
        // Avoid looking like clients were deleted when local DB/API briefly fails (offline Cap).
        toast(err instanceof Error ? err.message : `Failed to load ${label.toLowerCase()}s`, 'error');
      })
      .finally(() => setLoading(false));
    onRefresh();
  };
  useEffect(() => {
    setLoading(true);
    load();
  }, [debouncedSearch, isServiceBusiness]);

  const partyKeyFor = (v: Vendor) => `vendor:${v.id}`;

  const loadDetail = (v: Vendor) => {
    const request = ++detailRequest.current;
    setDetailLoading(true);
    api.invoiceFinance
      .client(partyKeyFor(v))
      .then(d => {
        if (request !== detailRequest.current) return;
        if (!d || typeof d !== 'object') {
          setDetail(null);
          return;
        }
        setDetail({
          ...d,
          invoices: Array.isArray(d.invoices) ? d.invoices : [],
          payments: Array.isArray(d.payments) ? d.payments : [],
          totalInvoiced: Number(d.totalInvoiced) || 0,
          totalPaid: Number(d.totalPaid) || 0,
          balance: Number(d.balance) || 0,
          // Prefer Masters name — API used to return party id when the client had no invoices yet.
          clientName: v.name || d.clientName || label,
          clientPhone: d.clientPhone || v.phone || null,
          customerAddress: d.customerAddress || v.address || null,
          customerGstin: d.customerGstin || v.gstNumber || null,
        });
      })
      .catch(() => {
        if (request === detailRequest.current) setDetail(null);
      })
      .finally(() => {
        if (request === detailRequest.current) setDetailLoading(false);
      });
  };

  const selectClient = (v: Vendor) => {
    setDetailTab('invoices');
    setDetailSearch('');
    setSelected(v);
    setDetail(null);
    loadDetail(v);
  };

  // Non-service: Masters hub deep-link into party invoice hub.
  useEffect(() => {
    if (isServiceBusiness || focusedInitial || !initialVendorId || loading) return;
    const v = list.find(x => x.id === initialVendorId);
    if (v) {
      selectClient(v);
      setFocusedInitial(true);
    }
  }, [isServiceBusiness, initialVendorId, list, loading, focusedInitial]);

  const backFromDetail = () => {
    if (paySubmitting) return;
    detailRequest.current += 1;
    setSelected(null);
    setDetail(null);
    setCreateOpen(false);
    setCreatePrefill(null);
    setPayModal(null);
  };

  // Cap/PWA back: pay/create/modals → client detail → clients list (before Masters hub).
  useEscapeKey(() => {
    if (payModal) {
      setPayModal(null);
      return true;
    }
    if (createOpen) {
      setCreateOpen(false);
      setCreatePrefill(null);
      return true;
    }
    if (credsModal) {
      setCredsModal(null);
      return true;
    }
    if (deleteTarget) {
      setDeleteTarget(null);
      return true;
    }
    if (csvImportOpen) {
      setCsvImportOpen(false);
      return true;
    }
    if (modalOpen) {
      setModalOpen(false);
      return true;
    }
    if (selected) {
      backFromDetail();
      return true;
    }
    return false;
  });

  const openNewInvoice = () => {
    if (!canWrite) return;
    if (!selected) return;
    setCreatePrefill({
      partyType: 'vendor',
      partyId: selected.id,
      customerName: selected.name,
      customerPhone: detail?.clientPhone || selected.phone || '',
      customerAddress: detail?.customerAddress || selected.address || '',
      customerGstin: detail?.customerGstin || selected.gstNumber || '',
    });
    setCreateOpen(true);
  };

  const [whatsappBusyId, setWhatsappBusyId] = useState<string | null>(null);

  const printInvoicePdf = async (invoiceId: string) => {
    try {
      await printStandaloneInvoiceById(invoiceId, { businessType: cfg.type });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Print failed', 'error');
    }
  };

  const shareInvoiceWhatsApp = async (invoiceId: string) => {
    if (whatsappBusyId) return;
    setWhatsappBusyId(invoiceId);
    try {
      const { how, errorHint } = await shareStandaloneInvoiceWhatsAppById(invoiceId, {
        businessType: cfg.type,
        // Live Masters phone — invoices may still have the number from create time.
        phone: selected?.phone || detail?.clientPhone || undefined,
        onPreparing: () => toast('Preparing PDF…', 'info'),
      });
      if (how === 'cancelled') return;
      toast(whatsAppInvoiceShareToast(how, errorHint), how === 'pdf_fallback' ? 'info' : 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not share invoice';
      toast(msg.length > 100 ? `${msg.slice(0, 99)}…` : msg, 'error');
    } finally {
      setWhatsappBusyId(null);
    }
  };

  const openPay = (inv: ClientDetail['invoices'][0]) => {
    if (!canWrite) return;
    setPayForm({
      amount: String(inv.balance > 0 ? inv.balance : ''),
      paymentDate: new Date().toISOString().slice(0, 10),
      paymentMethod: 'Cash',
      referenceNumber: '',
      notes: '',
    });
    setPayModal({
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      balance: inv.balance,
      isAdvance: false,
    });
  };

  const openAdvancePay = () => {
    if (!selected) return;
    setPayForm({
      amount: '',
      paymentDate: new Date().toISOString().slice(0, 10),
      paymentMethod: 'Cash',
      referenceNumber: '',
      notes: 'Advance payment',
    });
    setPayModal({
      invoiceId: null,
      invoiceNumber: 'Advance',
      balance: 0,
      isAdvance: true,
    });
  };

  /** Hub: pay first unpaid invoice, or (Offline Cap) record advance when none outstanding. */
  const openRecordPayment = () => {
    if (!canWrite) return;
    const invoices = detail?.invoices || [];
    const unpaid = invoices.find(i => i.balance > 0);
    if (unpaid) {
      openPay(unpaid);
      return;
    }
    if (offlineAdvance) {
      openAdvancePay();
      return;
    }
    if (invoices.length === 0) {
      toast('Create an invoice first', 'error');
      return;
    }
    toast('No outstanding balance — payments are already recorded (e.g. Mark Paid)', 'info');
  };

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite || !payModal || !selected || paySubmitting) return;
    const amount = parseFloat(payForm.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast('Enter a valid amount', 'error');
      return;
    }
    if (!payModal.isAdvance) {
      if (payModal.balance <= 0) {
        toast('Invoice is already fully paid', 'error');
        return;
      }
      if (amount > payModal.balance + 0.001) {
        toast(`Amount exceeds remaining balance (${fmt(payModal.balance)})`, 'error');
        return;
      }
    }
    setPaySubmitting(true);
    try {
      await api.invoiceFinance.recordPayment({
        ...(payModal.isAdvance ? { partyKey: partyKeyFor(selected) } : { invoiceId: payModal.invoiceId || undefined }),
        amount,
        paymentDate: payForm.paymentDate,
        paymentMethod: payForm.paymentMethod,
        referenceNumber: payForm.referenceNumber || undefined,
        notes: payForm.notes || (payModal.isAdvance ? 'Advance payment' : undefined),
      });
      toast(payModal.isAdvance ? 'Advance payment recorded' : 'Payment recorded', 'success');
      setPayModal(null);
      loadDetail(selected);
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setPaySubmitting(false);
    }
  };

  const handleDeletePayment = async (paymentId: string, amount: number) => {
    if (!canWrite) return;
    if (!selected) return;
    if (
      !(await confirm({
        title: 'Delete Payment',
        message: `Delete payment of ${fmt(amount)}? This cannot be undone.`,
        confirmLabel: 'Delete',
        variant: 'danger',
      }))
    )
      return;
    try {
      await api.invoiceFinance.deletePayment(paymentId);
      toast('Payment deleted', 'success');
      loadDetail(selected);
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  const openAdd = () => {
    if (!canWrite) return;
    setEditing(null);
    setForm({
      name: '',
      contactPerson: '',
      phone: '',
      email: '',
      address: '',
      gstNumber: '',
      creditLimit: '',
      creditPeriodDays: '',
    });
    setModalOpen(true);
  };
  const openEdit = (v: Vendor) => {
    if (!canWrite) return;
    setEditing(v);
    setForm({
      name: v.name,
      contactPerson: v.contactPerson ?? '',
      phone: v.phone ?? '',
      email: v.email ?? '',
      address: v.address ?? '',
      gstNumber: v.gstNumber ?? '',
      creditLimit: v.creditLimit != null ? String(v.creditLimit) : '',
      creditPeriodDays: v.creditPeriodDays != null ? String(v.creditPeriodDays) : '',
    });
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite || submitting) return;
    const phone = form.phone.trim();
    const phoneErr = phoneValidationError(phone);
    if (phoneErr) {
      toast(phoneErr, 'error');
      return;
    }
    setSubmitting(true);
    const payload = {
      name: form.name,
      contactPerson: form.contactPerson,
      phone: phone || undefined,
      email: form.email,
      address: form.address,
      gstNumber: form.gstNumber,
      creditLimit: form.creditLimit.trim() === '' ? null : Number(form.creditLimit),
      creditPeriodDays: form.creditPeriodDays.trim() === '' ? null : Number(form.creditPeriodDays),
    };
    if (editing) {
      api.vendors
        .update(editing.id, payload)
        .then(() => {
          setModalOpen(false);
          load();
          toast(`${label} updated`, 'success');
        })
        .catch(err => toast(err.message, 'error'))
        .finally(() => setSubmitting(false));
    } else {
      api.vendors
        .create(payload)
        .then(result => {
          setModalOpen(false);
          load();
          if (result.credentials) {
            setCredsModal({
              vendorName: form.name,
              email: result.credentials.email,
              password: result.credentials.password,
              phone: form.phone || undefined,
            });
          } else {
            toast(`${label} created`, 'success');
          }
        })
        .catch(err => toast(err.message, 'error'))
        .finally(() => setSubmitting(false));
    }
  };

  const handleDelete = () => {
    if (!canWrite || !deleteTarget) return;
    api.vendors
      .delete(deleteTarget.id)
      .then(() => {
        if (selected?.id === deleteTarget.id) backFromDetail();
        setDeleteTarget(null);
        load();
      })
      .catch(err => toast(err.message, 'error'));
  };

  const Directory = isMobileAppShell()
    ? MobileRecordDirectory
    : isElectronAppShell()
      ? DesktopRecordDirectory
      : WebRecordDirectory;

  // Hub deep-link into Collections-style invoice hub is disabled for service (use Collections tab).
  // Non-service: wait until the named party is selected (avoid list flash).
  if (!isServiceBusiness && initialVendorId && !focusedInitial && !selected) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="py-16 text-center">
        <LoadingSpinner />
      </motion.div>
    );
  }

  // ── Client detail hub (invoices + payments; Back → list) — not used for service ──
  if (selected && !isServiceBusiness) {
    const overallPaid = detail ? isBillFullyPaid(detail.totalInvoiced, detail.balance) : false;
    const rows: DirectoryRecord[] =
      detailTab === 'invoices'
        ? (detail?.invoices || []).map(inv => {
            const paid = isBillFullyPaid(inv.grandTotal, inv.balance);
            const advance = inv.advanceApplied || 0;
            return {
              id: inv.id,
              name: inv.invoiceNumber,
              summary: formatDate(inv.invoiceDate),
              fields: {
                date: formatDate(inv.invoiceDate),
                total: fmt(inv.grandTotal),
                advance: fmt(advance),
                paid: fmt(Math.max(0, inv.paid - advance)),
                balance: fmt(inv.balance),
                status: paid ? 'Paid' : inv.balance > 0 ? 'Unpaid' : '—',
              },
              actions: [
                { label: 'Print', icon: Printer, onClick: () => void printInvoicePdf(inv.id) },
                {
                  label: whatsappBusyId === inv.id ? 'Preparing…' : 'WhatsApp',
                  icon: MessageCircle,
                  disabled: !!whatsappBusyId,
                  onClick: () => void shareInvoiceWhatsApp(inv.id),
                },
                ...(!paid && inv.balance > 0 && canWrite
                  ? [{ label: 'Pay', icon: IndianRupee, onClick: () => openPay(inv) }]
                  : []),
              ],
            };
          })
        : (detail?.payments || []).map(payment => ({
            id: payment.id,
            name:
              payment.isAdvance || !payment.invoiceId
                ? payment.invoiceNumber && payment.invoiceNumber !== 'Advance'
                  ? `Advance → ${payment.invoiceNumber}`
                  : 'Advance payment'
                : `Invoice ${payment.invoiceNumber}`,
            summary: formatDate(payment.paymentDate),
            fields: {
              date: formatDate(payment.paymentDate),
              amount: fmt(payment.amount),
              method: payment.paymentMethod,
              reference: payment.referenceNumber || '—',
              notes: payment.notes || '—',
            },
            actions: canWrite
              ? [
                  {
                    label: 'Delete payment',
                    icon: Trash2,
                    danger: true,
                    onClick: () => handleDeletePayment(payment.id, payment.amount),
                  },
                ]
              : [],
          }));
    const visibleRows = rows.filter(row =>
      [row.name, row.summary, ...Object.values(row.fields)]
        .join(' ')
        .toLowerCase()
        .includes(detailSearch.trim().toLowerCase()),
    );
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4 pb-8">
        <Directory
          title={selected.name || detail?.clientName || label}
          subtitle={overallPaid ? 'Invoices and payments · Paid' : 'Invoices and payment history'}
          backLabel={`Back to ${label.toLowerCase()} list`}
          onBack={backFromDetail}
          searchLabel={`Search ${detailTab}`}
          searchPlaceholder="Number, date or amount…"
          search={detailSearch}
          onSearch={setDetailSearch}
          loading={detailLoading}
          rows={detailLoading ? [] : visibleRows}
          emptyTitle={!detail ? 'Unable to load records' : `No matching ${detailTab}`}
          columns={
            detailTab === 'invoices'
              ? [
                  { key: 'date', label: 'Date' },
                  { key: 'total', label: 'Total' },
                  { key: 'advance', label: 'Advance applied' },
                  { key: 'paid', label: 'Cash paid' },
                  { key: 'balance', label: 'Outstanding' },
                  { key: 'status', label: 'Status' },
                ]
              : [
                  { key: 'date', label: 'Date' },
                  { key: 'amount', label: 'Amount' },
                  { key: 'method', label: 'Method' },
                  { key: 'reference', label: 'Reference' },
                  { key: 'notes', label: 'Notes' },
                ]
          }
          filters={
            <>
              {detail && (
                <dl className="business-sheet record-summary">
                  <div>
                    <dt>
                      {detail.advanceBalance && detail.advanceBalance > 0.005 ? 'Net outstanding' : 'Outstanding'}
                    </dt>
                    <dd>{detail.balance < 0 ? `${fmt(detail.balance)} credit` : fmt(detail.balance)}</dd>
                    {!!detail.advanceBalance && detail.advanceBalance > 0.005 && (
                      <dd>
                        Bill due {fmt(partyBillDue(detail.billDue, detail.balance))} · Advance{' '}
                        {fmt(detail.advanceBalance)}
                      </dd>
                    )}
                  </div>
                  <div>
                    <dt>Received</dt>
                    <dd>{fmt(detail.totalPaid)}</dd>
                  </div>
                  <div>
                    <dt>Invoiced</dt>
                    <dd>{fmt(detail.totalInvoiced)}</dd>
                  </div>
                  <div>
                    <dt>Contact</dt>
                    <dd>
                      {selected.contactPerson || '—'}
                      {selected.phone ? ` · ${selected.phone}` : ''}
                    </dd>
                  </div>
                  {selected.gstNumber && (
                    <div>
                      <dt>GSTIN</dt>
                      <dd>{selected.gstNumber}</dd>
                    </div>
                  )}
                </dl>
              )}
              <div className="business-actions record-scope-tabs" role="group" aria-label="Record type">
                <button
                  type="button"
                  aria-pressed={detailTab === 'invoices'}
                  className={detailTab === 'invoices' ? 'business-primary' : ''}
                  onClick={() => {
                    setDetailTab('invoices');
                    setDetailSearch('');
                  }}
                >
                  Invoices ({detail?.invoices.length || 0})
                </button>
                <button
                  type="button"
                  aria-pressed={detailTab === 'payments'}
                  className={detailTab === 'payments' ? 'business-primary' : ''}
                  onClick={() => {
                    setDetailTab('payments');
                    setDetailSearch('');
                  }}
                >
                  Payments ({detail?.payments.length || 0})
                </button>
              </div>
              {!detailLoading && !detail && (
                <div className="business-actions">
                  <button type="button" onClick={() => loadDetail(selected)}>
                    Retry loading records
                  </button>
                </div>
              )}
            </>
          }
          tools={
            canWrite && (
              <>
                <button
                  type="button"
                  className="business-primary"
                  onClick={openRecordPayment}
                  disabled={detailLoading || !detail || paySubmitting || (!offlineAdvance && detail.balance <= 0)}
                >
                  <IndianRupee size={16} />
                  Record payment
                </button>
                {isServiceBusiness && (
                  <button type="button" onClick={openNewInvoice}>
                    <Plus size={16} />
                    New invoice
                  </button>
                )}
              </>
            )
          }
        />

        {isServiceBusiness && createOpen && (
          <CreateInvoiceModal
            initialParty={createPrefill}
            onClose={() => {
              setCreateOpen(false);
              setCreatePrefill(null);
            }}
            onCreated={() => {
              setCreateOpen(false);
              setCreatePrefill(null);
              loadDetail(selected);
            }}
          />
        )}

        <AnimatePresence>
          {payModal && (
            <RecordEditorDialog
              title={payModal.isAdvance ? 'Record advance payment' : 'Record payment'}
              subtitle={
                payModal.isAdvance
                  ? `No outstanding invoice. This advance will apply to the next bill for ${selected.name}.`
                  : `Invoice ${payModal.invoiceNumber} · Balance ${fmt(payModal.balance)}`
              }
              values={payForm}
              saving={paySubmitting}
              submitLabel="Record payment"
              onClose={() => setPayModal(null)}
              onSubmit={handlePay}
              onChange={(key, value) => setPayForm(current => ({ ...current, [key]: value }))}
              fields={[
                { key: 'amount', label: 'Amount (₹)', type: 'number', required: true, min: 0.01, step: '0.01' },
                { key: 'paymentDate', label: 'Payment date', type: 'date' },
                {
                  key: 'paymentMethod',
                  label: 'Method',
                  options: ['Cash', 'Bank Transfer', 'UPI', 'Cheque', 'Other'].map(method => ({
                    value: method,
                    label: method,
                  })),
                },
                { key: 'referenceNumber', label: 'Reference' },
                { key: 'notes', label: 'Notes' },
              ]}
            />
          )}
        </AnimatePresence>
        {ConfirmRenderer}
      </motion.div>
    );
  }

  const btnGhost = '';
  const btnDanger = 'record-danger';
  const btnPrimary = 'business-primary';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className={cn('space-y-6', desktopGlass && 'max-w-7xl mx-auto')}
    >
      <Directory
        title={`${label}s`}
        subtitle={
          isServiceBusiness
            ? t('masters.clientProfilesSubtitle')
            : `Contact records and tax details for your business ${label.toLowerCase()}s.`
        }
        search={search}
        onSearch={setSearch}
        onBack={onBack}
        loading={loading}
        emptyTitle={search ? `No matching ${label.toLowerCase()}s` : `No ${label.toLowerCase()}s yet`}
        note={isServiceBusiness ? t('masters.profileMoneyInCollections') : undefined}
        tools={
          <>
            <button
              type="button"
              onClick={() =>
                list.length &&
                exportToCsv(
                  list.map(v => ({
                    id: v.id,
                    name: v.name,
                    contactPerson: v.contactPerson ?? '',
                    phone: v.phone ?? '',
                    email: v.email ?? '',
                    address: v.address ?? '',
                    totalSales: v.totalSales ?? 0,
                    totalRewardPoints: v.totalRewardPoints ?? 0,
                  })),
                  'vendors',
                )
              }
              disabled={!list.length}
              className={btnGhost}
            >
              <Download size={18} /> Export CSV
            </button>
            {canWrite && list.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  if (
                    !(await confirm({
                      title: `Delete All ${label}s`,
                      message: `This will permanently delete all ${list.length} ${label.toLowerCase()}s and their related data (distributions, payments, price lists). This cannot be undone.`,
                      confirmLabel: `Delete All ${list.length}`,
                      variant: 'danger',
                    }))
                  )
                    return;
                  try {
                    await fetchApi('/vendors/all', { method: 'DELETE' });
                    load();
                    toast(`All ${label.toLowerCase()}s deleted`, 'success');
                  } catch (err) {
                    toast((err as Error).message, 'error');
                  }
                }}
                className={btnDanger}
              >
                <Trash2 size={16} /> Delete All
              </button>
            )}
            {canWrite && (
              <>
                <button type="button" onClick={() => setCsvImportOpen(true)} className={btnGhost}>
                  <Upload size={18} /> Import CSV
                </button>
                <button type="button" onClick={openAdd} className={btnPrimary}>
                  <Plus size={18} /> Add {label}
                </button>
              </>
            )}
          </>
        }
        columns={[
          { key: 'contact', label: 'Contact person' },
          { key: 'phone', label: 'Phone' },
          { key: 'email', label: 'Email' },
          { key: 'gst', label: 'GSTIN' },
          { key: 'address', label: 'Address' },
          ...(!isServiceBusiness && label === 'Vendor'
            ? [
                { key: 'sales', label: 'Sales' },
                { key: 'rewards', label: 'Reward points' },
              ]
            : []),
        ]}
        rows={list.map(v => ({
          id: v.id,
          name: v.name,
          fields: {
            contact: v.contactPerson || '—',
            phone: v.phone || '—',
            email: v.email || '—',
            gst: v.gstNumber || '—',
            address: v.address || '—',
            sales:
              typeof v.totalSales === 'number' && v.totalSales > 0
                ? `₹${v.totalSales.toLocaleString('en-IN')}`
                : (v.totalSales ?? 0),
            rewards: v.totalRewardPoints ?? 0,
          },
          actions: canWrite
            ? [
                { label: 'Edit', icon: Pencil, onClick: () => openEdit(v) },
                { label: 'Delete', icon: Trash2, danger: true, onClick: () => setDeleteTarget(v) },
              ]
            : [],
        }))}
      />

      <AnimatePresence>
        {modalOpen && (
          <PartyEditorDialog
            title={editing ? `Edit ${label}` : `Add ${label}`}
            values={form}
            saving={submitting}
            onChange={patch => setForm(current => ({ ...current, ...patch }))}
            onSubmit={handleSubmit}
            onClose={() => setModalOpen(false)}
            emailHint={
              !editing && label === 'Vendor' && form.email.trim()
                ? 'A vendor login will be created when this record is saved.'
                : undefined
            }
            gstError={
              form.gstNumber &&
              form.gstNumber.length === 15 &&
              !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(form.gstNumber)
                ? 'Invalid GSTIN format'
                : undefined
            }
          />
        )}
        {deleteTarget && (
          <ConfirmDialog
            title={`Delete ${label.toLowerCase()}?`}
            message={`Delete ${deleteTarget.name}? This cannot be undone.`}
            confirmLabel="Delete"
            onConfirm={handleDelete}
            onCancel={() => setDeleteTarget(null)}
          />
        )}
        {credsModal && (
          <VendorCredentialsDialog
            label={label}
            credentials={credsModal}
            loginUrl={`${window.location.origin}/${session.getSlug() || ''}`}
            onClose={() => setCredsModal(null)}
            onWhatsApp={() => {
              const companyName = (() => {
                try {
                  const u = session.getUser() || {};
                  return u.companyName || 'our platform';
                } catch {
                  return 'our platform';
                }
              })();
              const slug = session.getSlug() || '';
              const loginUrl = slug ? `${window.location.origin}/${slug}` : window.location.origin;
              const msg = `Welcome to ${companyName}!\n\nYour login credentials:\n\nLogin URL: ${loginUrl}\nEmail: ${credsModal.email}\nPassword: ${credsModal.password}\n\nPlease change your password after first login.`;
              shareViaWhatsApp(credsModal.phone || '', msg);
            }}
            onEmail={() => {
              const companyName = (() => {
                try {
                  const u = session.getUser() || {};
                  return u.companyName || 'our platform';
                } catch {
                  return 'our platform';
                }
              })();
              const slug = session.getSlug() || '';
              const loginUrl = slug ? `${window.location.origin}/${slug}` : window.location.origin;
              const subject = `Your ${companyName} Login Credentials`;
              const body = `Welcome to ${companyName}!\n\nYour login credentials:\n\nLogin URL: ${loginUrl}\nEmail: ${credsModal.email}\nPassword: ${credsModal.password}\n\nPlease change your password after first login.\n\nRegards,\n${companyName}`;
              window.open(
                `https://mail.google.com/mail/?view=cm&to=${encodeURIComponent(credsModal.email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
                '_blank',
              );
            }}
          />
        )}
      </AnimatePresence>
      {csvImportOpen && (
        <CsvImport
          templateName="vendors_template"
          itemLabel={`${label.toLowerCase()}s`}
          columns={[
            { key: 'name', label: `${label} Name`, required: true },
            { key: 'contactPerson', label: 'Contact Person' },
            { key: 'phone', label: 'Phone' },
            { key: 'email', label: 'Email (optional)' },
            { key: 'address', label: 'Address' },
            { key: 'gstNumber', label: 'GSTIN' },
          ]}
          onClose={() => setCsvImportOpen(false)}
          onImport={async rows => {
            const vendors = rows.map(r => ({
              name: r.name,
              contactPerson: r.contactPerson || undefined,
              phone: r.phone || undefined,
              email: r.email || undefined,
              address: r.address || undefined,
              gstNumber: r.gstNumber || undefined,
            }));
            const result = await api.vendors.bulk(vendors);
            if (result.credentials && result.credentials.length > 0) {
              const slug = session.getSlug() || window.location.pathname.split('/')[1] || '';
              const baseUrl = window.location.origin;
              const csvRows = result.credentials.map(c => ({
                [`${label} Name`]: c.name,
                Email: c.email,
                Password: c.password,
                'Login URL': `${baseUrl}/${slug}`,
              }));
              exportToCsv(csvRows, 'vendor_credentials');
              toast(`${result.credentials.length} ${label.toLowerCase()} credentials downloaded`, 'success');
            }
            load();
            return { success: result.success, errors: result.errors };
          }}
        />
      )}
      {ConfirmRenderer}
    </motion.div>
  );
}
