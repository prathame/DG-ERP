import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { WebRecordDirectory } from '../../../apps/web/features/masters/WebRecordDirectory';
import { DesktopRecordDirectory } from '../../../apps/desktop/src/features/masters/DesktopRecordDirectory';
import { MobileRecordDirectory } from '../../../apps/mobile/src/features/masters/MobileRecordDirectory';
import { isMobileAppShell, isElectronAppShell } from '../../lib/mobileAppShell';
import { PartyEditorDialog } from './components/PartyEditorDialog';
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, Pencil, Trash2, ShoppingBag, Download } from 'lucide-react';
import { exportToCsv, formatDate } from '../../lib/utils';
import { api } from '../../api';
import type { Customer, Vendor } from '../../types';
import { useBusinessConfig } from '../../lib/businessTypeConfig';
import { useTranslation } from '../../i18n';
import { tb } from '../../i18n/businessLabels';
import { useToast, AppModal } from '../../components/ui';
import { useDebounce } from '../../hooks/useDebounce';
import { useEscapeKey } from '../../lib/useEscapeKey';
import { phoneValidationError } from '../../../shared/phone';
import { canWriteAccess, type AccessLevel } from '../../lib/tabAccess';

export function CustomerMasterView({
  onBack,
  onRefresh,
  user,
  accessLevel = 'full',
}: {
  onBack: () => void;
  onRefresh: () => void;
  user?: { role?: string; vendorId?: string } | null;
  accessLevel?: AccessLevel;
}) {
  const canWrite = canWriteAccess(accessLevel);
  const { toast } = useToast();
  const { t } = useTranslation();
  const cfg = useBusinessConfig();
  const linkedPartyLabel = tb(cfg.labels.vendors, t).replace(/s$/i, ''); // Vendor | Customer | Client
  const vendorId = user?.role === 'Vendor' ? user?.vendorId : undefined;
  const [list, setList] = useState<Customer[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);
  const [purchasesModal, setPurchasesModal] = useState<{
    customer: Customer;
    purchases: { productName: string; vendorName: string; barcode: string; purchaseDate: string }[];
  } | null>(null);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    address: '',
    vendorId: '' as string | '',
    creditLimit: '',
    creditPeriodDays: '',
  });
  const [submitting, setSubmitting] = useState(false);

  useEscapeKey(() => {
    if (purchasesModal) {
      setPurchasesModal(null);
      return true;
    }
    if (deleteTarget) {
      setDeleteTarget(null);
      return true;
    }
    if (modalOpen) {
      setModalOpen(false);
      return true;
    }
    return false;
  });

  useEffect(() => {
    api.vendors
      .list()
      .then(setVendors)
      .catch(() => []);
  }, []);

  const openPurchases = (c: Customer) => {
    api.customers
      .purchases(c.id)
      .then(purchases => {
        setPurchasesModal({ customer: c, purchases });
      })
      .catch(() => setPurchasesModal({ customer: c, purchases: [] }));
  };

  const load = () => {
    api.customers
      .list(debouncedSearch || undefined, vendorId)
      .then(setList)
      .catch((err: unknown) => {
        setList([]);
        // Avoid looking like clients were deleted when local DB/API briefly fails (offline Cap).
        toast(err instanceof Error ? err.message : `Failed to load ${t('masters.customers').toLowerCase()}`, 'error');
      })
      .finally(() => setLoading(false));
    onRefresh();
  };
  useEffect(() => {
    setLoading(true);
    load();
  }, [debouncedSearch, vendorId]);

  const openAdd = () => {
    if (!canWrite) return;
    setEditing(null);
    setForm({
      name: '',
      phone: '',
      email: '',
      address: '',
      vendorId: vendorId ?? '',
      creditLimit: '',
      creditPeriodDays: '',
    });
    setModalOpen(true);
  };
  const openEdit = (c: Customer) => {
    if (!canWrite) return;
    setEditing(c);
    setForm({
      name: c.name,
      phone: c.phone ?? '',
      email: c.email ?? '',
      address: c.address ?? '',
      vendorId: c.vendorId ?? '',
      creditLimit: c.creditLimit != null ? String(c.creditLimit) : '',
      creditPeriodDays: c.creditPeriodDays != null ? String(c.creditPeriodDays) : '',
    });
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite || submitting) return;
    const phoneErr = phoneValidationError(form.phone);
    if (phoneErr) {
      toast(phoneErr, 'error');
      return;
    }
    setSubmitting(true);
    const { vendorId: formVendorId, creditLimit, creditPeriodDays, ...rest } = form;
    const payload = {
      ...rest,
      phone: form.phone.trim() || undefined,
      vendorId: formVendorId || null,
      creditLimit: creditLimit.trim() === '' ? null : Number(creditLimit),
      creditPeriodDays: creditPeriodDays.trim() === '' ? null : Number(creditPeriodDays),
    };
    (editing ? api.customers.update(editing.id, payload) : api.customers.create(payload))
      .then(() => {
        setModalOpen(false);
        load();
      })
      .catch(err => toast(err.message, 'error'))
      .finally(() => setSubmitting(false));
  };

  const handleDelete = () => {
    if (!canWrite || !deleteTarget) return;
    api.customers
      .delete(deleteTarget.id)
      .then(() => {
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
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <Directory
        title="Customers"
        subtitle="Contact details, linked parties and customer purchase history."
        search={search}
        onSearch={setSearch}
        onBack={onBack}
        loading={loading}
        emptyTitle={search ? 'No matching customers' : 'No customers yet'}
        tools={
          <>
            <button
              type="button"
              disabled={!list.length}
              onClick={() =>
                list.length &&
                exportToCsv(
                  list.map(c => ({
                    id: c.id,
                    name: c.name,
                    phone: c.phone ?? '',
                    email: c.email ?? '',
                    address: c.address ?? '',
                    vendorId: c.vendorId ?? '',
                  })),
                  'customers',
                )
              }
            >
              <Download size={16} />
              Export CSV
            </button>
            {!vendorId && canWrite && (
              <button type="button" className="business-primary" onClick={openAdd}>
                <Plus size={16} />
                Add Customer
              </button>
            )}
          </>
        }
        columns={[
          { key: 'phone', label: 'Phone' },
          { key: 'email', label: 'Email' },
          ...(!vendorId ? [{ key: 'relationship', label: linkedPartyLabel }] : []),
          { key: 'address', label: 'Address' },
        ]}
        rows={list.map(c => ({
          id: c.id,
          name: c.name,
          fields: {
            phone: c.phone || '—',
            email: c.email || '—',
            address: c.address || '—',
            relationship: c.vendorId
              ? (vendors.find(v => v.id === c.vendorId)?.name ?? c.vendorId)
              : cfg.type === 'service'
                ? 'None'
                : 'Direct',
          },
          actions: [
            { label: 'View purchases', icon: ShoppingBag, onClick: () => openPurchases(c) },
            ...(canWrite
              ? [
                  { label: 'Edit', icon: Pencil, onClick: () => openEdit(c) },
                  { label: 'Delete', icon: Trash2, danger: true, onClick: () => setDeleteTarget(c) },
                ]
              : []),
          ],
        }))}
      />
      <AnimatePresence>
        {modalOpen && (
          <PartyEditorDialog
            title={editing ? 'Edit Customer' : 'Add Customer'}
            values={form}
            saving={submitting}
            onChange={patch => setForm(current => ({ ...current, ...patch }))}
            onSubmit={handleSubmit}
            onClose={() => setModalOpen(false)}
            relationship={
              !vendorId ? (
                <div className="business-field">
                  <label htmlFor="customer-linked-party">{linkedPartyLabel}</label>
                  <select
                    id="customer-linked-party"
                    value={form.vendorId}
                    onChange={e => setForm({ ...form, vendorId: e.target.value })}
                  >
                    <option value="">{cfg.type === 'service' ? 'None' : 'Direct (Factory Purchase)'}</option>
                    {vendors.map(v => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : undefined
            }
          />
        )}
        {deleteTarget && (
          <ConfirmDialog
            title="Delete customer?"
            message={`Delete ${deleteTarget.name}? This cannot be undone.`}
            confirmLabel="Delete"
            onConfirm={handleDelete}
            onCancel={() => setDeleteTarget(null)}
          />
        )}
        {purchasesModal && (
          <AppModal
            title={`Products bought by ${purchasesModal.customer.name}`}
            subtitle="Products purchased and the vendor they bought from"
            size="xl"
            zIndex={100}
            onClose={() => setPurchasesModal(null)}
          >
            <div className="max-h-[60vh] overflow-y-auto overflow-x-auto min-h-0">
              {purchasesModal.purchases.length === 0 ? (
                <p className="p-6 text-gray-500 text-center">
                  No purchases recorded yet. Sales are matched by customer phone.
                </p>
              ) : (
                <table className="w-full text-left">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr className="text-xs font-bold text-gray-400 uppercase">
                      <th className="px-3 py-2 sm:px-6 sm:py-3">Product</th>
                      <th className="px-3 py-2 sm:px-6 sm:py-3">{linkedPartyLabel}</th>
                      <th className="px-3 py-2 sm:px-6 sm:py-3">Barcode</th>
                      <th className="px-3 py-2 sm:px-6 sm:py-3">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {purchasesModal.purchases.map((p, i) => (
                      <tr key={i}>
                        <td className="px-3 py-2 sm:px-6 sm:py-3 font-medium">{p.productName}</td>
                        <td className="px-3 py-2 sm:px-6 sm:py-3 text-sm text-purple-600">{p.vendorName}</td>
                        <td className="px-3 py-2 sm:px-6 sm:py-3 text-sm font-mono text-gray-600">{p.barcode}</td>
                        <td className="px-3 py-2 sm:px-6 sm:py-3 text-sm text-gray-600">
                          {formatDate(p.purchaseDate)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </AppModal>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
