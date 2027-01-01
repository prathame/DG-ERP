import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '../../api';
import { AppModal, useToast } from '../../components/ui';
import { isMobileAppShell, isElectronAppShell } from '../../lib/mobileAppShell';
import { ReportLayoutContext, ReportLedger, ReportMetrics } from '../../../packages/design/reports';
import { WebCashBookLayout } from '../../../apps/web/features/cashbook/WebCashBookLayout';
import { DesktopCashBookLayout } from '../../../apps/desktop/src/features/cashbook/DesktopCashBookLayout';
import { MobileCashBookLayout } from '../../../apps/mobile/src/features/cashbook/MobileCashBookLayout';

type Branch = { id: string; name: string };

type CashEntry = {
  id: string;
  category: string;
  description?: string | null;
  amount: number;
  expenseDate: string;
  paymentMethod: string;
  referenceNumber?: string | null;
  notes?: string | null;
  direction?: 'in' | 'out';
  branchId?: string | null;
  createdByName?: string | null;
};

type Summary = {
  moneyIn: number;
  moneyOut: number;
  byBranch: { branchId: string | null; moneyIn: number; moneyOut: number }[];
};

const ADMIN_ROLES = ['Admin', 'Super Admin', 'super_admin', 'owner'];
const INCOME_CATEGORIES = ['Sales', 'Collection', 'Other Income'];
const EXPENSE_CATEGORIES = ['Purchases', 'Rent', 'Salaries', 'Electricity', 'Transport', 'Miscellaneous'];
const PAYMENT_METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Card', 'Cheque'];

