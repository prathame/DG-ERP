import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Loader2, Pencil, Plus, RefreshCw, Search, Trash2, Upload } from 'lucide-react';
import { AppModal } from '../../components/ui';
import { useHospitalityFeed } from './useHospitalityFeed';
import { CsvImport } from '../../components/ui/CsvImport';
import { useToast } from '../../components/ui/Toast';
import { session } from '../../lib/session';
import { cn, exportToCsv } from '../../lib/utils';
import { compareHospTablesByZoneThenName, hospApi, type HospTable } from './hospApi';
import { TableOrderDrawer } from './TableOrderDrawer';
import {
  hospCardClass,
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

function isHotelAdminRole(): boolean {
  const role = String((session.getUser() as { role?: string } | null)?.role || '');
  return role === 'Admin' || role === 'Super Admin';
}

const STATUS_CLASS: Record<HospShell, Record<string, string>> = {
  classic: {
    available: 'bg-emerald-50 border-emerald-200',
    occupied: 'bg-orange-50 border-brand/30',
    billing: 'bg-rose-50 border-rose-200',
    cleaning: 'bg-sky-50 border-sky-200',
  },
  desktopGlass: {
    available: 'bg-emerald-500/10 border-emerald-400/40',
    occupied: 'bg-[var(--dg-primary)]/10 border-[var(--dg-primary)]/40',
    billing: 'bg-rose-500/10 border-rose-400/40',
    cleaning: 'bg-sky-500/10 border-sky-400/40',
  },
  capGlass: {
    available: 'bg-emerald-500/10 border-emerald-400/40',
    occupied: 'bg-[var(--dg-primary)]/10 border-[var(--dg-primary)]/40',
    billing: 'bg-rose-500/10 border-rose-400/40',
    cleaning: 'bg-sky-500/10 border-sky-400/40',
  },
};

type TableForm = { id?: string; name: string; seats: string; zone: string };

const readFloor = async () => (await hospApi.tables()).tables;

export function HospitalityFloorView() {
  const shell = useHospShell();
  const { toast } = useToast();
  const isAdmin = isHotelAdminRole();
  const feed = useHospitalityFeed(readFloor, [], 4000);
  const tables = feed.data;
  const load = feed.refresh;
  const [selected, setSelected] = useState<HospTable | null>(null);
  const error = feed.error;
  const loading = !feed.loaded && feed.refreshing;
  const [managing, setManaging] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const [tableForm, setTableForm] = useState<TableForm | null>(null);
  const [confirm, setConfirm] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    targets: HospTable[];
    kind: 'delete' | 'cancel';
    onYes: () => Promise<void>;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const savePending = useRef(false);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  useEffect(() => {
    setSelected(prev => (prev ? tables.find(table => table.id === prev.id) || null : null));
  }, [tables]);

  async function runConfirmed() {
    if (!confirm || !isAdmin || savePending.current || feed.unavailable) return;
    if (
      confirm.targets.some(
        target =>
          !tables.some(
            table =>
              table.id === target.id &&
              (confirm.kind !== 'cancel' || table.status === 'occupied' || table.status === 'billing'),
          ),
      )
    ) {
      toast('Table availability changed. Review your selection.', 'error');
      setConfirm(null);
      return;
    }
    const ok = await feed.act(confirm.onYes);
    if (ok) {
      setConfirm(null);
      setSelectedIds(new Set());
    }
  }

  const empty = tables.length === 0;
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = [...tables].sort(compareHospTablesByZoneThenName);
    if (!q) return list;
    return list.filter(
      t =>
        t.name.toLowerCase().includes(q) ||
        (t.zone || '').toLowerCase().includes(q) ||
        (t.status || '').toLowerCase().includes(q),
    );
  }, [tables, query]);

  const byZone = useMemo(() => {
    const map = new Map<string, HospTable[]>();
    for (const table of filtered) {
      const list = map.get(table.zone) || [];
      list.push(table);
      map.set(table.zone, list);
    }
    return [...map.entries()];
  }, [filtered]);

  function openAdd(presetName = '') {
    setTableForm({ name: presetName, seats: '4', zone: 'Main' });
  }

  function toggleSelected(id: string) {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function setManagingMode(on: boolean) {
    setManaging(on);
    setSelectedIds(new Set());
  }

  const selectedBusy = useMemo(
    () => tables.filter(t => selectedIds.has(t.id) && (t.status === 'occupied' || t.status === 'billing')),
    [tables, selectedIds],
  );

  async function saveTable() {
    if (!tableForm || !isAdmin || savePending.current || feed.unavailable) return;
    if (!Number.isInteger(Number(tableForm.seats)) || Number(tableForm.seats) < 1) {
      toast('Seats must be a whole number of at least 1', 'error');
      return;
    }
    if (!tableForm.name.trim()) {
      toast('Table name required', 'error');
      return;
    }
    savePending.current = true;
    setSaving(true);
    const body = {
      name: tableForm.name.trim(),
      seats: Number(tableForm.seats) || 4,
      zone: tableForm.zone.trim() || 'Main',
    };
    try {
      const ok = await feed.act(async () => {
        if (tableForm.id) await hospApi.updateTable(tableForm.id, body);
        else await hospApi.createTable(body);
        toast(tableForm.id ? 'Table updated' : 'Table added', 'success');
      });
      if (ok) setTableForm(null);
    } finally {
      savePending.current = false;
      setSaving(false);
    }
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
    <div className={cn(hospPageClass(shell), 'hospitality-floor-workspace', `floor-${shell}`)}>
      {error && (
        <p role="alert">
          Floor refresh failed. {error}{' '}
          <button
            type="button"
            className={hospSecondaryBtn(shell)}
            disabled={feed.refreshing || feed.busy}
            onClick={load}
          >
            Retry floor
          </button>
        </p>
      )}
      <fieldset disabled={saving || feed.unavailable} className="floor-management-controls">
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
              <h1 className={hospTitleClass(shell)}>Floor</h1>
              <p className={hospSubClass(shell)}>
                {empty
                  ? isAdmin
                    ? 'Add tables to start seating guests'
                    : 'Waiting for hotel owner to add tables'
                  : `${tables.filter(t => t.status === 'available').length} free · ${tables.filter(t => t.status === 'occupied' || t.status === 'billing').length} busy`}
              </p>
            </div>
            <div className="flex gap-2 flex-wrap items-center">
              {isAdmin && (
                <>
                  <button type="button" className={hospPrimaryBtn(shell)} onClick={() => openAdd(empty ? 'T1' : '')}>
                    <Plus size={14} className="mr-1" /> Add table
                  </button>
                  <button type="button" className={hospSecondaryBtn(shell)} onClick={() => setCsvImportOpen(true)}>
                    <Upload size={14} className="mr-1" /> Import
                  </button>
                  <button
                    type="button"
                    className={hospSecondaryBtn(shell)}
                    disabled={empty}
                    onClick={() =>
                      exportToCsv(
                        tables.map(t => ({ name: t.name, seats: t.seats, zone: t.zone || 'Main' })),
                        'hotel-tables',
                      )
                    }
                  >
                    <Download size={14} className="mr-1" /> Export
                  </button>
                  {!empty && (
                    <button
                      type="button"
                      className={managing ? hospPrimaryBtn(shell) : hospSecondaryBtn(shell)}
                      onClick={() => setManagingMode(!managing)}
                    >
                      {managing ? 'Done managing' : 'Manage tables'}
                    </button>
                  )}
                  {managing && selectedIds.size > 0 && (
                    <>
                      <button
                        type="button"
                        className={hospDangerBtn(shell)}
                        onClick={() =>
                          setConfirm({
                            title: 'Delete selected tables?',
                            message: `Remove ${selectedIds.size} table(s)? Tables with active orders are skipped.`,
                            confirmLabel: 'Delete selected',
                            targets: tables.filter(table => selectedIds.has(table.id)),
                            kind: 'delete',
                            onYes: async () => {
                              const r = await hospApi.bulkDeleteTables([...selectedIds]);
                              toast(
                                r.errors.length
                                  ? `Deleted ${r.deleted}; ${r.errors.length} skipped. Review the refreshed floor.`
                                  : `Deleted ${r.deleted} table(s)`,
                                r.errors.length ? 'error' : 'success',
                              );
                            },
                          })
                        }
                      >
                        <Trash2 size={14} className="mr-1" /> Delete selected ({selectedIds.size})
                      </button>
                      {selectedBusy.length > 0 && (
                        <button
                          type="button"
                          className={hospDangerBtn(shell)}
                          onClick={() =>
                            setConfirm({
                              title: 'Cancel selected orders?',
                              message: `Void orders on ${selectedBusy.length} busy table(s) and free them?`,
                              confirmLabel: 'Cancel orders',
                              targets: selectedBusy,
                              kind: 'cancel',
                              onYes: async () => {
                                const r = await hospApi.bulkCancelOrders({
                                  tableIds: selectedBusy.map(table => table.id),
                                });
                                toast(
                                  r.errors.length
                                    ? `Cancelled ${r.cancelled}; ${r.errors.length} failed. Review the refreshed floor.`
                                    : `Cancelled ${r.cancelled} order(s)`,
                                  r.errors.length ? 'error' : 'success',
                                );
                              },
                            })
                          }
                        >
                          Cancel orders ({selectedBusy.length})
                        </button>
                      )}
                    </>
                  )}
                </>
              )}
              {!empty && (
                <button
                  type="button"
                  className={hospSecondaryBtn(shell)}
                  aria-label="Focus search"
                  onClick={() => searchRef.current?.focus()}
                >
                  <Search className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                className={hospSecondaryBtn(shell)}
                onClick={() => void load()}
                aria-label="Refresh"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {!empty && (
            <div className="relative">
              <Search
                className={cn(
                  'absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none',
                  shell === 'desktopGlass' ? 'dg-faint' : shell === 'capGlass' ? 'dg-m-faint' : 'text-gray-400',
                )}
              />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search name, zone, or status…"
                className={cn(hospInputClass(shell), 'pl-9 min-h-[44px]')}
                aria-label="Search tables"
              />
            </div>
          )}

          {managing && isAdmin && !empty && (
            <p className={cn('text-xs', hospSubClass(shell))}>
              Manage mode — select tables to bulk-delete or cancel busy orders. Tap Done managing to take orders again.
            </p>
          )}
        </div>

        {empty ? (
          <div className={cn(hospCardClass(shell), 'p-8 text-center space-y-4')}>
            <div>
              <p
                className={cn(
                  'font-bold text-lg',
                  shell === 'desktopGlass' && 'dg-ink',
                  shell === 'capGlass' && 'dg-m-ink',
                  shell === 'classic' && 'text-gray-900',
                )}
              >
                No tables yet
              </p>
              <p className={cn('text-sm mt-1 max-w-sm mx-auto', hospSubClass(shell))}>
                {isAdmin
                  ? 'Add your first table (T1, Garden-2, Window-1…). Waiters will see them here immediately.'
                  : 'Ask the hotel owner (Admin) to add tables on Floor.'}
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                className={cn(hospPrimaryBtn(shell), 'min-w-[10rem]')}
                onClick={() => openAdd('T1')}
              >
                <Plus size={16} className="mr-1.5" /> Add table
              </button>
            )}
          </div>
        ) : filtered.length === 0 ? (
          <div className={cn(hospCardClass(shell), 'p-8 text-center', hospSubClass(shell))}>No tables match</div>
        ) : (
          byZone.map(([zone, zoneTables]) => (
            <section key={zone}>
              <h2 className={cn(hospEyebrowClass(shell), 'mb-2')}>{zone}</h2>
              <div
                className={cn(
                  'grid gap-3',
                  shell === 'capGlass' ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6',
                )}
              >
                {zoneTables.map(t => (
                  <div
                    key={t.id}
                    className={cn(
                      'aspect-square border-2 p-3 text-left flex flex-col justify-between transition',
                      'rounded-2xl',
                      STATUS_CLASS[shell][t.status] || '',
                      managing && selectedIds.has(t.id) && 'ring-2 ring-[var(--dg-primary)]',
                    )}
                  >
                    {isAdmin && managing && (
                      <label className="flex items-center gap-2 mb-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(t.id)}
                          onChange={() => toggleSelected(t.id)}
                          aria-label={`Select ${t.name}`}
                        />
                        <span className={cn('text-[10px] font-bold uppercase', hospSubClass(shell))}>Select</span>
                      </label>
                    )}
                    <button
                      type="button"
                      className="flex-1 text-left active:scale-[0.98] min-h-0"
                      onClick={() => {
                        if (managing && isAdmin) {
                          toggleSelected(t.id);
                        } else {
                          setSelected(t);
                        }
                      }}
                    >
                      <div
                        className={cn(
                          'text-xl font-bold tracking-tight',
                          shell === 'desktopGlass' && 'dg-ink',
                          shell === 'capGlass' && 'dg-m-ink',
                        )}
                      >
                        {t.name}
                      </div>
                      <div className={cn('text-xs', hospSubClass(shell))}>{t.seats} seats</div>
                      <div
                        className={cn(
                          'text-[10px] font-bold uppercase mt-2',
                          shell === 'classic' ? 'text-brand-dark' : 'text-[var(--dg-primary)]',
                        )}
                      >
                        {t.status}
                      </div>
                      {t.open_items > 0 && (
                        <div className={cn('text-xs', hospSubClass(shell))}>{t.open_items} open items</div>
                      )}
                    </button>
                    {isAdmin && managing && (
                      <div className="flex gap-1.5 mt-2">
                        <button
                          type="button"
                          className={cn(hospSecondaryBtn(shell), 'flex-1 h-9 min-h-0 px-2')}
                          aria-label={`Edit ${t.name}`}
                          onClick={() =>
                            setTableForm({
                              id: t.id,
                              name: t.name,
                              seats: String(t.seats),
                              zone: t.zone || 'Main',
                            })
                          }
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className={cn(hospDangerBtn(shell), 'h-9 min-h-0 px-2')}
                          aria-label={`Delete ${t.name}`}
                          onClick={() =>
                            setConfirm({
                              title: 'Delete table?',
                              message: `Remove “${t.name}”?`,
                              targets: [t],
                              kind: 'delete',
                              onYes: async () => {
                                await hospApi.deleteTable(t.id);
                                toast('Table deleted', 'success');
                              },
                            })
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))
        )}
      </fieldset>

      {selected && !managing && (
        <TableOrderDrawer table={selected} onClose={() => setSelected(null)} onChanged={() => void load()} />
      )}

      {tableForm && (
        <AppModal
          title={tableForm.id ? 'Edit table' : 'Add table'}
          size="md"
          closeDisabled={saving}
          onClose={() => {
            if (!savePending.current) setTableForm(null);
          }}
        >
          {feed.notice && <p role="alert">{feed.notice}</p>}
          <form
            className="floor-table-editor"
            onSubmit={e => {
              e.preventDefault();
              void saveTable();
            }}
          >
            <fieldset disabled={saving}>
              <legend className="sr-only">Table details</legend>
              <label className="business-field">
                Name / number
                <input
                  required
                  value={tableForm.name}
                  onChange={e => setTableForm({ ...tableForm, name: e.target.value })}
                  placeholder="T1, Garden-2"
                />
              </label>
              <label className="business-field">
                Seats
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={tableForm.seats}
                  onChange={e => setTableForm({ ...tableForm, seats: e.target.value })}
                />
              </label>
              <label className="business-field">
                Zone
                <input
                  value={tableForm.zone}
                  onChange={e => setTableForm({ ...tableForm, zone: e.target.value })}
                  placeholder="Main"
                />
              </label>
              <button type="submit" disabled={feed.unavailable} className={hospPrimaryBtn(shell)}>
                {saving ? 'Saving…' : 'Save table'}
              </button>
            </fieldset>
          </form>
        </AppModal>
      )}

      {confirm && (
        <AppModal
          title={confirm.title}
          closeDisabled={feed.busy}
          onClose={() => {
            if (!feed.busy) setConfirm(null);
          }}
          size="md"
        >
          <p>{confirm.message}</p>
          <ul className="floor-confirm-targets">
            {confirm.targets.map(table => (
              <li key={table.id}>
                {table.name} · {table.zone}
              </li>
            ))}
          </ul>
          {feed.notice && <p role="alert">{feed.notice}</p>}
          {feed.error && <p role="alert">Close this dialog and retry the floor refresh before continuing.</p>}
          <button
            type="button"
            className={hospDangerBtn(shell)}
            disabled={feed.unavailable}
            onClick={() => void runConfirmed()}
          >
            {feed.busy ? 'Working…' : confirm.confirmLabel || 'Delete'}
          </button>
        </AppModal>
      )}

      {csvImportOpen && (
        <CsvImport
          itemLabel="tables"
          templateName="hotel-tables"
          columns={[
            { key: 'name', label: 'Table name', required: true },
            { key: 'seats', label: 'Seats' },
            { key: 'zone', label: 'Zone' },
          ]}
          onClose={() => {
            if (savePending.current) return;
            setCsvImportOpen(false);
            void load();
          }}
          onImport={async rows => {
            if (!isAdmin || savePending.current) return { success: 0, errors: ['Import is unavailable'] };
            savePending.current = true;
            setSaving(true);
            try {
              const result = await hospApi.importTablesBatch(
                rows.map(r => ({
                  name: r.name,
                  seats: r.seats || '4',
                  zone: r.zone || 'Main',
                })),
              );
              return { success: result.success, errors: result.errors || [] };
            } catch (err) {
              return {
                success: 0,
                uncertain: true,
                errors: [
                  err instanceof Error
                    ? err.message
                    : 'Import result could not be confirmed. Review the floor before retrying.',
                ],
              };
            } finally {
              savePending.current = false;
              setSaving(false);
            }
          }}
        />
      )}
    </div>
  );
}
