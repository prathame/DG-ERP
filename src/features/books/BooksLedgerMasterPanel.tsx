import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { fetchApi } from '../../api';
import { AppModal, LoadingSpinner, useToast } from '../../components/ui';
import { RecordEditorDialog } from '../masters/components/RecordEditorDialog';
import { ReportLedger } from '../../../packages/design/reports';

type Tab = 'ledgers' | 'groups';

interface GroupRow {
  id: string;
  name: string;
  nature?: string | null;
  parentId?: string | null;
  parentName?: string | null;
  groupCode?: string | null;
  ledgerCount: number;
}

interface LedgerRow {
  id: string;
  name: string;
  groupId?: string | null;
  groupName?: string | null;
  nature?: string | null;
  ledgerType?: string | null;
  gstin?: string | null;
  openingBalance: number;
  openingSide?: string | null;
  isSystem?: boolean;
  contactPerson?: string | null;
  city?: string | null;
  state?: string | null;
  mobile?: string | null;
}

const NATURES = [
  { value: 'A', label: 'Asset' },
  { value: 'L', label: 'Liability' },
  { value: 'I', label: 'Income' },
  { value: 'E', label: 'Expense' },
  { value: 'B', label: 'Balance sheet' },
];

const LEDGER_TYPES = [
  { value: '', label: '—' },
  { value: 'CS', label: 'Cash (CS)' },
  { value: 'BK', label: 'Bank (BK)' },
  { value: 'PR', label: 'Party (PR)' },
  { value: 'IN', label: 'Income (IN)' },
  { value: 'EX', label: 'Expense (EX)' },
  { value: 'LI', label: 'Liability (LI)' },
  { value: 'GL', label: 'General (GL)' },
];

