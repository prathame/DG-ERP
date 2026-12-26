import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Building2, Plus, Trash2, Wallet } from 'lucide-react';
import { cn } from '../../lib/utils';
import { api } from '../../api';
import { useToast, LoadingSpinner } from '../../components/ui';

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

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function monthStartStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

function inr(n: number): string {
  return `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function CashBookView({ user }: { user?: { id?: string; role?: string; branchId?: string | null } | null }) {
  const { toast } = useToast();
  const userBranchId = user?.branchId ?? null;
  const isAdmin = !!user?.role && ADMIN_ROLES.includes(user.role);

  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchFilter, setBranchFilter] = useState<string>('');
  const [from, setFrom] = useState(todayStr());
  const [to, setTo] = useState(todayStr());
  const [entries, setEntries] = useState<CashEntry[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);

  const [addOpen, setAddOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    direction: 'out' as 'in' | 'out',
    category: '',
    amount: '',
    expenseDate: todayStr(),
    paymentMethod: 'Cash',
    description: '',
    branchId: '',
  });

  const [manageOpen, setManageOpen] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');

  const branchName = useMemo(() => {
    const m = new Map(branches.map(b => [b.id, b.name]));
    return (id?: string | null) => (id ? m.get(id) || '—' : 'Head Office');
  }, [branches]);

  // Branch staff are locked to their branch server-side; mirror that in the filter.
  const effectiveBranch = userBranchId || branchFilter || undefined;

  useEffect(() => {
    api.branches
      .list()
      .then(setBranches)
      .catch(() => setBranches([]));
  }, []);

  const load = () => {
    setLoading(true);
    Promise.all([
      api.expenses.list({ from, to, branchId: effectiveBranch }),
      api.expenses.cashSummary(from, to, effectiveBranch),
    ])
      .then(([list, sum]) => {
        setEntries(list);
        setSummary(sum);
      })
      .catch(() => toast('Failed to load cash book', 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(load, [from, to, effectiveBranch]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(form.amount);
    if (!form.category.trim()) return toast('Category is required', 'error');
    if (!Number.isFinite(amount) || amount <= 0) return toast('Enter a valid amount', 'error');
    if (!userBranchId && !isAdmin && !effectiveBranch) {
      // Head-office staff without admin rights still need a branch to post to
      if (!form.branchId) return toast('Select a branch', 'error');
    }
    setSubmitting(true);
    try {
      await api.expenses.create({
        category: form.category.trim(),
        description: form.description || undefined,
        amount,
        expenseDate: form.expenseDate,
        paymentMethod: form.paymentMethod,
        direction: form.direction,
        branchId: userBranchId || form.branchId || undefined,
      });
      setAddOpen(false);
      setForm(f => ({ ...f, category: '', amount: '', description: '' }));
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to add entry', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await api.expenses.delete(id);
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to delete', 'error');
    }
  };

  const addBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBranchName.trim()) return;
    try {
      const b = await api.branches.create(newBranchName.trim());
      setBranches(prev => [...prev, b].sort((a, c) => a.name.localeCompare(c.name)));
      setNewBranchName('');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to add branch', 'error');
    }
  };

  const removeBranch = async (id: string, name: string) => {
    if (!window.confirm(`Delete branch "${name}"? Users assigned to it will be unassigned.`)) return;
    try {
      await api.branches.remove(id);
      setBranches(prev => prev.filter(b => b.id !== id));
      if (branchFilter === id) setBranchFilter('');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to delete branch', 'error');
    }
  };

  const balance = (summary?.moneyIn || 0) - (summary?.moneyOut || 0);

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Wallet size={22} /> Cash Book
        </h2>
        <div className="flex items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setManageOpen(true)}
              className="flex items-center gap-2 px-3 py-2 text-sm font-bold border border-gray-200 rounded-xl hover:bg-gray-50"
            >
              <Building2 size={16} /> Branches
            </button>
          )}
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="flex items-center gap-2 px-4 py-2 bg-brand text-white rounded-xl text-sm font-bold"
          >
            <Plus size={16} /> Add Entry
          </button>
        </div>
      </div>

      {/* Filters: date range + branch */}
      <div className="flex flex-wrap items-end gap-3 bg-white border border-gray-100 rounded-2xl p-4">
        <div>
          <label className="text-xs font-bold text-gray-400 uppercase block mb-1">From</label>
          <input
            type="date"
            value={from}
            onChange={e => setFrom(e.target.value)}
            className="px-3 py-2 border border-gray-200 rounded-xl"
          />
        </div>
        <div>
          <label className="text-xs font-bold text-gray-400 uppercase block mb-1">To</label>
          <input
            type="date"
            value={to}
            onChange={e => setTo(e.target.value)}
            className="px-3 py-2 border border-gray-200 rounded-xl"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setFrom(todayStr());
            setTo(todayStr());
          }}
          className="px-3 py-2 text-sm font-bold border border-gray-200 rounded-xl hover:bg-gray-50"
        >
          Today
        </button>
        <button
          type="button"
          onClick={() => {
            setFrom(monthStartStr());
            setTo(todayStr());
          }}
          className="px-3 py-2 text-sm font-bold border border-gray-200 rounded-xl hover:bg-gray-50"
        >
          This Month
        </button>
        {!userBranchId && (
          <div>
            <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Branch</label>
            <select
              value={branchFilter}
              onChange={e => setBranchFilter(e.target.value)}
              className="px-3 py-2 border border-gray-200 rounded-xl bg-white"
            >
              <option value="">All branches</option>
              {branches.map(b => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Totals */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-gray-100 rounded-2xl p-4">
          <p className="text-xs font-bold text-gray-400 uppercase flex items-center gap-1">
            <ArrowDownLeft size={14} className="text-green-600" /> Money In
          </p>
          <p className="text-2xl font-bold text-green-600 mt-1">{inr(summary?.moneyIn || 0)}</p>
        </div>
        <div className="bg-white border border-gray-100 rounded-2xl p-4">
          <p className="text-xs font-bold text-gray-400 uppercase flex items-center gap-1">
            <ArrowUpRight size={14} className="text-rose-600" /> Money Out
          </p>
          <p className="text-2xl font-bold text-rose-600 mt-1">{inr(summary?.moneyOut || 0)}</p>
        </div>
        <div className="bg-white border border-gray-100 rounded-2xl p-4">
          <p className="text-xs font-bold text-gray-400 uppercase">Balance</p>
          <p className={cn('text-2xl font-bold mt-1', balance >= 0 ? 'text-gray-800' : 'text-rose-600')}>
            {inr(balance)}
          </p>
        </div>
      </div>

      {/* Per-branch breakdown (head office, all branches) */}
      {!userBranchId && !branchFilter && branches.length > 0 && summary && summary.byBranch.length > 0 && (
        <div className="bg-white border border-gray-100 rounded-2xl p-4">
          <p className="text-xs font-bold text-gray-400 uppercase mb-3">By Branch</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-xs font-bold text-gray-400 uppercase border-b border-gray-50">
                  <th className="py-2">Branch</th>
                  <th className="py-2">Money In</th>
                  <th className="py-2">Money Out</th>
                  <th className="py-2">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {summary.byBranch.map(r => (
                  <tr key={r.branchId || 'ho'}>
                    <td className="py-2 font-medium">{branchName(r.branchId)}</td>
                    <td className="py-2 text-green-600">{inr(r.moneyIn)}</td>
                    <td className="py-2 text-rose-600">{inr(r.moneyOut)}</td>
                    <td className="py-2 font-bold">{inr(r.moneyIn - r.moneyOut)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Entries */}
      <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="py-10">
            <LoadingSpinner />
          </div>
        ) : entries.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-400">No entries for this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-xs font-bold text-gray-400 uppercase bg-gray-50/50">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Description</th>
                  {!userBranchId && <th className="px-4 py-3">Branch</th>}
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {entries.map(e => (
                  <tr key={e.id} className="hover:bg-gray-50/50">
                    <td className="px-4 py-3 whitespace-nowrap">{String(e.expenseDate).slice(0, 10)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          'text-xs font-bold px-2 py-0.5 rounded-full',
                          e.direction === 'in' ? 'bg-green-100 text-green-700' : 'bg-rose-100 text-rose-700',
                        )}
                      >
                        {e.direction === 'in' ? 'IN' : 'OUT'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium">{e.category}</td>
                    <td className="px-4 py-3 text-gray-600">{e.description || e.notes || '—'}</td>
                    {!userBranchId && <td className="px-4 py-3 text-gray-600">{branchName(e.branchId)}</td>}
                    <td className="px-4 py-3 text-gray-600">{e.paymentMethod}</td>
                    <td
                      className={cn(
                        'px-4 py-3 text-right font-bold whitespace-nowrap',
                        e.direction === 'in' ? 'text-green-600' : 'text-rose-600',
                      )}
                    >
                      {e.direction === 'in' ? '+' : '−'} {inr(e.amount)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => remove(e.id)}
                        className="text-gray-300 hover:text-rose-600"
                        title="Delete entry"
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Entry modal */}
      {addOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setAddOpen(false)} />
          <div className="relative bg-white w-full max-w-lg rounded-2xl shadow-xl overflow-hidden max-h-[90vh] overflow-y-auto">
            <form onSubmit={submit} className="p-6 space-y-4">
              <h3 className="text-xl font-bold">Add Cash Book Entry</h3>
              <div className="grid grid-cols-2 gap-2">
                {(['out', 'in'] as const).map(d => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setForm(f => ({ ...f, direction: d, category: '' }));
                    }}
                    className={cn(
                      'px-4 py-3 rounded-xl text-sm font-bold border-2',
                      form.direction === d
                        ? d === 'in'
                          ? 'border-green-500 bg-green-50 text-green-700'
                          : 'border-rose-500 bg-rose-50 text-rose-700'
                        : 'border-gray-200 text-gray-500',
                    )}
                  >
                    {d === 'in' ? 'Money In (earned)' : 'Money Out (expense)'}
                  </button>
                ))}
              </div>
              <div>
                <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Category</label>
                <input
                  required
                  list="cashbook-categories"
                  value={form.category}
                  onChange={e => setForm({ ...form, category: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand"
                />
                <datalist id="cashbook-categories">
                  {(form.direction === 'in' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map(c => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Amount (₹)</label>
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={form.amount}
                    onChange={e => setForm({ ...form, amount: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Date</label>
                  <input
                    required
                    type="date"
                    value={form.expenseDate}
                    onChange={e => setForm({ ...form, expenseDate: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Method</label>
                  <select
                    value={form.paymentMethod}
                    onChange={e => setForm({ ...form, paymentMethod: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-200 rounded-xl bg-white"
                  >
                    {PAYMENT_METHODS.map(m => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </div>
                {!userBranchId && (
                  <div>
                    <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Branch</label>
                    <select
                      value={form.branchId}
                      onChange={e => setForm({ ...form, branchId: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-200 rounded-xl bg-white"
                    >
                      <option value="">Head Office</option>
                      {branches.map(b => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div>
                <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Description</label>
                <input
                  value={form.description}
                  onChange={e => setForm({ ...form, description: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 px-4 py-2 bg-brand text-white rounded-xl font-bold disabled:opacity-50"
                >
                  {submitting ? 'Saving…' : 'Save Entry'}
                </button>
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="px-4 py-2 border border-gray-200 rounded-xl font-bold"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Branch management modal (admin) */}
      {manageOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setManageOpen(false)} />
          <div className="relative bg-white w-full max-w-md rounded-2xl shadow-xl p-6 max-h-[90vh] overflow-y-auto">
            <h3 className="text-xl font-bold mb-4">Branches</h3>
            <form onSubmit={addBranch} className="flex gap-2 mb-4">
              <input
                value={newBranchName}
                onChange={e => setNewBranchName(e.target.value)}
                placeholder="New branch name"
                className="flex-1 px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand"
              />
              <button type="submit" className="px-4 py-2 bg-brand text-white rounded-xl font-bold text-sm">
                Add
              </button>
            </form>
            {branches.length === 0 ? (
              <p className="text-sm text-gray-400 py-4 text-center">No branches yet. Add your first branch above.</p>
            ) : (
              <ul className="divide-y divide-gray-50">
                {branches.map(b => (
                  <li key={b.id} className="flex items-center justify-between py-3">
                    <span className="font-medium">{b.name}</span>
                    <button
                      type="button"
                      onClick={() => removeBranch(b.id, b.name)}
                      className="text-gray-300 hover:text-rose-600"
                      title="Delete branch"
                    >
                      <Trash2 size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={() => setManageOpen(false)}
              className="w-full mt-4 px-4 py-2 border border-gray-200 rounded-xl font-bold"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default CashBookView;