// Use local calendar dates consistently for both ends of the reporting range.
function todayStr() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function monthStartStr() {
  return `${todayStr().slice(0, 7)}-01`;
}
function inr(amount: number) {
  return `₹${Number(amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function CashBookView({ user }: { user?: { id?: string; role?: string; branchId?: string | null } | null }) {
  const { toast } = useToast();
  const userBranchId = user?.branchId ?? null;
  const isAdmin = !!user?.role && ADMIN_ROLES.includes(user.role);
  const canWrite = !!userBranchId;
  const mode = isMobileAppShell() ? 'mobile' : isElectronAppShell() ? 'desktop' : 'web';
  const Layout =
    mode === 'mobile' ? MobileCashBookLayout : mode === 'desktop' ? DesktopCashBookLayout : WebCashBookLayout;
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchError, setBranchError] = useState('');
  const [branchLoading, setBranchLoading] = useState(true);
  const [branchVersion, setBranchVersion] = useState(0);
  const [branchFilter, setBranchFilter] = useState('');
  const [from, setFrom] = useState(todayStr());
  const [to, setTo] = useState(todayStr());
  const effectiveBranch = userBranchId || branchFilter || undefined;
  const validRange = !!from && !!to && from <= to;
  const key = JSON.stringify([from, to, effectiveBranch, user?.id]);
  const [snapshot, setSnapshot] = useState<{ key: string; entries: CashEntry[]; summary: Summary } | null>(null);
  const data = snapshot?.key === key ? snapshot : null;
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const mounted = useRef(false);
  const [error, setError] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');
  const [confirm, setConfirm] = useState<
    { kind: 'entry'; entry: CashEntry } | { kind: 'branch'; branch: Branch } | null
  >(null);
  const [form, setForm] = useState({
    direction: 'out' as 'in' | 'out',
    category: '',
    amount: '',
    expenseDate: todayStr(),
    paymentMethod: 'Cash',
    description: '',
  });
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    setBranchLoading(true);
    setBranchError('');
    api.branches
      .list()
      .then(result => {
        if (active) setBranches(result);
      })
      .catch(e => {
        if (active) setBranchError(e instanceof Error ? e.message : 'Could not load branches');
      })
      .finally(() => {
        if (active) setBranchLoading(false);
      });
    return () => {
      active = false;
    };
  }, [branchVersion, user?.id]);
  useEffect(() => {
    let active = true;
    setSnapshot(null);
    setLoadError('');
    if (!validRange) {
      setLoading(false);
      return;
    }
    setLoading(true);
    Promise.all([
      api.expenses.list({ from, to, branchId: effectiveBranch }),
      api.expenses.cashSummary(from, to, effectiveBranch),
    ])
      .then(([entries, summary]) => {
        if (active) setSnapshot({ key, entries, summary });
      })
      .catch(e => {
        if (active) setLoadError(e instanceof Error ? e.message : 'Could not load Cash Book');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [from, to, effectiveBranch, key, validRange, version]);
  const branchName = (id?: string | null) =>
    id ? branches.find(branch => branch.id === id)?.name || 'Unknown branch' : 'Head Office';
  const refresh = () => setVersion(v => v + 1);
  function closeDialog(close: () => void) {
    if (!pending.current) {
      setError('');
      close();
    }
  }
  async function write(action: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      if (mounted.current)
        setError(`${e instanceof Error ? e.message : 'Action failed'}. Review refreshed records before trying again.`);
    } finally {
      pending.current = false;
      if (mounted.current) {
        setBusy(false);
        refresh();
      }
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canWrite) return;
    const amount = Number(form.amount);
    if (!form.category.trim() || !form.expenseDate || !Number.isFinite(amount) || amount <= 0) {
      setError('Category, date and a positive amount are required');
      return;
    }
    await write(async () => {
      await api.expenses.create({
        category: form.category.trim(),
        description: form.description || undefined,
        amount,
        expenseDate: form.expenseDate,
        paymentMethod: form.paymentMethod,
        direction: form.direction,
      });
      if (!mounted.current) return;
      setAddOpen(false);
      setForm(f => ({ ...f, category: '', amount: '', description: '' }));
      toast('Entry saved', 'success');
    });
  }
  async function addBranch(event: FormEvent) {
    event.preventDefault();
    if (!isAdmin || !newBranchName.trim() || branchLoading || branchError) return;
    await write(async () => {
      const branch = await api.branches.create(newBranchName.trim());
      if (!mounted.current) return;
      setBranches(prev => [...prev, branch].sort((a, b) => a.name.localeCompare(b.name)));
      setNewBranchName('');
      toast('Branch added', 'success');
    });
  }
  async function removeConfirmed() {
    if (!confirm) return;
    const target = confirm;
    if (target.kind === 'entry' && (!canWrite || !data?.entries.some(entry => entry.id === target.entry.id))) return;
    if (target.kind === 'branch' && !isAdmin) return;
    await write(async () => {
      if (target.kind === 'entry') await api.expenses.delete(target.entry.id);
      else await api.branches.remove(target.branch.id);
      if (!mounted.current) return;
      if (target.kind === 'branch') {
        setBranches(prev => prev.filter(branch => branch.id !== target.branch.id));
        if (branchFilter === target.branch.id) setBranchFilter('');
      }
      setConfirm(null);
      toast(target.kind === 'entry' ? 'Entry deleted' : 'Branch deleted', 'success');
    });
  }
  const rangeError = !validRange ? 'Choose a valid date range with From on or before To.' : '';
  const summary = data?.summary;
  return (
    <ReportLayoutContext.Provider value={mode}>
      <Layout
        actions={
          <div className="cashbook-actions">
            {isAdmin && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setError('');
                  setManageOpen(true);
                }}
              >
                Branches
              </button>
            )}
            {canWrite && (
              <button
                type="button"
                className="cashbook-primary"
                disabled={busy}
                onClick={() => {
                  setError('');
                  setAddOpen(true);
                }}
              >
                Add entry
              </button>
            )}
          </div>
        }
        controls={
          <fieldset disabled={busy} className="cashbook-filters">
            <label className="business-field">
              From
              <input type="date" value={from} onChange={e => setFrom(e.target.value)} />
            </label>
            <label className="business-field">
              To
              <input type="date" value={to} onChange={e => setTo(e.target.value)} />
            </label>
            <div className="cashbook-actions">
              <button
                type="button"
                onClick={() => {
                  setFrom(todayStr());
                  setTo(todayStr());
                }}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => {
                  setFrom(monthStartStr());
                  setTo(todayStr());
                }}
              >
                This month
              </button>
            </div>
            {!userBranchId ? (
              <label className="business-field">
                Branch
                <select
                  disabled={branchLoading || !!branchError}
                  value={branchFilter}
                  onChange={e => setBranchFilter(e.target.value)}
                >
                  <option value="">All branches</option>
                  {branches.map(branch => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p>Branch: {branchName(userBranchId)}</p>
            )}
            <button type="button" disabled={loading || !validRange} onClick={refresh}>
              Refresh Cash Book
            </button>
          </fieldset>
        }
        notice={
          <>
            {!canWrite && (
              <p>Head-office access is read-only for entries. Branch-assigned users record money in and out.</p>
            )}
            {rangeError && <p role="alert">{rangeError}</p>}
            {loadError && <p role="alert">{loadError}. Use Refresh Cash Book to retry.</p>}
            {loading && <p role="status">Loading Cash Book…</p>}
            {branchError && (
              <p role="alert">
                Branch names could not be loaded. {branchError}{' '}
                <button type="button" disabled={branchLoading || busy} onClick={() => setBranchVersion(v => v + 1)}>
                  Retry branches
                </button>
              </p>
            )}
          </>
        }
        summary={
          summary && (
            <ReportMetrics
              items={[
                { label: 'Money in', value: inr(summary.moneyIn), tone: 'positive' },
                { label: 'Money out', value: inr(summary.moneyOut), tone: 'negative' },
                {
                  label: 'Net movement',
                  value: inr(summary.moneyIn - summary.moneyOut),
                  hint: 'Money in less money out for this period',
                },
              ]}
            />
          )
        }
      >
        {data && (
          <>
            {!userBranchId && !branchFilter && data.summary.byBranch.length > 0 && (
              <ReportLedger
                title="By branch"
                columns={[
                  { key: 'branch', label: 'Branch' },
                  { key: 'moneyIn', label: 'Money in', numeric: true },
                  { key: 'moneyOut', label: 'Money out', numeric: true },
                  { key: 'net', label: 'Net movement', numeric: true },
                ]}
                rows={data.summary.byBranch.map(row => ({
                  id: row.branchId || 'head-office',
                  cells: {
                    branch: branchName(row.branchId),
                    moneyIn: inr(row.moneyIn),
                    moneyOut: inr(row.moneyOut),
                    net: inr(row.moneyIn - row.moneyOut),
                  },
                }))}
              />
            )}
            <ReportLedger
              title="Entries"
              columns={[
                { key: 'category', label: 'Category' },
                { key: 'date', label: 'Date' },
                { key: 'direction', label: 'Type' },
                { key: 'description', label: 'Description' },
                ...(!userBranchId ? [{ key: 'branch', label: 'Branch' }] : []),
                { key: 'method', label: 'Method' },
                { key: 'by', label: 'Entered by' },
                { key: 'amount', label: 'Amount', numeric: true },
                ...(canWrite ? [{ key: 'actions', label: 'Actions' }] : []),
              ]}
              rows={data.entries.map(entry => ({
                id: entry.id,
                cells: {
                  category: entry.category,
                  date: entry.expenseDate.slice(0, 10),
                  direction: entry.direction === 'in' ? 'IN' : 'OUT',
                  description: entry.description || entry.notes || '—',
                  branch: branchName(entry.branchId),
                  method: entry.paymentMethod,
                  by: entry.createdByName || '—',
                  amount: `${entry.direction === 'in' ? '+' : '−'} ${inr(entry.amount)}`,
                  actions: canWrite ? (
                    <button
                      type="button"
                      disabled={busy || loading}
                      aria-label={`Delete ${entry.category} entry`}
                      onClick={() => {
                        setError('');
                        setConfirm({ kind: 'entry', entry });
                      }}
                    >
                      Delete
                    </button>
                  ) : null,
                },
                tones: { amount: entry.direction === 'in' ? 'positive' : 'negative' },
              }))}
              empty="No entries for this period."
            />
          </>
        )}
      </Layout>
      {addOpen && canWrite && (
        <AppModal
          title="Add Cash Book entry"
          closeDisabled={busy}
          onClose={() => closeDialog(() => setAddOpen(false))}
          size="md"
        >
          <form onSubmit={submit} className="cashbook-dialog">
            <fieldset disabled={busy}>
              {error && <p role="alert">{error}</p>}
              <div className="cashbook-actions" role="group" aria-label="Entry type">
                {(['out', 'in'] as const).map(direction => (
                  <button
                    type="button"
                    key={direction}
                    aria-pressed={form.direction === direction}
                    onClick={() => setForm(f => ({ ...f, direction, category: '' }))}
                  >
                    {direction === 'in' ? 'Money in' : 'Money out'}
                  </button>
                ))}
              </div>
              <label className="business-field">
                Category
                <input
                  required
                  list="cashbook-categories"
                  value={form.category}
                  onChange={e => setForm({ ...form, category: e.target.value })}
                />
                <datalist id="cashbook-categories">
                  {(form.direction === 'in' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map(category => (
                    <option key={category} value={category} />
                  ))}
                </datalist>
              </label>
              <label className="business-field">
                Amount (₹)
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.amount}
                  onChange={e => setForm({ ...form, amount: e.target.value })}
                />
              </label>
              <label className="business-field">
                Date
                <input
                  required
                  type="date"
                  value={form.expenseDate}
                  onChange={e => setForm({ ...form, expenseDate: e.target.value })}
                />
              </label>
              <label className="business-field">
                Method
                <select value={form.paymentMethod} onChange={e => setForm({ ...form, paymentMethod: e.target.value })}>
                  {PAYMENT_METHODS.map(method => (
                    <option key={method}>{method}</option>
                  ))}
                </select>
              </label>
              <label className="business-field">
                Description
                <input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
              </label>
              <button type="submit" className="cashbook-primary">
                {busy ? 'Saving…' : 'Save entry'}
              </button>
            </fieldset>
          </form>
        </AppModal>
      )}
      {manageOpen && isAdmin && !confirm && (
        <AppModal
          title="Branches"
          size="md"
          closeDisabled={busy}
          onClose={() => closeDialog(() => setManageOpen(false))}
        >
          <div className="cashbook-dialog">
            {error && <p role="alert">{error}</p>}
            {branchError && (
              <p role="alert">
                {branchError}{' '}
                <button type="button" onClick={() => setBranchVersion(v => v + 1)}>
                  Retry branches
                </button>
              </p>
            )}
            <form onSubmit={addBranch}>
              <fieldset disabled={busy || branchLoading || !!branchError}>
                <label className="business-field">
                  New branch name
                  <input required value={newBranchName} onChange={e => setNewBranchName(e.target.value)} />
                </label>
                <button type="submit">{busy ? 'Saving…' : 'Add branch'}</button>
              </fieldset>
            </form>
            {branchLoading ? (
              <p role="status">Loading branches…</p>
            ) : (
              !branchError && (
                <ul className="cashbook-branches">
                  {branches.map(branch => (
                    <li key={branch.id}>
                      <span>{branch.name}</span>
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Delete branch ${branch.name}`}
                        onClick={() => {
                          setError('');
                          setConfirm({ kind: 'branch', branch });
                        }}
                      >
                        Delete
                      </button>
                    </li>
                  ))}
                </ul>
              )
            )}
            {!branchLoading && !branchError && branches.length === 0 && <p>No branches yet.</p>}
          </div>
        </AppModal>
      )}
      {confirm && (
        <AppModal
          title={confirm.kind === 'entry' ? 'Delete entry?' : 'Delete branch?'}
          size="md"
          closeDisabled={busy}
          onClose={() =>
            closeDialog(() => {
              setConfirm(null);
              setBranchVersion(v => v + 1);
              refresh();
            })
          }
        >
          <div className="cashbook-dialog">
            <p>
              {confirm.kind === 'entry'
                ? `Delete ${confirm.entry.category} (${inr(confirm.entry.amount)}) dated ${confirm.entry.expenseDate.slice(0, 10)}?`
                : `Delete ${confirm.branch.name}? Users assigned to it will be unassigned.`}
            </p>
            {error && <p role="alert">{error} Close this confirmation to review refreshed records.</p>}
            <button
              type="button"
              disabled={busy || !!error || (confirm.kind === 'entry' && (loading || !data))}
              onClick={() => void removeConfirmed()}
            >
              {busy ? 'Deleting…' : 'Delete permanently'}
            </button>
          </div>
        </AppModal>
      )}
    </ReportLayoutContext.Provider>
  );
}
export default CashBookView;
