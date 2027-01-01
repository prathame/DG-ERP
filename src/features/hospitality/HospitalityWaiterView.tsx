import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Loader2, RefreshCw, Search } from 'lucide-react';
import { isMobileAppShell, isElectronAppShell } from '../../lib/mobileAppShell';
import { WebServiceLayout } from '../../../apps/web/features/hospitality/WebServiceLayout';
import { DesktopServiceLayout } from '../../../apps/desktop/src/features/hospitality/DesktopServiceLayout';
import { MobileServiceLayout } from '../../../apps/mobile/src/features/hospitality/MobileServiceLayout';
import { AppModal } from '../../components/ui';
import { useHospitalityFeed } from './useHospitalityFeed';
import { useToast } from '../../components/ui/Toast';
import { session } from '../../lib/session';
import { cn } from '../../lib/utils';
import { compareHospTableName, hospApi, type HospTable } from './hospApi';
import { TableOrderDrawer } from './TableOrderDrawer';
import {
  hospCardClass,
  hospChipActive,
  hospChipIdle,
  hospDangerBtn,
  hospEyebrowClass,
  hospInputClass,
  hospPageClass,
  hospPrimaryBtn,
  hospSecondaryBtn,
  hospSubClass,
  hospTitleClass,
  useHospShell,
  type HospShell,
} from './hospUi';

type FilterId = 'all' | 'occupied' | 'available' | 'cleaning';
const readTables = async () => (await hospApi.tables()).tables;

const FILTERS: Array<{ id: FilterId; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'occupied', label: 'Occupied' },
  { id: 'available', label: 'Available' },
  { id: 'cleaning', label: 'Cleaning' },
];

const STATUS_PRIORITY: Record<HospTable['status'], number> = {
  occupied: 0,
  billing: 1,
  cleaning: 2,
  available: 3,
};

const STATUS_CHIP: Record<HospShell, Record<HospTable['status'], string>> = {
  classic: {
    available: 'bg-emerald-100 text-emerald-800',
    occupied: 'bg-orange-100 text-orange-800',
    billing: 'bg-rose-100 text-rose-800',
    cleaning: 'bg-sky-100 text-sky-800',
  },
  desktopGlass: {
    available: 'bg-emerald-500/15 text-emerald-300',
    occupied: 'bg-[var(--dg-primary)]/15 text-[var(--dg-primary)]',
    billing: 'bg-rose-500/15 text-rose-300',
    cleaning: 'bg-sky-500/15 text-sky-300',
  },
  capGlass: {
    available: 'bg-emerald-500/15 text-emerald-700',
    occupied: 'bg-[var(--dg-primary)]/15 text-[var(--dg-primary)]',
    billing: 'bg-rose-500/15 text-rose-700',
    cleaning: 'bg-sky-500/15 text-sky-700',
  },
};

function matchesFilter(table: HospTable, filter: FilterId) {
  if (filter === 'all') return true;
  if (filter === 'available' || filter === 'cleaning') return table.status === filter;
  // Occupied = tables that need waiter attention (occupied + billing)
  return table.status === 'occupied' || table.status === 'billing';
}

function isHotelAdminRole(): boolean {
  const role = String((session.getUser() as { role?: string } | null)?.role || '');
  return role === 'Admin' || role === 'Super Admin';
}

