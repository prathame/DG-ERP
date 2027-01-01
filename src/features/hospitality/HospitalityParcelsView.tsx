import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { AppModal } from '../../components/ui';
import { useHospitalityFeed } from './useHospitalityFeed';
import { isMobileAppShell, isElectronAppShell } from '../../lib/mobileAppShell';
import { WebParcelsLayout } from '../../../apps/web/features/hospitality/WebParcelsLayout';
import { DesktopParcelsLayout } from '../../../apps/desktop/src/features/hospitality/DesktopParcelsLayout';
import { MobileParcelsLayout } from '../../../apps/mobile/src/features/hospitality/MobileParcelsLayout';
import { useToast } from '../../components/ui/Toast';
import { session } from '../../lib/session';
import { cn } from '../../lib/utils';
import { hospApi, type HospMenuItem, type HospOrderDetail } from './hospApi';
import { OrderMemberDiscountPanel } from './OrderMemberDiscountPanel';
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
} from './hospUi';

function isHotelAdminRole(): boolean {
  const role = String((session.getUser() as { role?: string } | null)?.role || '');
  return role === 'Admin' || role === 'Super Admin';
}

const readParcels = async () => (await hospApi.parcels()).parcels;

export function HospitalityParcelsView() {
  const shell = useHospShell();
  const Layout = isMobileAppShell()
    ? MobileParcelsLayout
    : isElectronAppShell()
      ? DesktopParcelsLayout
      : WebParcelsLayout;
  const { toast } = useToast();
  const canMarkPaid = isHotelAdminRole();
  const isAdmin = canMarkPaid;
  const feed = useHospitalityFeed(readParcels, [], 4000);
  const parcels = feed.data;
  const loading = !feed.loaded && feed.refreshing;
  const loadParcels = feed.refresh;
  const [error, setError] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [detail, setDetail] = useState<HospOrderDetail | null>(null);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [menu, setMenu] = useState<HospMenuItem[]>([]);
  const [catId, setCatId] = useState<string | null>(null);
  const [picking, setPicking] = useState<HospMenuItem | null>(null);
  const [selectedMods, setSelectedMods] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [memberBusy, setMemberBusy] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [detailVersion, setDetailVersion] = useState(0);
  const locked = busy || memberBusy || detailLoading;
  const unavailable = locked || feed.unavailable || !!detailError;
  const [newOpen, setNewOpen] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmBulk, setConfirmBulk] = useState<string[] | null>(null);
  const [query, setQuery] = useState('');
  const visibleParcels = parcels.filter(parcel =>
    [parcel.label, parcel.customer_name, parcel.customer_phone].some(value =>
      value?.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );

  useEffect(() => {
    let active = true;
    if (!activeId) {
      setDetail(null);
      setDetailError('');
      return;
    }
    setDetail(null);
    setDetailLoading(true);
    setDetailError('');
    Promise.all([hospApi.order(activeId), hospApi.menu()])
      .then(([ord, m]) => {
        if (!active) return;
        setDetail(ord);
        setCategories(m.categories);
        setMenu(m.items.filter(i => i.available !== false));
        setCatId(m.categories[0]?.id ?? null);
      })
      .catch(e => {
        if (active) setDetailError(e instanceof Error ? e.message : 'Could not load parcel');
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeId, detailVersion]);

  function selectParcel(id: string | null) {
    if (pending.current || memberBusy || id === activeId) return;
    setDetail(null);
    setPicking(null);
    setSelectedMods([]);
    setError('');
    setActiveId(id);
  }

  async function runAction(action: () => Promise<void>) {
    if (pending.current || unavailable) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(`${e instanceof Error ? e.message : 'Action failed'}. Review the order before retrying.`);
      if (activeId) setDetailVersion(v => v + 1);
    } finally {
      pending.current = false;
      setBusy(false);
      loadParcels();
    }
  }

  const filtered = useMemo(() => menu.filter(m => (catId == null ? true : m.category_id === catId)), [menu, catId]);

  async function createParcel() {
    await runAction(async () => {
      const phone = guestPhone.trim();
      let created = await hospApi.createParcel({
        customerName: guestName.trim(),
        customerPhone: phone,
      });
      // Attach only when membership is currently valid (active + date + plan)
      if (phone) {
        try {
          const lookup = await hospApi.lookupMember(phone);
          if (lookup.valid && lookup.member) {
            created = await hospApi.setOrderMember(created.order.id, lookup.member.id);
          }
        } catch {
          /* guest fields already saved on create */
        }
      }
      setNewOpen(false);
      setGuestName('');
      setGuestPhone('');
      setActiveId(created.order.id);
      setDetail(created);
    });
  }

  async function addItem() {
    if (!detail || !picking || detail.order.status !== 'open') return;
    if (!Number.isInteger(qty) || qty < 1) {
      setError('Enter a whole quantity of at least 1');
      return;
    }
    for (const g of picking.modifierGroups) {
      if (!g.required) continue;
      if (!selectedMods.some(id => g.modifiers.some(m => m.id === id))) {
        setError(`Choose ${g.name}`);
        return;
      }
    }
    await runAction(async () => {
      const next = await hospApi.addItem(detail.order.id, {
        menuItemId: picking.id,
        qty,
        notes,
        modifierIds: selectedMods,
      });
      setDetail(next);
      setPicking(null);
      setSelectedMods([]);
      setNotes('');
      setQty(1);
      setError('');
    });
  }

  async function cancelParcels(ids: string[]) {
    if (!isAdmin || !ids.length) return;
    if (ids.some(id => !parcels.some(parcel => parcel.id === id))) {
      setError('Parcel availability changed. Review your selection.');
      setConfirmBulk(null);
      return;
    }
    await runAction(async () => {
      const r = await hospApi.bulkCancelOrders({ orderIds: ids });
      toast(
        r.errors.length
          ? `Cancelled ${r.cancelled}; ${r.errors.length} failed. Review the refreshed list.`
          : `Cancelled ${r.cancelled} parcel(s)`,
        r.errors.length ? 'error' : 'success',
      );
      setSelectedIds(new Set());
      setSelecting(false);
      setConfirmBulk(null);
      if (activeId && ids.includes(activeId)) {
        setActiveId(null);
        setDetail(null);
      }
    });
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 opacity-50">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className={cn(hospPageClass(shell), 'parcel-workspace')}>
      <fieldset disabled={locked} className="parcel-controls">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className={hospEyebrowClass(shell)}>Hospitality</p>
            <h1 className={hospTitleClass(shell)}>Parcels</h1>
            <p className={hospSubClass(shell)}>Takeaway / pickup counter — no table needed</p>
          </div>
          <div className="flex gap-2 flex-wrap">
            {isAdmin && parcels.length > 0 && (
              <button
                type="button"
                className={selecting ? hospPrimaryBtn(shell) : hospSecondaryBtn(shell)}
                onClick={() => {
                  setSelecting(s => !s);
                  setSelectedIds(new Set());
                }}
              >
                {selecting ? 'Done selecting' : 'Select to cancel'}
              </button>
            )}
            {selecting && selectedIds.size > 0 && (
              <button
                type="button"
                className={hospDangerBtn(shell)}
                disabled={unavailable}
                onClick={() => setConfirmBulk([...selectedIds])}
              >
                Cancel selected ({selectedIds.size})
              </button>
            )}
            <button type="button" className={hospSecondaryBtn(shell)} disabled={feed.refreshing} onClick={loadParcels}>
              <RefreshCw size={14} className="mr-1.5" />
              Refresh
            </button>
            <button
              type="button"
              className={hospPrimaryBtn(shell)}
              disabled={unavailable}
              onClick={() => setNewOpen(true)}
            >
              <Plus size={14} className="mr-1" /> New parcel
            </button>
          </div>
        </div>

        {error && <p role="alert">{error}</p>}
        {feed.error && <p role="alert">Could not refresh parcels. {feed.error} Use Refresh to retry.</p>}
        <label className="business-field">
          Find a parcel
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Order, guest or phone"
          />
        </label>

        <Layout
          active={!!activeId}
          busy={locked}
          onBack={() => selectParcel(null)}
          list={
            <section className={cn(hospCardClass(shell), 'p-3 space-y-2 lg:col-span-2')}>
              <h2 className="text-sm font-bold px-1">Open / billed</h2>
              {visibleParcels.length === 0 ? (
                <p className={cn('text-sm py-8 text-center', hospSubClass(shell))}>
                  {query ? 'No matching parcels' : 'No open parcels'}
                </p>
              ) : (
                <ul className="space-y-2">
                  {visibleParcels.map(p => (
                    <li key={p.id}>
                      <div
                        className={cn(
                          'w-full rounded-xl px-3 py-3 border transition flex items-start gap-2',
                          activeId === p.id
                            ? 'border-[var(--dg-primary)] bg-[var(--dg-primary)]/10'
                            : 'border-black/5 hover:border-black/15',
                          selecting && selectedIds.has(p.id) && 'ring-2 ring-[var(--dg-primary)]',
                        )}
                      >
                        {selecting && (
                          <input
                            type="checkbox"
                            className="mt-1 shrink-0"
                            checked={selectedIds.has(p.id)}
                            onChange={() => {
                              setSelectedIds(prev => {
                                const next = new Set(prev);
                                if (next.has(p.id)) next.delete(p.id);
                                else next.add(p.id);
                                return next;
                              });
                            }}
                            aria-label={`Select ${p.label}`}
                          />
                        )}
                        <button
                          type="button"
                          disabled={selecting || unavailable}
                          onClick={() => selectParcel(p.id)}
                          className="flex-1 text-left min-w-0"
                        >
                          <div className="flex justify-between gap-2">
                            <strong className="text-sm">{p.label}</strong>
                            <span className="text-[10px] font-bold uppercase opacity-60">{p.status}</span>
                          </div>
                          <p className={cn('text-xs mt-0.5', hospSubClass(shell))}>
                            {p.customer_name || 'Guest'}
                            {p.customer_phone ? ` · ${p.customer_phone}` : ''} · {p.item_count} item(s) · ₹
                            {Number(p.total).toLocaleString('en-IN')}
                          </p>
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          }
          detail={
            <section className={cn(hospCardClass(shell), 'p-4 space-y-4 lg:col-span-3 min-h-[320px]')}>
              {detailError && (
                <div role="alert">
                  {detailError}
                  <button
                    type="button"
                    className={hospSecondaryBtn(shell)}
                    onClick={() => setDetailVersion(v => v + 1)}
                  >
                    Retry parcel
                  </button>
                </div>
              )}
              {detailLoading ? (
                <p role="status">Loading parcel…</p>
              ) : !activeId || !detail ? (
                <p className={cn('text-sm py-16 text-center', hospSubClass(shell))}>
                  Select a parcel or create a new one
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap justify-between gap-2 items-start">
                    <div>
                      <h2 className="font-bold text-base">{detail.label || detail.order.token}</h2>
                      <p className={cn('text-sm', hospSubClass(shell))}>
                        {detail.order.customer_name || 'Guest'}
                        {detail.order.customer_phone ? ` · ${detail.order.customer_phone}` : ''} · {detail.order.status}
                      </p>
                    </div>
                    <p className="text-lg font-bold">₹{detail.total.toLocaleString('en-IN')}</p>
                  </div>

                  <OrderMemberDiscountPanel
                    detail={detail}
                    onDetail={setDetail}
                    disabled={busy || !!detailError || detail.order.status !== 'open'}
                    onBusyChange={setMemberBusy}
                  />

                  <ul className="divide-y divide-black/5">
                    {detail.items.map(it => (
                      <li key={it.id} className="py-2 flex justify-between gap-2 text-sm">
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold">
                            {it.qty}× {it.name}
                          </p>
                          {it.modifiers?.length > 0 && (
                            <p className={cn('text-xs', hospSubClass(shell))}>
                              {it.modifiers.map(m => m.name).join(', ')}
                            </p>
                          )}
                          <p className={cn('text-[10px] uppercase font-bold', hospSubClass(shell))}>
                            {it.kitchen_status}
                          </p>
                        </div>
                        <div className="flex items-start gap-2 shrink-0">
                          <span>₹{it.lineTotal.toLocaleString('en-IN')}</span>
                          {detail.order.status === 'open' && it.kitchen_status === 'queued' && (
                            <button
                              type="button"
                              className={cn(hospDangerBtn(shell), 'h-8 min-h-0 px-2')}
                              aria-label={`Remove ${it.name}`}
                              disabled={unavailable}
                              onClick={() =>
                                void runAction(async () => {
                                  setDetail(await hospApi.removeItem(it.id));
                                })
                              }
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                    {!detail.items.length && (
                      <li className={cn('py-4 text-sm text-center', hospSubClass(shell))}>
                        No items yet — add from menu
                      </li>
                    )}
                  </ul>

                  {detail.order.status === 'open' && (
                    <>
                      <div className="flex flex-wrap gap-2">
                        {categories.map(c => (
                          <button
                            key={c.id}
                            type="button"
                            aria-pressed={catId === c.id}
                            onClick={() => setCatId(c.id)}
                            className={catId === c.id ? hospChipActive(shell) : hospChipIdle(shell)}
                          >
                            {c.name}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto">
                        {filtered.map(item => (
                          <button
                            key={item.id}
                            type="button"
                            className={cn(hospSecondaryBtn(shell), 'flex-col h-auto py-2 items-start text-left')}
                            disabled={unavailable}
                            onClick={() => {
                              setPicking(item);
                              setSelectedMods([]);
                              setQty(1);
                              setNotes('');
                            }}
                          >
                            <span className="font-semibold text-xs">{item.name}</span>
                            <span className="text-[11px] opacity-60">
                              ₹{Number(item.price).toLocaleString('en-IN')}
                            </span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}

                  <div className="flex flex-wrap gap-2 pt-2">
                    {detail.order.status === 'open' && (
                      <button
                        type="button"
                        className={hospPrimaryBtn(shell)}
                        disabled={unavailable || !detail.items.length}
                        onClick={() =>
                          void runAction(async () => {
                            setDetail(await hospApi.bill(detail.order.id));
                          })
                        }
                      >
                        Bill
                      </button>
                    )}
                    {(detail.order.status === 'open' || detail.order.status === 'billed') &&
                      (canMarkPaid ? (
                        <button
                          type="button"
                          className={cn(
                            'inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-sm font-bold text-white',
                            shell === 'desktopGlass' && 'rounded-lg bg-emerald-600',
                            shell === 'capGlass' && 'rounded-full h-9 px-3 text-[11px] bg-emerald-600',
                            shell === 'classic' && 'rounded-xl bg-emerald-700',
                          )}
                          disabled={unavailable}
                          onClick={() =>
                            void runAction(async () => {
                              if (!canMarkPaid) return;
                              await hospApi.close(detail.order.id);
                              setActiveId(null);
                              setDetail(null);
                            })
                          }
                        >
                          Payment done
                        </button>
                      ) : (
                        <p className={cn('text-xs self-center', hospSubClass(shell))}>
                          Waiting for Admin to mark payment done…
                        </p>
                      ))}
                    {(detail.order.status === 'open' || detail.order.status === 'billed') &&
                      (isAdmin || (detail.order.status === 'open' && detail.items.length === 0)) && (
                        <button
                          type="button"
                          className={hospDangerBtn(shell)}
                          disabled={unavailable}
                          onClick={() => setConfirmCancel(true)}
                        >
                          Cancel order
                        </button>
                      )}
                  </div>
                </>
              )}
            </section>
          }
        />
      </fieldset>

      {confirmCancel && detail && (
        <AppModal
          title="Cancel parcel?"
          onClose={() => {
            if (!pending.current) setConfirmCancel(false);
          }}
          closeDisabled={busy}
        >
          <p>Void {detail.label || detail.order.token}? Its kitchen tickets will stop showing.</p>
          {error && <p role="alert">{error}</p>}
          <button
            type="button"
            className={hospDangerBtn(shell)}
            disabled={unavailable}
            onClick={() =>
              void runAction(async () => {
                if (!isAdmin && !(detail.order.status === 'open' && detail.items.length === 0)) return;
                await hospApi.cancelOrder(detail.order.id);
                toast('Parcel cancelled', 'success');
                setActiveId(null);
                setDetail(null);
                setConfirmCancel(false);
              })
            }
          >
            {busy ? 'Cancelling…' : 'Cancel order'}
          </button>
        </AppModal>
      )}
      {confirmBulk && (
        <AppModal
          title="Cancel selected parcels?"
          onClose={() => {
            if (!pending.current) setConfirmBulk(null);
          }}
          closeDisabled={busy}
        >
          <p>Void these parcel orders? This cannot be undone.</p>
          <ul>
            {confirmBulk.map(id => (
              <li key={id}>{parcels.find(parcel => parcel.id === id)?.label || id}</li>
            ))}
          </ul>
          {error && <p role="alert">{error}</p>}
          <button
            type="button"
            className={hospDangerBtn(shell)}
            disabled={unavailable}
            onClick={() => void cancelParcels(confirmBulk)}
          >
            {busy ? 'Cancelling…' : 'Cancel selected'}
          </button>
        </AppModal>
      )}

      {newOpen && (
        <AppModal
          title="New parcel"
          onClose={() => {
            if (!pending.current) setNewOpen(false);
          }}
          closeDisabled={busy}
        >
          <fieldset disabled={busy} className="space-y-3">
            {error && <p role="alert">{error}</p>}
            <div>
              <label htmlFor="parcel-guest-name" className="block text-xs font-bold opacity-60 mb-1">
                Guest name
              </label>
              <input
                className={hospInputClass(shell)}
                id="parcel-guest-name"
                value={guestName}
                onChange={e => setGuestName(e.target.value)}
                placeholder="Optional"
              />
            </div>
            <div>
              <label htmlFor="parcel-guest-phone" className="block text-xs font-bold opacity-60 mb-1">
                Phone
              </label>
              <input
                className={hospInputClass(shell)}
                id="parcel-guest-phone"
                type="tel"
                value={guestPhone}
                onChange={e => setGuestPhone(e.target.value)}
                placeholder="Optional"
              />
            </div>
            <button
              type="button"
              className={cn(hospPrimaryBtn(shell), 'w-full')}
              disabled={unavailable}
              onClick={() => void createParcel()}
            >
              Start parcel
            </button>
          </fieldset>
        </AppModal>
      )}

      {picking && detail?.order.status === 'open' && (
        <AppModal
          title={picking.name}
          onClose={() => {
            if (!pending.current) setPicking(null);
          }}
          closeDisabled={busy}
        >
          <fieldset disabled={busy} className="space-y-3">
            {error && <p role="alert">{error}</p>}
            <p className={cn('text-sm', hospSubClass(shell))}>₹{Number(picking.price).toLocaleString('en-IN')}</p>
            {picking.modifierGroups.map(g => (
              <div key={g.id}>
                <p className="text-xs font-bold opacity-60 mb-1">
                  {g.name}
                  {g.required ? ' (required)' : ''}
                </p>
                <div className="flex flex-wrap gap-2">
                  {g.modifiers.map(m => {
                    const on = selectedMods.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        aria-pressed={on}
                        className={on ? hospChipActive(shell) : hospChipIdle(shell)}
                        onClick={() => {
                          setSelectedMods(prev => {
                            if (on) return prev.filter(x => x !== m.id);
                            if (g.maxSelect <= 1) {
                              const others = g.modifiers.map(x => x.id);
                              return [...prev.filter(x => !others.includes(x)), m.id];
                            }
                            const inGroup = prev.filter(id => g.modifiers.some(x => x.id === id));
                            if (inGroup.length >= g.maxSelect) return prev;
                            return [...prev, m.id];
                          });
                        }}
                      >
                        {m.name}
                        {Number(m.price_delta) ? ` +₹${Number(m.price_delta)}` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            <div className="flex gap-2 items-center">
              <label htmlFor="parcel-qty" className="text-xs font-bold opacity-60">
                Qty
              </label>
              <input
                className={cn(hospInputClass(shell), 'w-20')}
                id="parcel-qty"
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={qty}
                onChange={e => setQty(Math.max(1, Number(e.target.value) || 1))}
              />
            </div>
            <input
              className={hospInputClass(shell)}
              aria-label="Kitchen notes"
              placeholder="Notes"
              value={notes}
              onChange={e => setNotes(e.target.value)}
            />
            <button
              type="button"
              className={cn(hospPrimaryBtn(shell), 'w-full')}
              disabled={unavailable}
              onClick={() => void addItem()}
            >
              Add to parcel
            </button>
          </fieldset>
        </AppModal>
      )}
    </div>
  );
}
