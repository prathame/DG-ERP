import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { WebRecordDirectory } from '../../../apps/web/features/masters/WebRecordDirectory';
import { DesktopRecordDirectory } from '../../../apps/desktop/src/features/masters/DesktopRecordDirectory';
import { MobileRecordDirectory } from '../../../apps/mobile/src/features/masters/MobileRecordDirectory';
import { isMobileAppShell, isElectronAppShell } from '../../lib/mobileAppShell';
import { RecordEditorDialog } from './components/RecordEditorDialog';
import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, Pencil, Trash2, Download, Upload, IndianRupee } from 'lucide-react';
import { exportToCsv, shareViaWhatsApp } from '../../lib/utils';
import { api, fetchApi } from '../../api';
import { useToast, LoadingSpinner } from '../../components/ui';
import { CsvImport } from '../../components/ui/CsvImport';
import { useDebounce } from '../../hooks/useDebounce';
import { useConfirm } from '../../hooks/useConfirm';
import { useEscapeKey } from '../../lib/useEscapeKey';
import { canWriteAccess, type AccessLevel } from '../../lib/tabAccess';

type Staff = {
  id: string;
  name: string;
  phone?: string;
  role?: string;
  address?: string;
  salary: number;
  joiningDate?: string;
  status: string;
  totalPaid: number;
  totalAdvance: number;
  totalRepaid: number;
  advanceBalance: number;
  paymentCount: number;
  lastPayment?: string;
};
type Payment = {
  id: string;
  staffName: string;
  amount: number;
  paymentDate: string;
  paymentType: string;
  paymentMethod: string;
  referenceNumber?: string;
  notes?: string;
};