function money(n: number) {
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

function openingLabel(l: LedgerRow) {
  const amt = money(Math.abs(l.openingBalance || 0));
  if (!l.openingBalance) return '—';
  const side = String(l.openingSide || '').toUpperCase();
  if (side === 'C' || side === 'CR') return `${amt} Cr`;
  if (side === 'D' || side === 'DR') return `${amt} Dr`;
  return l.openingBalance < 0 ? `${amt} Cr` : `${amt} Dr`;
}

const emptyLedgerForm = () => ({
  name: '',
  groupId: '',
  nature: 'A',
  ledgerType: 'PR',
  gstin: '',
  openingBalance: '',
  openingSide: 'D',
  contactPerson: '',
  city: '',
  state: '',
  mobile: '',
});

const emptyGroupForm = () => ({
  name: '',
  nature: 'A',
  parentId: '',
  groupCode: '',
});

/**
 * Chart of accounts master — groups, ledgers, opening balances (RealBooks Masters parity).
 */
export function BooksLedgerMasterPanel({
  search,
  onSearchChange,
  onOpenStatement,
  onChanged,
}: {
  search: string;
  onSearchChange: (v: string) => void;
  onOpenStatement: (ledger: { id: string; name: string }) => void;
  onChanged?: () => void;
}) {
  const { toast } = useToast();
  const [tab, setTab] = useState<Tab>('ledgers');
  const [ledgers, setLedgers] = useState<LedgerRow[]>([]);
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [ledgerModal, setLedgerModal] = useState<'create' | 'edit' | null>(null);
  const [editingLedger, setEditingLedger] = useState<LedgerRow | null>(null);
  const [ledgerForm, setLedgerForm] = useState(emptyLedgerForm);
  const [groupModal, setGroupModal] = useState<'create' | 'edit' | null>(null);
  const [editingGroup, setEditingGroup] = useState<GroupRow | null>(null);
  const [groupForm, setGroupForm] = useState(emptyGroupForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ kind: 'ledger' | 'group'; id: string; name: string } | null>(null);
  const requestVersion = React.useRef(0);
  const mutationPending = React.useRef(false);

  const load = useCallback(async () => {
    const version = ++requestVersion.current;
    setLoading(true);
    setError(null);
    try {
      const q = search ? `?search=${encodeURIComponent(search)}` : '';
      const [lRows, gRows] = await Promise.all([
        fetchApi<LedgerRow[]>(`/books/ledgers${q}`),
        fetchApi<GroupRow[]>('/books/groups'),
      ]);
      if (version !== requestVersion.current) return;
      setLedgers(Array.isArray(lRows) ? lRows : []);
      setGroups(Array.isArray(gRows) ? gRows : []);
    } catch (e) {
      if (version === requestVersion.current)
        setError(e instanceof Error ? e.message : 'Failed to load chart of accounts');
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void load();
    return () => {
      requestVersion.current += 1;
    };
  }, [load]);

  function openCreateLedger() {
    setEditingLedger(null);
    setLedgerForm(emptyLedgerForm());
    setLedgerModal('create');
  }

  function openEditLedger(l: LedgerRow, e: React.MouseEvent) {
    e.stopPropagation();
    setEditingLedger(l);
    setLedgerForm({
      name: l.name,
      groupId: l.groupId || '',
      nature: l.nature || 'A',
      ledgerType: l.ledgerType || '',
      gstin: l.gstin || '',
      openingBalance: l.openingBalance ? String(l.openingBalance) : '',
      openingSide: (l.openingSide || 'D').toUpperCase().startsWith('C') ? 'C' : 'D',
      contactPerson: l.contactPerson || '',
      city: l.city || '',
      state: l.state || '',
      mobile: l.mobile || '',
    });
    setLedgerModal('edit');
  }

  async function saveLedger() {
    if (mutationPending.current) return;
    if (!ledgerForm.name.trim()) {
      toast('Ledger name is required', 'error');
      return;
    }
    mutationPending.current = true;
    setSaving(true);
    try {
      const body = {
        name: ledgerForm.name.trim(),
        groupId: ledgerForm.groupId || null,
        nature: ledgerForm.nature || null,
        ledgerType: ledgerForm.ledgerType || null,
        gstin: ledgerForm.gstin.trim() || null,
        openingBalance: Number(ledgerForm.openingBalance) || 0,
        openingSide: ledgerForm.openingSide,
        contactPerson: ledgerForm.contactPerson.trim() || null,
        city: ledgerForm.city.trim() || null,
        state: ledgerForm.state.trim() || null,
        mobile: ledgerForm.mobile.trim() || null,
      };
      if (ledgerModal === 'edit' && editingLedger) {
        await fetchApi(`/books/ledgers/${editingLedger.id}`, { method: 'PUT', body: JSON.stringify(body) });
        toast('Ledger updated', 'success');
      } else {
        await fetchApi('/books/ledgers', { method: 'POST', body: JSON.stringify(body) });
        toast('Ledger created', 'success');
      }
      setLedgerModal(null);
      await load();
      onChanged?.();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Failed to save ledger', 'error');
    } finally {
      mutationPending.current = false;
      setSaving(false);
    }
  }

  function openCreateGroup() {
    setEditingGroup(null);
    setGroupForm(emptyGroupForm());
    setGroupModal('create');
  }

  function openEditGroup(g: GroupRow) {
    setEditingGroup(g);
    setGroupForm({
      name: g.name,
      nature: g.nature || 'A',
      parentId: g.parentId || '',
      groupCode: g.groupCode || '',
    });
    setGroupModal('edit');
  }

  async function saveGroup() {
    if (mutationPending.current) return;
    if (!groupForm.name.trim()) {
      toast('Group name is required', 'error');
      return;
    }
    mutationPending.current = true;
    setSaving(true);
    try {
      const body = {
        name: groupForm.name.trim(),
        nature: groupForm.nature || null,
        parentId: groupForm.parentId || null,
        groupCode: groupForm.groupCode.trim() || null,
      };
      if (groupModal === 'edit' && editingGroup) {
        await fetchApi(`/books/groups/${editingGroup.id}`, { method: 'PUT', body: JSON.stringify(body) });
        toast('Group updated', 'success');
      } else {
        await fetchApi('/books/groups', { method: 'POST', body: JSON.stringify(body) });
        toast('Group created', 'success');
      }
      setGroupModal(null);
      await load();
      onChanged?.();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Failed to save group', 'error');
    } finally {
      mutationPending.current = false;
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || mutationPending.current) return;
    if (deleteTarget.kind === 'ledger' && ledgers.some(ledger => ledger.id === deleteTarget.id && ledger.isSystem)) {
      toast('System ledgers cannot be deleted', 'error');
      return;
    }
    mutationPending.current = true;
    setSaving(true);
    try {
      await fetchApi(`/books/${deleteTarget.kind === 'ledger' ? 'ledgers' : 'groups'}/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      toast(`${deleteTarget.kind === 'ledger' ? 'Ledger' : 'Group'} deleted`, 'success');
      setDeleteTarget(null);
      await load();
      onChanged?.();
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Failed to delete record', 'error');
    } finally {
      mutationPending.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="report-body">
      <header className="business-sheet accounts-register-controls">
        <h3>Chart of accounts</h3>
        <p className="record-field-hint">
          Organise ledgers and groups, maintain opening balances, and open account statements.
        </p>
        <div className="business-actions">
          <button type="button" aria-pressed={tab === 'ledgers'} onClick={() => setTab('ledgers')}>
            Ledgers
          </button>
          <button type="button" aria-pressed={tab === 'groups'} onClick={() => setTab('groups')}>
            Groups
          </button>
          <button
            type="button"
            disabled={saving || loading}
            className="business-primary"
            onClick={tab === 'ledgers' ? openCreateLedger : openCreateGroup}
          >
            <Plus size={16} aria-hidden="true" />
            New {tab === 'ledgers' ? 'ledger' : 'group'}
          </button>
        </div>
        {tab === 'ledgers' && (
          <label className="business-field">
            <span>Search ledgers</span>
            <input
              type="search"
              value={search}
              onChange={event => onSearchChange(event.target.value)}
              placeholder="Search ledgers…"
            />
          </label>
        )}
      </header>
      {error && (
        <div className="business-sheet accounts-register-controls" role="alert">
          <p className="record-field-error">{error}</p>
          <div className="business-actions">
            <button type="button" onClick={() => void load()}>
              Retry loading
            </button>
          </div>
        </div>
      )}
      {loading ? (
        <div className="business-empty" role="status">
          <LoadingSpinner />
          <span>Loading chart of accounts…</span>
        </div>
      ) : (
        !error &&
        (tab === 'ledgers' ? (
          <ReportLedger
            title="Ledgers"
            summary={`${ledgers.length} ledgers`}
            empty={search ? 'No ledgers match your search.' : 'No ledgers yet — create one or import from Miracle.'}
            columns={[
              { key: 'name', label: 'Name' },
              { key: 'type', label: 'Type' },
              { key: 'group', label: 'Group' },
              { key: 'contact', label: 'Contact' },
              { key: 'opening', label: 'Opening', numeric: true },
              { key: 'actions', label: 'Actions' },
            ]}
            rows={ledgers.map(ledger => ({
              id: ledger.id,
              cells: {
                name: (
                  <div className="business-actions">
                    <button
                      type="button"
                      onClick={() => onOpenStatement({ id: ledger.id, name: ledger.name })}
                      aria-label={`Open statement for ${ledger.name}`}
                    >
                      {ledger.name}
                    </button>
                  </div>
                ),
                type: ledger.ledgerType || ledger.nature || '—',
                group: ledger.groupName || '—',
                contact: [ledger.contactPerson, ledger.city, ledger.state].filter(Boolean).join(', ') || '—',
                opening: openingLabel(ledger),
                actions: (
                  <div className="business-actions">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={event => openEditLedger(ledger, event)}
                      aria-label={`Edit ledger ${ledger.name}`}
                    >
                      <Pencil size={16} aria-hidden="true" />
                      Edit
                    </button>
                    {!ledger.isSystem && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setDeleteTarget({ kind: 'ledger', id: ledger.id, name: ledger.name })}
                        aria-label={`Delete ledger ${ledger.name}`}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                        Delete
                      </button>
                    )}
                  </div>
                ),
              },
            }))}
          />
        ) : (
          <ReportLedger
            title="Ledger groups"
            summary={`${groups.length} groups`}
            empty="No groups yet — create one to organise the chart of accounts."
            columns={[
              { key: 'name', label: 'Name' },
              { key: 'nature', label: 'Nature' },
              { key: 'parent', label: 'Parent' },
              { key: 'count', label: 'Ledgers', numeric: true },
              { key: 'actions', label: 'Actions' },
            ]}
            rows={groups.map(group => ({
              id: group.id,
              cells: {
                name: group.name,
                nature: group.nature || '—',
                parent: group.parentName || '—',
                count: group.ledgerCount,
                actions: (
                  <div className="business-actions">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => openEditGroup(group)}
                      aria-label={`Edit group ${group.name}`}
                    >
                      <Pencil size={16} aria-hidden="true" />
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setDeleteTarget({ kind: 'group', id: group.id, name: group.name })}
                      aria-label={`Delete group ${group.name}`}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                      Delete
                    </button>
                  </div>
                ),
              },
            }))}
          />
        ))
      )}
      {ledgerModal && (
        <RecordEditorDialog
          title={ledgerModal === 'edit' ? 'Edit ledger' : 'New ledger'}
          subtitle="Maintain account classification, opening balance and contact details."
          values={ledgerForm}
          saving={saving}
          onClose={() => setLedgerModal(null)}
          onChange={(key, value) => setLedgerForm(form => ({ ...form, [key]: value }))}
          onSubmit={event => {
            event.preventDefault();
            void saveLedger();
          }}
          fields={[
            { key: 'name', label: 'Name', required: true },
            {
              key: 'groupId',
              label: 'Group',
              options: [{ value: '', label: 'None' }, ...groups.map(group => ({ value: group.id, label: group.name }))],
            },
            { key: 'nature', label: 'Nature', options: NATURES },
            { key: 'ledgerType', label: 'Ledger type', options: LEDGER_TYPES },
            { key: 'gstin', label: 'GSTIN' },
            { key: 'openingBalance', label: 'Opening balance', type: 'number', step: 'any' },
            {
              key: 'openingSide',
              label: 'Opening side',
              options: [
                { value: 'D', label: 'Debit (Dr)' },
                { value: 'C', label: 'Credit (Cr)' },
              ],
            },
            { key: 'contactPerson', label: 'Contact person' },
            { key: 'mobile', label: 'Mobile' },
            { key: 'city', label: 'City' },
            { key: 'state', label: 'State' },
          ]}
        />
      )}
      {groupModal && (
        <RecordEditorDialog
          title={groupModal === 'edit' ? 'Edit group' : 'New group'}
          subtitle="Organise the chart of accounts by nature and parent group."
          values={groupForm}
          saving={saving}
          onClose={() => setGroupModal(null)}
          onChange={(key, value) => setGroupForm(form => ({ ...form, [key]: value }))}
          onSubmit={event => {
            event.preventDefault();
            void saveGroup();
          }}
          fields={[
            { key: 'name', label: 'Name', required: true },
            { key: 'nature', label: 'Nature', options: NATURES },
            {
              key: 'parentId',
              label: 'Parent group',
              options: [
                { value: '', label: 'None' },
                ...groups
                  .filter(group => group.id !== editingGroup?.id)
                  .map(group => ({ value: group.id, label: group.name })),
              ],
            },
            { key: 'groupCode', label: 'Group code' },
          ]}
        />
      )}
      {deleteTarget && (
        <AppModal
          title={`Delete ${deleteTarget.kind}`}
          size="sm"
          closeDisabled={saving}
          onClose={() => {
            if (!saving) setDeleteTarget(null);
          }}
          footer={
            <div className="business-actions">
              <button type="button" disabled={saving} onClick={() => setDeleteTarget(null)}>
                Cancel
              </button>
              <button type="button" disabled={saving} onClick={() => void confirmDelete()}>
                {saving ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          }
        >
          <p>Delete “{deleteTarget.name}”? This action cannot be undone.</p>
        </AppModal>
      )}
    </div>
  );
}