export function HospitalityWaiterView() {
  const shell = useHospShell();
  const Layout = isMobileAppShell()
    ? MobileServiceLayout
    : isElectronAppShell()
      ? DesktopServiceLayout
      : WebServiceLayout;
  const { toast } = useToast();
  const isAdmin = isHotelAdminRole();
  const feed = useHospitalityFeed(readTables, [], 4000);
  const tables = feed.data;
  const load = feed.refresh;
  const [selected, setSelected] = useState<HospTable | null>(null);
  const error = feed.error;
  const loading = !feed.loaded && feed.refreshing;
  const empty = feed.loaded && tables.length === 0;
  const [filter, setFilter] = useState<FilterId>('all');
  const [query, setQuery] = useState('');
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmBulk, setConfirmBulk] = useState<HospTable[] | null>(null);
  useEffect(() => {
    setSelected(prev => (prev ? tables.find(table => table.id === prev.id) || null : null));
  }, [tables]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tables
      .filter(t => matchesFilter(t, filter))
      .filter(t => !q || t.name.toLowerCase().includes(q) || t.zone.toLowerCase().includes(q))
      .sort((a, b) => {
        const byStatus = STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status];
        if (byStatus !== 0) return byStatus;
        const byZone = (a.zone || '').localeCompare(b.zone || '', undefined, { sensitivity: 'base' });
        if (byZone !== 0) return byZone;
        return compareHospTableName(a.name, b.name);
      });
  }, [tables, filter, query]);

  const occupiedCount = tables.filter(t => t.status === 'occupied' || t.status === 'billing').length;
  const availableCount = tables.filter(t => t.status === 'available').length;
  const selectedBusy = useMemo(
    () => tables.filter(t => selectedIds.has(t.id) && (t.status === 'occupied' || t.status === 'billing')),
    [tables, selectedIds],
  );

  function toggleSelected(id: string) {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function setSelectingMode(on: boolean) {
    setSelecting(on);
    setSelectedIds(new Set());
  }

  async function runBulkCancel() {
    if (!isAdmin || !confirmBulk?.length || feed.unavailable) return;
    const ids = confirmBulk.map(table => table.id);
    if (
      ids.some(
        id => !tables.some(table => table.id === id && (table.status === 'occupied' || table.status === 'billing')),
      )
    ) {
      toast('Table availability changed. Review your selection before cancelling.', 'error');
      setConfirmBulk(null);
      return;
    }
    const success = await feed.act(async () => {
      const r = await hospApi.bulkCancelOrders({ tableIds: ids });
      toast(
        r.errors.length
          ? `Cancelled ${r.cancelled}; ${r.errors.length} failed. Review the refreshed tables.`
          : `Cancelled ${r.cancelled} order(s)`,
        r.errors.length ? 'error' : 'success',
      );
      setSelectedIds(new Set());
      setSelecting(false);
    });
    if (success) setConfirmBulk(null);
  }

  if (loading) {
    return (
      <div
        className={cn(
          'flex items-center justify-center py-20',
          shell === 'desktopGlass' ? 'dg-muted' : shell === 'capGlass' ? 'dg-m-muted' : 'text-gray-400',
        )}
      >
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className={cn(hospPageClass(shell), 'waiter-workspace', `waiter-${shell}`)}>
      <Layout
        controls={
          <div
            className={cn(
              'sticky top-0 z-10 -mx-3 px-3 pb-3 pt-1 space-y-3',
              shell === 'capGlass' && 'bg-[var(--dg-bg)]/95 backdrop-blur-md',
              shell === 'desktopGlass' && 'bg-[var(--dg-bg)]/90 backdrop-blur-md',
              shell === 'classic' && 'bg-[#F8F9FA]/95 backdrop-blur-md',
            )}
          >
            <div className="flex justify-between items-end gap-3 flex-wrap">
              <div>
                <p className={hospEyebrowClass(shell)}>Hospitality</p>
                <h1 className={hospTitleClass(shell)}>Table service</h1>
                <p className={hospSubClass(shell)}>
                  {availableCount} free · {occupiedCount} busy
                </p>
              </div>
              <div className="service-actions flex gap-2 flex-wrap">
                {isAdmin && occupiedCount > 0 && (
                  <button
                    type="button"
                    className={selecting ? hospPrimaryBtn(shell) : hospSecondaryBtn(shell)}
                    disabled={feed.unavailable}
                    onClick={() => setSelectingMode(!selecting)}
                  >
                    {selecting ? 'Done selecting' : 'Select to cancel'}
                  </button>
                )}
                {selecting && selectedBusy.length > 0 && (
                  <button
                    type="button"
                    className={hospDangerBtn(shell)}
                    disabled={feed.unavailable}
                    onClick={() => setConfirmBulk(selectedBusy)}
                  >
                    Cancel selected ({selectedBusy.length})
                  </button>
                )}
                <button
                  type="button"
                  className={hospSecondaryBtn(shell)}
                  disabled={feed.busy || feed.refreshing}
                  onClick={load}
                  aria-label="Refresh"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span className="ml-1.5 hidden sm:inline">Refresh</span>
                </button>
              </div>
            </div>

            <div className="relative">
              <Search
                className={cn(
                  'absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none',
                  shell === 'desktopGlass' ? 'dg-faint' : shell === 'capGlass' ? 'dg-m-faint' : 'text-gray-400',
                )}
              />
              <input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search tables or zone…"
                className={cn(hospInputClass(shell), 'pl-9 min-h-[44px]')}
                aria-label="Search tables"
              />
            </div>

            <div className="flex gap-2 overflow-x-auto pb-0.5 -mx-0.5 px-0.5">
              {FILTERS.map(f => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={filter === f.id}
                  onClick={() => setFilter(f.id)}
                  className={filter === f.id ? hospChipActive(shell) : hospChipIdle(shell)}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {selecting && (
              <p className={cn('text-xs', hospSubClass(shell))}>
                Select busy tables, then Cancel selected to void their orders (Admin).
              </p>
            )}
          </div>
        }
      >
        {error && <p role="alert">Tables could not be refreshed. {error} Use Refresh to retry.</p>}
        {feed.notice && <p role="alert">{feed.notice}</p>}
        <p role="status" className="waiter-refresh-status">
          {feed.busy
            ? 'Cancelling orders…'
            : feed.refreshing
              ? 'Refreshing tables…'
              : 'Tables sorted by service priority'}
        </p>

        {filtered.length === 0 ? (
          <div className={cn(hospCardClass(shell), 'p-8 text-center', hospSubClass(shell))}>
            {empty ? 'No tables yet — hotel owner adds them on Floor.' : 'No tables match'}
          </div>
        ) : (
          <ul className="waiter-tables">
            {filtered.map(t => {
              const busy = t.status === 'occupied' || t.status === 'billing';
              return (
                <li key={t.id}>
                  <div
                    className={cn(
                      hospCardClass(shell),
                      'w-full min-h-[64px] px-4 py-3 flex items-center gap-3 text-left',
                      selecting && selectedIds.has(t.id) && 'ring-2 ring-[var(--dg-primary)]',
                    )}
                  >
                    {selecting && (
                      <input
                        type="checkbox"
                        className="shrink-0"
                        disabled={!busy || feed.unavailable}
                        checked={selectedIds.has(t.id)}
                        onChange={() => toggleSelected(t.id)}
                        aria-label={`Select ${t.name}`}
                      />
                    )}
                    <button
                      type="button"
                      disabled={selecting || feed.unavailable}
                      onClick={() => setSelected(t)}
                      className={cn(
                        'flex-1 min-w-0 flex items-center gap-3 text-left transition',
                        !selecting && 'active:scale-[0.99]',
                        selecting && 'opacity-90 cursor-default',
                      )}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={cn(
                              'text-lg font-bold tracking-tight',
                              shell === 'desktopGlass' && 'dg-ink',
                              shell === 'capGlass' && 'dg-m-ink',
                            )}
                          >
                            {t.name}
                          </span>
                          <span
                            className={cn(
                              'text-[10px] font-bold uppercase tracking-wide rounded-md px-1.5 py-0.5',
                              STATUS_CHIP[shell][t.status],
                            )}
                          >
                            {t.status}
                          </span>
                        </div>
                        <p className={cn('text-xs mt-0.5', hospSubClass(shell))}>
                          {t.zone} · {t.seats} seats
                          {t.open_items > 0 ? ` · ${t.open_items} open item${t.open_items === 1 ? '' : 's'}` : ''}
                        </p>
                      </div>
                      {!selecting && (
                        <ChevronRight
                          className={cn(
                            'w-5 h-5 shrink-0',
                            shell === 'desktopGlass'
                              ? 'dg-faint'
                              : shell === 'capGlass'
                                ? 'dg-m-faint'
                                : 'text-gray-300',
                          )}
                        />
                      )}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Layout>
      {selected && !selecting && (
        <TableOrderDrawer table={selected} onClose={() => setSelected(null)} onChanged={() => void load()} />
      )}

      {confirmBulk && (
        <AppModal
          title="Cancel selected orders?"
          onClose={() => {
            if (!feed.busy) setConfirmBulk(null);
          }}
          closeDisabled={feed.busy}
          size="md"
        >
          <p>Void orders and free these tables? This cannot be undone.</p>
          <ul>
            {confirmBulk.map(table => (
              <li key={table.id}>{table.name}</li>
            ))}
          </ul>
          {feed.notice && <p role="alert">{feed.notice}</p>}
          {feed.error && <p role="alert">Refresh tables before retrying. {feed.error}</p>}
          <div className="flex gap-2 mt-4">
            <button
              type="button"
              className={hospSecondaryBtn(shell)}
              disabled={feed.busy}
              onClick={() => setConfirmBulk(null)}
            >
              Keep orders
            </button>
            <button
              type="button"
              className={hospDangerBtn(shell)}
              disabled={feed.unavailable}
              onClick={() => void runBulkCancel()}
            >
              {feed.busy ? 'Cancelling…' : 'Cancel orders'}
            </button>
          </div>
        </AppModal>
      )}
    </div>
  );
}