export function StaffMasterView({
  onBack,
  onRefresh,
  initialStaffId,
  initialStaffName,
  accessLevel = 'full',
}: {
  onBack: () => void;
  onRefresh: () => void;
  /** Open this staff’s payment detail immediately (e.g. Masters hub row tap). */
  initialStaffId?: string;
  /** Same as initialStaffId but match by name (global search). */
  initialStaffName?: string;
  accessLevel?: AccessLevel;
}) {
  const canWrite = canWriteAccess(accessLevel);
  const { toast } = useToast();
  const { confirm, ConfirmRenderer } = useConfirm();
  const [list, setList] = useState<Staff[]>([]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [loading, setLoading] = useState(true);
  const [addStaffOpen, setAddStaffOpen] = useState(false);
  const [staffSaving, setStaffSaving] = useState(false);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [editing, setEditing] = useState<Staff | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Staff | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', role: '', address: '', salary: '', joiningDate: '' });
  const [selected, setSelected] = useState<Staff | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [paySaving, setPaySaving] = useState(false);
  const [paymentSearch, setPaymentSearch] = useState('');
  const paymentRequest = useRef(0);
  useEffect(
    () => () => {
      paymentRequest.current += 1;
    },
    [],
  );
  const [focusedInitial, setFocusedInitial] = useState(false);
  const [payForm, setPayForm] = useState({
    amount: '',
    paymentType: 'salary',
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'Cash',
    referenceNumber: '',
    notes: '',
  });

  const load = () => {
    api.staff
      .list(debouncedSearch || undefined)
      .then(rows => setList(Array.isArray(rows) ? rows : []))
      .catch(() => setList([]))
      .finally(() => setLoading(false));
  };
  useEffect(load, [debouncedSearch]);

  const selectStaff = (s: Staff) => {
    const request = ++paymentRequest.current;
    setSelected(s);
    setPayments([]);
    setPaymentsLoading(true);
    api.payroll
      .list({ staffName: s.name })
      .then(rows => {
        if (request === paymentRequest.current) setPayments(Array.isArray(rows) ? (rows as Payment[]) : []);
      })
      .catch(() => {
        if (request === paymentRequest.current) setPayments([]);
      })
      .finally(() => {
        if (request === paymentRequest.current) setPaymentsLoading(false);
      });
  };

  // Masters hub → Staff row: jump straight into that person’s payments
  useEffect(() => {
    if (focusedInitial || loading) return;
    if (!initialStaffId && !initialStaffName) return;
    const s = initialStaffId
      ? list.find(x => x.id === initialStaffId)
      : list.find(x => x.name.toLowerCase() === initialStaffName!.toLowerCase());
    if (s) {
      selectStaff(s);
      setFocusedInitial(true);
    } else {
      // Name/id not in list — stop spinner and show Staff manage list
      setFocusedInitial(true);
    }
  }, [initialStaffId, initialStaffName, list, loading, focusedInitial]);

  /** Hub Staff row deep-link — Back must leave manage, not reveal the full Staff list. */
  const fromHubRow = Boolean(initialStaffId || initialStaffName);

  const backFromDetail = () => {
    if (paySaving) return;
    paymentRequest.current += 1;
    setPaymentSearch('');
    if (fromHubRow) {
      onBack();
      return;
    }
    setSelected(null);
    setPayments([]);
    setPayModalOpen(false);
  };

  // Cap/PWA back: pay/modals → staff detail → staff list (or hub when deep-linked).
  useEscapeKey(() => {
    if (payModalOpen) {
      setPayModalOpen(false);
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
    if (addStaffOpen || editing) {
      setAddStaffOpen(false);
      setEditing(null);
      return true;
    }
    if (selected) {
      backFromDetail();
      return true;
    }
    return false;
  });

  const openPayModal = () => {
    if (!canWrite || !selected || paySaving) return;
    setPayForm({
      amount: selected.salary ? String(selected.salary) : '',
      paymentType: 'salary',
      paymentDate: new Date().toISOString().slice(0, 10),
      paymentMethod: 'Cash',
      referenceNumber: '',
      notes: '',
    });
    setPayModalOpen(true);
  };

  const openAdd = () => {
    if (!canWrite) return;
    setEditing(null);
    setForm({ name: '', phone: '', role: '', address: '', salary: '', joiningDate: '' });
    setAddStaffOpen(true);
  };
  const openEdit = (s: Staff) => {
    if (!canWrite) return;
    setEditing(s);
    setForm({
      name: s.name,
      phone: s.phone || '',
      role: s.role || '',
      address: s.address || '',
      salary: s.salary ? String(s.salary) : '',
      joiningDate: s.joiningDate ? s.joiningDate.slice(0, 10) : '',
    });
    setAddStaffOpen(true);
  };

  const handleSaveStaff = async () => {
    if (!canWrite || staffSaving) return;
    if (!form.name.trim()) {
      toast('Name is required', 'error');
      return;
    }
    if (form.phone && !/^\d{10}$/.test(form.phone.replace(/\s/g, ''))) {
      toast('Phone must be 10 digits', 'error');
      return;
    }
    setStaffSaving(true);
    try {
      if (editing) {
        await api.staff.update(editing.id, {
          name: form.name,
          phone: form.phone,
          role: form.role,
          address: form.address,
          salary: form.salary ? Number(form.salary) : undefined,
        });
        toast('Staff updated', 'success');
      } else {
        await api.staff.create({
          name: form.name,
          phone: form.phone || undefined,
          role: form.role || undefined,
          address: form.address || undefined,
          salary: form.salary ? Number(form.salary) : undefined,
          joiningDate: form.joiningDate || undefined,
        });
        toast(`${form.name} added`, 'success');
      }
      setAddStaffOpen(false);
      load();
      onRefresh();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setStaffSaving(false);
    }
  };

  const handlePay = async () => {
    if (!canWrite || !selected || paySaving) return;
    if (!payForm.amount || Number(payForm.amount) <= 0) {
      toast('Enter valid amount', 'error');
      return;
    }
    setPaySaving(true);
    try {
      const amt = Number(payForm.amount);
      const typeLabel: Record<string, string> = {
        salary: 'Salary',
        advance: 'Advance',
        advance_repay: 'Advance Repayment',
        bonus: 'Bonus',
        deduction: 'Deduction',
      };
      await api.payroll.create({
        staffName: selected.name,
        amount: amt,
        paymentDate: payForm.paymentDate,
        paymentType: payForm.paymentType,
        paymentMethod: payForm.paymentMethod,
        referenceNumber: payForm.referenceNumber || undefined,
        notes: payForm.notes || undefined,
      });
      toast(`${typeLabel[payForm.paymentType]}: ₹${amt.toLocaleString('en-IN')} — ${selected.name}`, 'success');
      setPayModalOpen(false);
      if (selected.phone && ['salary', 'bonus', 'advance'].includes(payForm.paymentType)) {
        const msg = `Hi ${selected.name},\n\n${typeLabel[payForm.paymentType]} of ₹${amt.toLocaleString('en-IN')} has been made on ${payForm.paymentDate} via ${payForm.paymentMethod}.${payForm.notes ? `\nNote: ${payForm.notes}` : ''}\n\nThank you!`;
        if (
          await confirm({
            title: 'Send WhatsApp',
            message: `Send payment notification to ${selected.name}?`,
            confirmLabel: 'Send',
            variant: 'info',
          })
        )
          shareViaWhatsApp(selected.phone, msg);
      }
      setPayForm({
        amount: '',
        paymentType: 'salary',
        paymentDate: new Date().toISOString().slice(0, 10),
        paymentMethod: 'Cash',
        referenceNumber: '',
        notes: '',
      });
      const refreshed = await api.staff.list();
      const next = Array.isArray(refreshed) ? refreshed : [];
      setList(next);
      const updated = next.find(s => s.id === selected.id);
      if (updated) selectStaff(updated);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setPaySaving(false);
    }
  };

  const handleDelete = async () => {
    if (!canWrite || !deleteTarget) return;
    try {
      await api.staff.delete(deleteTarget.id);
      toast('Staff removed', 'success');
      setDeleteTarget(null);
      if (selected?.id === deleteTarget.id) setSelected(null);
      load();
      onRefresh();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  const fmtDate = (d?: string) =>
    d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

  const typeLabel: Record<string, string> = {
    salary: 'Salary',
    advance: 'Advance',
    advance_repay: 'Repaid',
    bonus: 'Bonus',
    deduction: 'Deduction',
  };
  const Directory = isMobileAppShell()
    ? MobileRecordDirectory
    : isElectronAppShell()
      ? DesktopRecordDirectory
      : WebRecordDirectory;

  // Hub deep-link: wait until the named staff is selected (avoid list flash)
  if ((initialStaffId || initialStaffName) && !focusedInitial && !selected) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="py-16 text-center">
        <LoadingSpinner />
      </motion.div>
    );
  }

  // ── Payment detail (hub deep-link → hub Staff tab; manage list → staff list) ──
  if (selected) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4 pb-8">
        <Directory
          title={selected.name}
          backLabel="Back to staff"
          searchLabel="Search payments"
          searchPlaceholder="Type, date, amount or reference…"
          subtitle="Salary, advances and payment history."
          onBack={backFromDetail}
          search={paymentSearch}
          onSearch={setPaymentSearch}
          loading={paymentsLoading}
          emptyTitle="No matching payments"
          filters={
            <dl className="business-sheet record-summary">
              <div>
                <dt>Role / phone</dt>
                <dd>
                  {selected.role || 'Staff'}
                  {selected.phone ? ` · ${selected.phone}` : ''}
                </dd>
              </div>
              <div>
                <dt>Monthly salary</dt>
                <dd>₹{(selected.salary || 0).toLocaleString('en-IN')}</dd>
              </div>
              <div>
                <dt>Total paid</dt>
                <dd>₹{(selected.totalPaid || 0).toLocaleString('en-IN')}</dd>
              </div>
              <div>
                <dt>Advance balance</dt>
                <dd>₹{(selected.advanceBalance || 0).toLocaleString('en-IN')}</dd>
              </div>
              <div>
                <dt>Payments</dt>
                <dd>{selected.paymentCount}</dd>
              </div>
            </dl>
          }
          columns={[
            { key: 'date', label: 'Date' },
            { key: 'amount', label: 'Amount' },
            { key: 'method', label: 'Method' },
            { key: 'reference', label: 'Reference / UTR' },
            { key: 'notes', label: 'Notes' },
          ]}
          rows={payments
            .filter(p =>
              [
                typeLabel[p.paymentType] || p.paymentType,
                p.paymentDate,
                p.paymentMethod,
                p.referenceNumber,
                p.notes,
                String(p.amount),
              ]
                .join(' ')
                .toLowerCase()
                .includes(paymentSearch.trim().toLowerCase()),
            )
            .map(p => ({
              id: p.id,
              name: typeLabel[p.paymentType] || p.paymentType,
              summary: fmtDate(p.paymentDate),
              fields: {
                date: fmtDate(p.paymentDate),
                amount: `₹${p.amount.toLocaleString('en-IN')}`,
                method: p.paymentMethod,
                reference: p.referenceNumber || '—',
                notes: p.notes || '—',
              },
              actions: canWrite
                ? [
                    {
                      label: 'Delete payment',
                      icon: Trash2,
                      danger: true,
                      onClick: async () => {
                        if (!canWrite || !(await confirm({ message: 'Delete this payment? This cannot be undone.' })))
                          return;
                        try {
                          await api.payroll.delete(p.id);
                          toast('Deleted', 'success');
                          load();
                          selectStaff(selected);
                        } catch (e) {
                          toast((e as Error).message, 'error');
                        }
                      },
                    },
                  ]
                : [],
            }))}
          note={
            paymentsLoading
              ? undefined
              : `History total: ₹${payments.reduce((sum, p) => sum + p.amount, 0).toLocaleString('en-IN')}`
          }
          tools={
            canWrite && (
              <button type="button" className="business-primary" onClick={openPayModal} disabled={paySaving}>
                <Plus size={16} />
                Add payment
              </button>
            )
          }
        />
        <AnimatePresence>
          {payModalOpen && (
            <RecordEditorDialog
              title={`Pay ${selected.name}`}
              subtitle="Record a salary, advance, repayment, bonus or deduction."
              saving={paySaving}
              values={payForm}
              onClose={() => setPayModalOpen(false)}
              onSubmit={event => {
                event.preventDefault();
                void handlePay();
              }}
              onChange={(key, value) =>
                setPayForm(current => {
                  let amount = current.amount;
                  if (key === 'paymentType' && value === 'salary' && selected.salary) amount = String(selected.salary);
                  if (key === 'paymentType' && value === 'advance_repay' && selected.advanceBalance > 0)
                    amount = String(selected.advanceBalance);
                  return { ...current, amount, [key]: value };
                })
              }
              fields={[
                {
                  key: 'paymentType',
                  label: 'Payment type',
                  options: [
                    { value: 'salary', label: 'Salary' },
                    { value: 'advance', label: 'Advance (given to staff)' },
                    { value: 'advance_repay', label: 'Advance repayment (staff pays back)' },
                    { value: 'bonus', label: 'Bonus' },
                    { value: 'deduction', label: 'Deduction (cut from salary)' },
                  ],
                },
                { key: 'amount', label: 'Amount (₹)', type: 'number', min: 0.01, step: 'any', required: true },
                { key: 'paymentDate', label: 'Date', type: 'date' },
                {
                  key: 'paymentMethod',
                  label: 'Method',
                  options: ['Cash', 'Bank Transfer', 'UPI', 'Cheque'].map(method => ({ value: method, label: method })),
                },
                { key: 'referenceNumber', label: 'Reference / UTR' },
                { key: 'notes', label: 'Notes' },
              ]}
            />
          )}
        </AnimatePresence>
        {ConfirmRenderer}
      </motion.div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <Directory
        title="Staff"
        subtitle="Your team, salary details and payment history."
        search={search}
        onSearch={setSearch}
        onBack={onBack}
        loading={loading}
        emptyTitle="No staff found"
        columns={[
          { key: 'role', label: 'Role' },
          { key: 'phone', label: 'Phone' },
          { key: 'salary', label: 'Monthly salary' },
          { key: 'paid', label: 'Total paid' },
          { key: 'advance', label: 'Advance balance' },
          { key: 'payments', label: 'Payments' },
        ]}
        rows={list.map(s => ({
          id: s.id,
          name: s.name,
          summary: s.role,
          fields: {
            role: s.role || '—',
            phone: s.phone || '—',
            salary: `₹${Number(s.salary || 0).toLocaleString('en-IN')}`,
            paid: `₹${Number(s.totalPaid || 0).toLocaleString('en-IN')}`,
            advance: `₹${Number(s.advanceBalance || 0).toLocaleString('en-IN')}`,
            payments: s.paymentCount,
          },
          actions: [
            { label: 'Payments', icon: IndianRupee, onClick: () => selectStaff(s) },
            ...(canWrite
              ? [
                  { label: 'Edit', icon: Pencil, onClick: () => openEdit(s) },
                  { label: 'Remove', icon: Trash2, danger: true, onClick: () => setDeleteTarget(s) },
                ]
              : []),
          ],
        }))}
        tools={
          <>
            <button
              type="button"
              disabled={!list.length}
              onClick={() =>
                exportToCsv(
                  list.map(s => ({
                    Name: s.name,
                    Phone: s.phone || '',
                    Role: s.role || '',
                    Salary: s.salary,
                    'Total Paid': s.totalPaid,
                    Payments: s.paymentCount,
                  })),
                  'staff',
                )
              }
            >
              <Download size={16} />
              Export CSV
            </button>
            {canWrite && (
              <>
                <button type="button" onClick={() => setCsvImportOpen(true)}>
                  <Upload size={16} />
                  Import CSV
                </button>
                <button type="button" className="business-primary" onClick={openAdd}>
                  <Plus size={16} />
                  Add staff
                </button>
              </>
            )}
          </>
        }
      />
      <AnimatePresence>
        {addStaffOpen && (
          <RecordEditorDialog
            title={editing ? 'Edit staff member' : 'Add staff member'}
            subtitle="Contact details and monthly salary for your team."
            values={form}
            saving={staffSaving}
            onChange={(key, value) => setForm(current => ({ ...current, [key]: value }))}
            onSubmit={event => {
              event.preventDefault();
              void handleSaveStaff();
            }}
            onClose={() => {
              setAddStaffOpen(false);
              setEditing(null);
            }}
            fields={[
              { key: 'name', label: 'Name', required: true },
              { key: 'phone', label: 'Phone', type: 'tel' },
              { key: 'role', label: 'Role' },
              { key: 'address', label: 'Address' },
              { key: 'salary', label: 'Monthly salary (₹)', type: 'number', min: 0, step: 'any' },
              {
                key: 'joiningDate',
                label: editing ? 'Joining date (read only)' : 'Joining date',
                type: 'date',
                readOnly: !!editing,
              },
            ]}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {deleteTarget && (
          <ConfirmDialog
            title={`Remove ${deleteTarget.name}?`}
            message="Payment history will be preserved."
            confirmLabel="Remove"
            onConfirm={handleDelete}
            onCancel={() => setDeleteTarget(null)}
          />
        )}
      </AnimatePresence>
      {csvImportOpen && (
        <CsvImport
          templateName="staff"
          itemLabel="staff members"
          columns={[
            { key: 'name', label: 'Name', required: true },
            { key: 'phone', label: 'Phone' },
            { key: 'role', label: 'Role' },
            { key: 'address', label: 'Address' },
            { key: 'salary', label: 'Monthly Salary' },
            { key: 'joiningDate', label: 'Joining Date' },
          ]}
          onClose={() => setCsvImportOpen(false)}
          onImport={async rows => {
            try {
              const items = rows.map(r => ({
                name: r.name,
                phone: r.phone || undefined,
                role: r.role || undefined,
                address: r.address || undefined,
                salary: r.salary ? Number(r.salary) : undefined,
                joiningDate: r.joiningDate || undefined,
              }));
              const result = await fetchApi<{ success: number; errors: string[] }>('/staff/batch', {
                method: 'POST',
                body: JSON.stringify({ items }),
              });
              load();
              return { success: result.success, errors: result.errors };
            } catch (err) {
              return {
                success: 0,
                errors: [err instanceof Error ? err.message : 'Import failed — no staff were added'],
              };
            }
          }}
        />
      )}
      {ConfirmRenderer}
    </motion.div>
  );
}
