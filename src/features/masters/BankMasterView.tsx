import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { WebRecordDirectory } from '../../../apps/web/features/masters/WebRecordDirectory';
import { DesktopRecordDirectory } from '../../../apps/desktop/src/features/masters/DesktopRecordDirectory';
import { MobileRecordDirectory } from '../../../apps/mobile/src/features/masters/MobileRecordDirectory';
import { isMobileAppShell, isElectronAppShell } from '../../lib/mobileAppShell';
import { RecordEditorDialog } from './components/RecordEditorDialog';
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, Pencil, Trash2, Download, Upload } from 'lucide-react';
import { exportToCsv } from '../../lib/utils';
import { api, fetchApi } from '../../api';
import type { Bank } from '../../types';
import { useToast } from '../../components/ui';
import { CsvImport } from '../../components/ui/CsvImport';
import { useDebounce } from '../../hooks/useDebounce';
import { canWriteAccess, type AccessLevel } from '../../lib/tabAccess';

export function BankMasterView({
  onBack,
  onRefresh,
  accessLevel = 'full',
}: {
  onBack: () => void;
  onRefresh: () => void;
  accessLevel?: AccessLevel;
}) {
  const canWrite = canWriteAccess(accessLevel);
  const { toast } = useToast();
  const [list, setList] = useState<Bank[]>([]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Bank | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Bank | null>(null);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [form, setForm] = useState({ name: '', accountNumber: '', bankName: '', branch: '', ifscCode: '' });
  const [submitting, setSubmitting] = useState(false);

  const load = () => {
    api.banks
      .list(debouncedSearch || undefined)
      .then(rows => setList(Array.isArray(rows) ? rows : []))
      .catch(() => setList([]))
      .finally(() => setLoading(false));
    onRefresh();
  };
  useEffect(() => {
    setLoading(true);
    load();
  }, [debouncedSearch]);

  const openAdd = () => {
    if (!canWrite) return;
    setEditing(null);
    setForm({ name: '', accountNumber: '', bankName: '', branch: '', ifscCode: '' });
    setModalOpen(true);
  };
  const openEdit = (b: Bank) => {
    if (!canWrite) return;
    setEditing(b);
    setForm({
      name: b.name,
      accountNumber: b.accountNumber ?? '',
      bankName: b.bankName ?? '',
      branch: b.branch ?? '',
      ifscCode: b.ifscCode ?? '',
    });
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite || submitting) return;
    setSubmitting(true);
    (editing ? api.banks.update(editing.id, form) : api.banks.create(form))
      .then(() => {
        setModalOpen(false);
        load();
      })
      .catch(err => toast(err.message, 'error'))
      .finally(() => setSubmitting(false));
  };

  const handleDelete = () => {
    if (!canWrite || !deleteTarget) return;
    api.banks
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
        title="Bank accounts"
        subtitle="Account details for payments and reconciliation."
        search={search}
        onSearch={setSearch}
        onBack={onBack}
        loading={loading}
        emptyTitle="No bank accounts found"
        columns={[
          { key: 'accountNumber', label: 'Account number' },
          { key: 'bankName', label: 'Bank' },
          { key: 'branch', label: 'Branch' },
          { key: 'ifscCode', label: 'IFSC' },
        ]}
        rows={list.map(b => ({
          id: b.id,
          name: b.name,
          summary: b.bankName,
          fields: {
            accountNumber: b.accountNumber || '—',
            bankName: b.bankName || '—',
            branch: b.branch || '—',
            ifscCode: b.ifscCode || '—',
          },
          actions: canWrite
            ? [
                { label: 'Edit', icon: Pencil, onClick: () => openEdit(b) },
                { label: 'Delete', icon: Trash2, danger: true, onClick: () => setDeleteTarget(b) },
              ]
            : [],
        }))}
        tools={
          <>
            <button
              type="button"
              disabled={!list.length}
              onClick={() =>
                list.length &&
                exportToCsv(
                  list.map(b => ({
                    id: b.id,
                    name: b.name,
                    accountNumber: b.accountNumber ?? '',
                    bankName: b.bankName ?? '',
                    branch: b.branch ?? '',
                    ifscCode: b.ifscCode ?? '',
                  })),
                  'banks',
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
                  Add bank
                </button>
              </>
            )}
          </>
        }
      />
      <AnimatePresence>
        {modalOpen && (
          <RecordEditorDialog
            title={editing ? 'Edit bank account' : 'Add bank account'}
            subtitle="Keep account numbers and bank details together."
            values={form}
            saving={submitting}
            onChange={(key, value) => setForm(current => ({ ...current, [key]: value }))}
            onSubmit={handleSubmit}
            onClose={() => setModalOpen(false)}
            fields={[
              { key: 'name', label: 'Account name', required: true },
              { key: 'accountNumber', label: 'Account number' },
              { key: 'bankName', label: 'Bank name' },
              { key: 'branch', label: 'Branch' },
              { key: 'ifscCode', label: 'IFSC code' },
            ]}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {deleteTarget && (
          <ConfirmDialog
            title={`Delete ${deleteTarget.name}?`}
            message="This cannot be undone."
            confirmLabel="Delete"
            onConfirm={handleDelete}
            onCancel={() => setDeleteTarget(null)}
          />
        )}
      </AnimatePresence>
      {csvImportOpen && (
        <CsvImport
          itemLabel="banks"
          templateName="banks"
          columns={[
            { key: 'name', label: 'Account Name', required: true },
            { key: 'accountNumber', label: 'Account Number' },
            { key: 'bankName', label: 'Bank Name' },
            { key: 'branch', label: 'Branch' },
            { key: 'ifscCode', label: 'IFSC Code' },
          ]}
          onClose={() => {
            setCsvImportOpen(false);
            load();
          }}
          onImport={async rows => {
            try {
              const items = rows.map(r => ({
                name: r.name,
                accountNumber: r.accountNumber || undefined,
                bankName: r.bankName || undefined,
                branch: r.branch || undefined,
                ifscCode: r.ifscCode || undefined,
              }));
              const result = await fetchApi<{ success: number; errors: string[] }>('/banks/batch', {
                method: 'POST',
                body: JSON.stringify({ items }),
              });
              return { success: result.success, errors: result.errors };
            } catch (err) {
              return {
                success: 0,
                errors: [err instanceof Error ? err.message : 'Import failed — no banks were added'],
              };
            }
          }}
        />
      )}
    </motion.div>
  );
}
