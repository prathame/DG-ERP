import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Plus, Pencil, Trash2, RefreshCw, Upload } from 'lucide-react';
import { useToast } from '../../components/ui/Toast';
import { AppModal } from '../../components/ui';
import { isMobileAppShell, isElectronAppShell } from '../../lib/mobileAppShell';
import { WebMenuLayout } from '../../../apps/web/features/hospitality/WebMenuLayout';
import { DesktopMenuLayout } from '../../../apps/desktop/src/features/hospitality/DesktopMenuLayout';
import { MobileMenuLayout } from '../../../apps/mobile/src/features/hospitality/MobileMenuLayout';
import { CsvImport } from '../../components/ui/CsvImport';
import { cn, exportToCsv } from '../../lib/utils';
import { hospApi, type HospMenuItem } from './hospApi';
import {
  useHospShell,
  hospPageClass,
  hospEyebrowClass,
  hospTitleClass,
  hospSubClass,
  hospCardClass,
  hospPrimaryBtn,
  hospSecondaryBtn,
  hospDangerBtn,
  hospInputClass,
  hospChipActive,
  hospChipIdle,
} from './hospUi';

type AdminTab = 'menu' | 'modifiers';

type Category = { id: string; name: string; sort_order: number };
type ModGroup = {
  id: string;
  name: string;
  required: boolean;
  max_select: number;
  modifiers: Array<{ id: string; name: string; price_delta: number }>;
};

export function HospitalityMenuAdminView() {
  const shell = useHospShell();
  const Layout = isMobileAppShell() ? MobileMenuLayout : isElectronAppShell() ? DesktopMenuLayout : WebMenuLayout;
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const mounted = useRef(false);
  const reading = useRef(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [availability, setAvailability] = useState('all');
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const { toast } = useToast();
  const [tab, setTab] = useState<AdminTab>('menu');
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<HospMenuItem[]>([]);
  const [groups, setGroups] = useState<ModGroup[]>([]);
  const [activeCat, setActiveCat] = useState<string | 'all'>('all');
  const [confirm, setConfirm] = useState<{ title: string; message: string; onYes: () => Promise<unknown> } | null>(
    null,
  );

  const [itemForm, setItemForm] = useState<{
    id?: string;
    name: string;
    categoryId: string;
    price: string;
    memberPrice: string;
    description: string;
    available: boolean;
    modifierGroupIds: string[];
  } | null>(null);
  const [catForm, setCatForm] = useState<{ id?: string; name: string; sortOrder: string } | null>(null);
  const [groupForm, setGroupForm] = useState<{
    id?: string;
    name: string;
    required: boolean;
    maxSelect: string;
  } | null>(null);
  const [modForm, setModForm] = useState<{
    groupId: string;
    id?: string;
    name: string;
    priceDelta: string;
  } | null>(null);
  const [csvKind, setCsvKind] = useState<'menu' | 'modifiers' | null>(null);

  const load = useCallback(async () => {
    if (reading.current) return;
    reading.current = true;
    setLoading(true);
    try {
      const [menu, cats, mods] = await Promise.all([hospApi.menu(), hospApi.categories(), hospApi.modifierGroups()]);
      if (!mounted.current) return;
      setLoadError('');
      setItems(menu.items);
      setCategories(cats.categories);
      setActiveCat(current => (current === 'all' || cats.categories.some(cat => cat.id === current) ? current : 'all'));
      setGroups(mods.groups as ModGroup[]);
    } catch (e) {
      if (mounted.current) setLoadError(e instanceof Error ? e.message : 'Failed to load menu');
    } finally {
      reading.current = false;
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visibleItems = useMemo(
    () =>
      items
        .filter(i => activeCat === 'all' || i.category_id === activeCat)
        .filter(
          i => !query.trim() || `${i.name} ${i.description || ''}`.toLowerCase().includes(query.trim().toLowerCase()),
        )
        .filter(
          i => availability === 'all' || (availability === 'available' ? i.available !== false : i.available === false),
        ),
    [items, activeCat, query, availability],
  );

  async function save(write: () => Promise<unknown>, done: () => void) {
    if (pending.current || loading || loadError) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await write();
      if (mounted.current) {
        done();
        await load();
      }
    } catch (e) {
      if (mounted.current)
        setError(`${e instanceof Error ? e.message : 'Save failed'}. Review the catalog before retrying.`);
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  const catName = (id: string) => categories.find(c => c.id === id)?.name || '—';

  return (
    <div className={cn(hospPageClass(shell), 'menu-workspace')}>
      {loadError && (
        <div role="alert">
          Catalog could not be refreshed. {loadError}{' '}
          <button
            type="button"
            className={hospSecondaryBtn(shell)}
            disabled={loading || busy}
            onClick={() => void load()}
          >
            Retry catalog
          </button>
        </div>
      )}
      <fieldset disabled={busy || loading || !!loadError} className="menu-controls">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className={hospEyebrowClass(shell)}>Hospitality</p>
            <h1 className={hospTitleClass(shell)}>Menu</h1>
            <p className={hospSubClass(shell)}>Dishes, prices, and toppings — tables are managed on Floor</p>
          </div>
          <div className="flex gap-2 flex-wrap">
            {tab === 'menu' ? (
              <>
                <button type="button" className={hospSecondaryBtn(shell)} onClick={() => setCsvKind('menu')}>
                  <Upload size={14} className="mr-1" /> Import dishes
                </button>
                <button
                  type="button"
                  className={hospSecondaryBtn(shell)}
                  disabled={!items.length}
                  onClick={() =>
                    exportToCsv(
                      items.map(it => ({
                        category: catName(it.category_id),
                        name: it.name,
                        description: it.description || '',
                        price: it.price,
                        memberPrice: it.member_price ?? '',
                        available: it.available === false ? 'N' : 'Y',
                        modifierGroups: (it.modifierGroups || [])
                          .map(g => g.name)
                          .filter(Boolean)
                          .join('|'),
                      })),
                      'hotel-menu-items',
                    )
                  }
                >
                  <Download size={14} className="mr-1" /> Export dishes
                </button>
              </>
            ) : (
              <>
                <button type="button" className={hospSecondaryBtn(shell)} onClick={() => setCsvKind('modifiers')}>
                  <Upload size={14} className="mr-1" /> Import modifiers
                </button>
                <button
                  type="button"
                  className={hospSecondaryBtn(shell)}
                  disabled={!groups.length}
                  onClick={() =>
                    exportToCsv(
                      groups.flatMap(g =>
                        (g.modifiers.length ? g.modifiers : [{ id: '', name: '', price_delta: 0 }]).map(m => ({
                          groupName: g.name,
                          required: g.required ? 'Y' : 'N',
                          maxSelect: g.max_select,
                          modifierName: m.name,
                          priceDelta: m.price_delta,
                        })),
                      ),
                      'hotel-modifiers',
                    )
                  }
                >
                  <Download size={14} className="mr-1" /> Export modifiers
                </button>
              </>
            )}
            <button type="button" className={hospSecondaryBtn(shell)} onClick={() => void load()} disabled={loading}>
              <RefreshCw size={14} className="mr-1.5" />
              Refresh
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Menu sections">
          {(
            [
              { id: 'menu' as const, label: 'Dishes' },
              { id: 'modifiers' as const, label: 'Modifiers' },
            ] as const
          ).map(t => (
            <button
              key={t.id}
              type="button"
              aria-pressed={tab === t.id}
              onClick={() => setTab(t.id)}
              className={tab === t.id ? hospChipActive(shell) : hospChipIdle(shell)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className={cn(hospCardClass(shell), 'p-8 text-center text-sm opacity-60')}>Loading catalog…</div>
        ) : (
          <>
            {tab === 'menu' && (
              <Layout
                categories={
                  <>
                    {/* Category rail */}
                    <aside className={cn(hospCardClass(shell), 'p-3 md:col-span-3 space-y-1')}>
                      <div className="flex justify-between items-center mb-2 px-1">
                        <h2 className="text-xs font-bold uppercase tracking-wide opacity-60">Categories</h2>
                        <button
                          type="button"
                          className={hospSecondaryBtn(shell)}
                          aria-label="Add category"
                          onClick={() => setCatForm({ name: '', sortOrder: String(categories.length) })}
                        >
                          <Plus size={12} />
                        </button>
                      </div>
                      <button
                        type="button"
                        aria-pressed={activeCat === 'all'}
                        onClick={() => setActiveCat('all')}
                        className={cn(
                          'w-full text-left rounded-xl px-3 py-2 text-sm font-semibold',
                          activeCat === 'all'
                            ? 'bg-[var(--dg-primary)]/15 text-[var(--dg-primary)]'
                            : 'hover:bg-black/5',
                        )}
                      >
                        All dishes
                      </button>
                      {categories.map(c => (
                        <div key={c.id} className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-pressed={activeCat === c.id}
                            onClick={() => setActiveCat(c.id)}
                            className={cn(
                              'flex-1 text-left rounded-xl px-3 py-2 text-sm font-semibold',
                              activeCat === c.id
                                ? 'bg-[var(--dg-primary)]/15 text-[var(--dg-primary)]'
                                : 'hover:bg-black/5',
                            )}
                          >
                            {c.name}
                          </button>
                          <button
                            type="button"
                            className="p-1.5 opacity-40 hover:opacity-100"
                            aria-label={`Edit category ${c.name}`}
                            onClick={() => setCatForm({ id: c.id, name: c.name, sortOrder: String(c.sort_order ?? 0) })}
                          >
                            <Pencil size={12} />
                          </button>
                          <button
                            aria-label={`Delete category ${c.name}`}
                            type="button"
                            className="p-1.5 opacity-40 hover:opacity-100 text-rose-600"
                            onClick={() =>
                              setConfirm({
                                title: 'Delete category?',
                                message: `Delete “${c.name}” and its items?`,
                                onYes: () => hospApi.deleteCategory(c.id),
                              })
                            }
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                      {!categories.length && (
                        <p className="text-xs opacity-50 px-2 py-4">Add a category to start building the menu.</p>
                      )}
                    </aside>
                  </>
                }
                catalog={
                  <>
                    {/* Dish cards */}
                    <section className="md:col-span-9 space-y-3">
                      <div className="flex justify-between items-center gap-2">
                        <h2 className="font-bold text-sm">
                          {activeCat === 'all' ? 'All dishes' : catName(activeCat)}
                          <span className="font-normal opacity-50 ml-2">{visibleItems.length}</span>
                        </h2>
                        <button
                          type="button"
                          className={hospPrimaryBtn(shell)}
                          disabled={!categories.length}
                          onClick={() =>
                            setItemForm({
                              name: '',
                              categoryId: activeCat !== 'all' ? activeCat : categories[0]?.id || '',
                              price: '',
                              memberPrice: '',
                              description: '',
                              available: true,
                              modifierGroupIds: [],
                            })
                          }
                        >
                          <Plus size={14} className="mr-1" /> Add dish
                        </button>
                      </div>

                      <div className="menu-filters">
                        <label className="business-field">
                          Search dishes
                          <input
                            type="search"
                            value={query}
                            onChange={e => setQuery(e.target.value)}
                            placeholder="Name or description"
                          />
                        </label>
                        <label className="business-field">
                          Availability
                          <select value={availability} onChange={e => setAvailability(e.target.value)}>
                            <option value="all">All dishes</option>
                            <option value="available">Available</option>
                            <option value="off">Off menu</option>
                          </select>
                        </label>
                      </div>
                      <div className="menu-dishes">
                        {visibleItems.map(it => (
                          <article key={it.id} className={cn(hospCardClass(shell), 'p-4 flex flex-col gap-2')}>
                            <div className="flex justify-between gap-2 items-start">
                              <div>
                                <h3 className="font-bold text-sm leading-snug">{it.name}</h3>
                                <p className={cn('text-xs', hospSubClass(shell))}>{catName(it.category_id)}</p>
                              </div>
                              <p className="text-base font-bold shrink-0">
                                ₹{Number(it.price).toLocaleString('en-IN')}
                              </p>
                            </div>
                            {it.description && (
                              <p className={cn('text-xs line-clamp-2', hospSubClass(shell))}>{it.description}</p>
                            )}
                            <div className="flex flex-wrap gap-1.5 mt-auto pt-1">
                              {it.available === false && (
                                <span className="text-[10px] font-bold uppercase tracking-wide rounded-md px-1.5 py-0.5 bg-rose-100 text-rose-700">
                                  Off menu
                                </span>
                              )}
                              {(it.modifierGroups?.length ?? 0) > 0 && (
                                <span className="text-[10px] font-bold uppercase tracking-wide rounded-md px-1.5 py-0.5 bg-black/5 opacity-70">
                                  {it.modifierGroups.length} mod
                                </span>
                              )}
                            </div>
                            <div className="flex gap-2 pt-1">
                              <button
                                type="button"
                                className={cn(hospSecondaryBtn(shell), 'flex-1')}
                                aria-label={`Edit dish ${it.name}`}
                                onClick={() =>
                                  setItemForm({
                                    id: it.id,
                                    name: it.name,
                                    categoryId: it.category_id,
                                    price: String(it.price),
                                    memberPrice: it.member_price != null ? String(it.member_price) : '',
                                    description: it.description || '',
                                    available: it.available !== false,
                                    modifierGroupIds: (it.modifierGroups || []).map(g => g.id),
                                  })
                                }
                              >
                                <Pencil size={14} className="mr-1" /> Edit
                              </button>
                              <button
                                aria-label={`Delete dish ${it.name}`}
                                type="button"
                                className={hospDangerBtn(shell)}
                                onClick={() =>
                                  setConfirm({
                                    title: 'Delete dish?',
                                    message: `Remove “${it.name}” from the menu?`,
                                    onYes: () => hospApi.deleteMenuItem(it.id),
                                  })
                                }
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                      {!visibleItems.length && (
                        <div className={cn(hospCardClass(shell), 'p-10 text-center text-sm opacity-50')}>
                          {query || availability !== 'all' ? 'No dishes match these filters' : 'No dishes here yet'}
                        </div>
                      )}
                    </section>
                  </>
                }
              />
            )}

            {tab === 'modifiers' && (
              <section className={cn(hospCardClass(shell), 'p-4 space-y-4')}>
                <div className="flex justify-between items-center">
                  <h2 className="font-bold text-sm">Modifier groups</h2>
                  <button
                    type="button"
                    className={hospPrimaryBtn(shell)}
                    onClick={() => setGroupForm({ name: '', required: false, maxSelect: '3' })}
                  >
                    <Plus size={14} className="mr-1" /> Add group
                  </button>
                </div>
                {groups.map(g => (
                  <div key={g.id} className="rounded-xl border border-black/5 p-3 space-y-2">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <p className="font-semibold text-sm">{g.name}</p>
                        <p className="text-xs opacity-50">
                          {g.required ? 'Required' : 'Optional'} · max {g.max_select}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          className={hospSecondaryBtn(shell)}
                          aria-label={`Edit group ${g.name}`}
                          onClick={() =>
                            setGroupForm({
                              id: g.id,
                              name: g.name,
                              required: !!g.required,
                              maxSelect: String(g.max_select),
                            })
                          }
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className={hospSecondaryBtn(shell)}
                          aria-label={`Add option to ${g.name}`}
                          onClick={() => setModForm({ groupId: g.id, name: '', priceDelta: '0' })}
                        >
                          <Plus size={14} />
                        </button>
                        <button
                          aria-label={`Delete group ${g.name}`}
                          type="button"
                          className={hospDangerBtn(shell)}
                          onClick={() =>
                            setConfirm({
                              title: 'Delete group?',
                              message: `Remove “${g.name}”?`,
                              onYes: () => hospApi.deleteModifierGroup(g.id),
                            })
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    <ul className="pl-2 space-y-1">
                      {(g.modifiers || []).map(m => (
                        <li key={m.id} className="flex justify-between text-sm items-center gap-2">
                          <span>
                            {m.name}{' '}
                            <span className="opacity-50">
                              {Number(m.price_delta) >= 0 ? '+' : ''}₹{Number(m.price_delta).toLocaleString('en-IN')}
                            </span>
                          </span>
                          <div className="flex gap-1">
                            <button
                              type="button"
                              className={hospSecondaryBtn(shell)}
                              aria-label={`Edit option ${m.name}`}
                              onClick={() =>
                                setModForm({
                                  groupId: g.id,
                                  id: m.id,
                                  name: m.name,
                                  priceDelta: String(m.price_delta),
                                })
                              }
                            >
                              <Pencil size={12} />
                            </button>
                            <button
                              aria-label={`Delete option ${m.name}`}
                              type="button"
                              className={hospDangerBtn(shell)}
                              onClick={() =>
                                setConfirm({
                                  title: 'Delete option?',
                                  message: `Remove “${m.name}”?`,
                                  onYes: () => hospApi.deleteModifier(m.id),
                                })
                              }
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                {!groups.length && <p className="text-sm opacity-50 text-center py-6">No modifier groups yet</p>}
              </section>
            )}
          </>
        )}
      </fieldset>

      {itemForm && (
        <Modal
          title={itemForm.id ? 'Edit dish' : 'Add dish'}
          busy={busy}
          error={error}
          onClose={() => {
            setError('');
            setItemForm(null);
          }}
        >
          <label htmlFor="menu-field-1" className="block text-xs font-bold opacity-60 mb-1">
            Name
          </label>
          <input
            id="menu-field-1"
            className={hospInputClass(shell)}
            value={itemForm.name}
            onChange={e => setItemForm({ ...itemForm, name: e.target.value })}
          />
          <label htmlFor="menu-field-2" className="block text-xs font-bold opacity-60 mb-1 mt-3">
            Category
          </label>
          <select
            id="menu-field-2"
            className={hospInputClass(shell)}
            value={itemForm.categoryId}
            onChange={e => setItemForm({ ...itemForm, categoryId: e.target.value })}
          >
            {categories.map(c => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <label htmlFor="menu-field-3" className="block text-xs font-bold opacity-60 mb-1 mt-3">
            Price (₹)
          </label>
          <input
            id="menu-field-3"
            className={hospInputClass(shell)}
            inputMode="decimal"
            value={itemForm.price}
            onChange={e => setItemForm({ ...itemForm, price: e.target.value })}
          />
          <label htmlFor="menu-field-4" className="block text-xs font-bold opacity-60 mb-1 mt-3">
            Member price (₹, optional)
          </label>
          <input
            id="menu-field-4"
            className={hospInputClass(shell)}
            inputMode="decimal"
            value={itemForm.memberPrice}
            onChange={e => setItemForm({ ...itemForm, memberPrice: e.target.value })}
            placeholder="Leave blank to use plan % off"
          />
          <label htmlFor="menu-field-5" className="block text-xs font-bold opacity-60 mb-1 mt-3">
            Description
          </label>
          <input
            id="menu-field-5"
            className={hospInputClass(shell)}
            value={itemForm.description}
            onChange={e => setItemForm({ ...itemForm, description: e.target.value })}
          />
          <label className="flex items-center gap-2 mt-3 text-sm">
            <input
              type="checkbox"
              checked={itemForm.available}
              onChange={e => setItemForm({ ...itemForm, available: e.target.checked })}
            />
            Available on menu
          </label>
          {groups.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-bold opacity-60 mb-2">Modifier groups</p>
              <div className="space-y-1 max-h-32 overflow-y-auto">
                {groups.map(g => (
                  <label key={g.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={itemForm.modifierGroupIds.includes(g.id)}
                      onChange={e => {
                        const ids = e.target.checked
                          ? [...itemForm.modifierGroupIds, g.id]
                          : itemForm.modifierGroupIds.filter(x => x !== g.id);
                        setItemForm({ ...itemForm, modifierGroupIds: ids });
                      }}
                    />
                    {g.name}
                  </label>
                ))}
              </div>
            </div>
          )}
          <button
            type="button"
            className={cn(hospPrimaryBtn(shell), 'w-full mt-4')}
            onClick={() => {
              const price = Number(itemForm.price);
              if (
                !itemForm.name.trim() ||
                !itemForm.price.trim() ||
                !itemForm.categoryId ||
                !Number.isFinite(price) ||
                price < 0
              ) {
                setError('Name, category, and valid price are required');
                return;
              }
              const memberPriceRaw = itemForm.memberPrice.trim();
              const memberPrice = memberPriceRaw === '' ? null : Number(memberPriceRaw);
              if (memberPrice != null && (!Number.isFinite(memberPrice) || memberPrice < 0)) {
                setError('Member price must be a valid amount');
                return;
              }
              const body = {
                name: itemForm.name.trim(),
                categoryId: itemForm.categoryId,
                price,
                memberPrice,
                description: itemForm.description,
                available: itemForm.available,
                modifierGroupIds: itemForm.modifierGroupIds,
              };
              void save(
                () => (itemForm.id ? hospApi.updateMenuItem(itemForm.id, body) : hospApi.createMenuItem(body)),
                () => {
                  toast('Dish saved', 'success');
                  setItemForm(null);
                },
              );
            }}
          >
            Save
          </button>
        </Modal>
      )}

      {catForm && (
        <Modal
          title={catForm.id ? 'Edit category' : 'Add category'}
          busy={busy}
          error={error}
          onClose={() => {
            setError('');
            setCatForm(null);
          }}
        >
          <label htmlFor="menu-field-6" className="block text-xs font-bold opacity-60 mb-1">
            Name
          </label>
          <input
            id="menu-field-6"
            className={hospInputClass(shell)}
            value={catForm.name}
            onChange={e => setCatForm({ ...catForm, name: e.target.value })}
          />
          <label htmlFor="menu-field-7" className="block text-xs font-bold opacity-60 mb-1 mt-3">
            Sort order
          </label>
          <input
            id="menu-field-7"
            className={hospInputClass(shell)}
            inputMode="numeric"
            value={catForm.sortOrder}
            onChange={e => setCatForm({ ...catForm, sortOrder: e.target.value })}
          />
          <button
            type="button"
            className={cn(hospPrimaryBtn(shell), 'w-full mt-4')}
            onClick={() => {
              if (!catForm.name.trim()) {
                setError('Name required');
                return;
              }
              const sortOrder = Number(catForm.sortOrder);
              if (!Number.isInteger(sortOrder)) {
                setError('Sort order must be a whole number');
                return;
              }
              const body = { name: catForm.name.trim(), sortOrder };
              void save(
                () => (catForm.id ? hospApi.updateCategory(catForm.id, body) : hospApi.createCategory(body)),
                () => {
                  toast('Category saved', 'success');
                  setCatForm(null);
                },
              );
            }}
          >
            Save
          </button>
        </Modal>
      )}

      {groupForm && (
        <Modal
          title={groupForm.id ? 'Edit group' : 'Add modifier group'}
          busy={busy}
          error={error}
          onClose={() => {
            setError('');
            setGroupForm(null);
          }}
        >
          <label htmlFor="menu-field-8" className="block text-xs font-bold opacity-60 mb-1">
            Name
          </label>
          <input
            id="menu-field-8"
            className={hospInputClass(shell)}
            value={groupForm.name}
            onChange={e => setGroupForm({ ...groupForm, name: e.target.value })}
          />
          <label htmlFor="menu-field-9" className="block text-xs font-bold opacity-60 mb-1 mt-3">
            Max select
          </label>
          <input
            id="menu-field-9"
            className={hospInputClass(shell)}
            inputMode="numeric"
            value={groupForm.maxSelect}
            onChange={e => setGroupForm({ ...groupForm, maxSelect: e.target.value })}
          />
          <label className="flex items-center gap-2 mt-3 text-sm">
            <input
              type="checkbox"
              checked={groupForm.required}
              onChange={e => setGroupForm({ ...groupForm, required: e.target.checked })}
            />
            Required
          </label>
          <button
            type="button"
            className={cn(hospPrimaryBtn(shell), 'w-full mt-4')}
            onClick={() => {
              if (!groupForm.name.trim()) {
                setError('Name required');
                return;
              }
              const maxSelect = Number(groupForm.maxSelect);
              if (!Number.isInteger(maxSelect) || maxSelect < 1) {
                setError('Max select must be a whole number of at least 1');
                return;
              }
              const body = {
                name: groupForm.name.trim(),
                required: groupForm.required,
                maxSelect,
              };
              void save(
                () =>
                  groupForm.id ? hospApi.updateModifierGroup(groupForm.id, body) : hospApi.createModifierGroup(body),
                () => {
                  toast('Group saved', 'success');
                  setGroupForm(null);
                },
              );
            }}
          >
            Save
          </button>
        </Modal>
      )}

      {modForm && (
        <Modal
          title={modForm.id ? 'Edit option' : 'Add option'}
          busy={busy}
          error={error}
          onClose={() => {
            setError('');
            setModForm(null);
          }}
        >
          <label htmlFor="menu-field-10" className="block text-xs font-bold opacity-60 mb-1">
            Name
          </label>
          <input
            id="menu-field-10"
            className={hospInputClass(shell)}
            value={modForm.name}
            onChange={e => setModForm({ ...modForm, name: e.target.value })}
          />
          <label htmlFor="menu-field-11" className="block text-xs font-bold opacity-60 mb-1 mt-3">
            Price delta (₹)
          </label>
          <input
            id="menu-field-11"
            className={hospInputClass(shell)}
            inputMode="decimal"
            value={modForm.priceDelta}
            onChange={e => setModForm({ ...modForm, priceDelta: e.target.value })}
          />
          <button
            type="button"
            className={cn(hospPrimaryBtn(shell), 'w-full mt-4')}
            onClick={() => {
              if (!modForm.name.trim()) {
                setError('Name required');
                return;
              }
              const priceDelta = Number(modForm.priceDelta);
              if (!modForm.priceDelta.trim() || !Number.isFinite(priceDelta)) {
                setError('Enter a valid price delta');
                return;
              }
              const body = { name: modForm.name.trim(), priceDelta };
              void save(
                () =>
                  modForm.id ? hospApi.updateModifier(modForm.id, body) : hospApi.createModifier(modForm.groupId, body),
                () => {
                  toast('Option saved', 'success');
                  setModForm(null);
                },
              );
            }}
          >
            Save
          </button>
        </Modal>
      )}

      {confirm && (
        <Modal
          title={confirm.title}
          busy={busy}
          error={error}
          onClose={() => {
            setError('');
            setConfirm(null);
          }}
        >
          <p>{confirm.message}</p>
          <button
            type="button"
            className={hospDangerBtn(shell)}
            onClick={() =>
              void save(confirm.onYes, () => {
                toast('Deleted', 'success');
                setConfirm(null);
              })
            }
          >
            Delete
          </button>
        </Modal>
      )}

      {csvKind === 'menu' && (
        <CsvImport
          itemLabel="dishes"
          templateName="hotel-menu-items"
          hint="Missing modifier groups will be created automatically (you can add options later on the Modifiers tab)."
          columns={[
            { key: 'category', label: 'Category', required: true },
            { key: 'name', label: 'Dish name', required: true },
            { key: 'description', label: 'Description' },
            { key: 'price', label: 'Price', required: true },
            { key: 'memberPrice', label: 'Member price' },
            { key: 'available', label: 'Available (Y/N)' },
            { key: 'modifierGroups', label: 'Modifier groups (pipe-separated)' },
          ]}
          onClose={() => {
            if (pending.current) return;
            setCsvKind(null);
            void load();
          }}
          onImport={async rows => {
            if (pending.current) return { success: 0, errors: ['An import is already running'] };
            pending.current = true;
            setBusy(true);
            try {
              const result = await hospApi.importMenuItemsBatch(rows);
              return {
                success: result.success,
                errors: result.errors || [],
                ...(result.createdModifierGroups?.length
                  ? { createdModifierGroups: result.createdModifierGroups }
                  : {}),
              };
            } catch (err) {
              return {
                success: 0,
                uncertain: true,
                errors: [err instanceof Error ? err.message : 'Import failed. Review the catalog before retrying.'],
              };
            } finally {
              pending.current = false;
              if (mounted.current) setBusy(false);
            }
          }}
        />
      )}

      {csvKind === 'modifiers' && (
        <CsvImport
          itemLabel="modifiers"
          templateName="hotel-modifiers"
          columns={[
            { key: 'groupName', label: 'Group name', required: true },
            { key: 'required', label: 'Required (Y/N)' },
            { key: 'maxSelect', label: 'Max select' },
            { key: 'modifierName', label: 'Option name', required: true },
            { key: 'priceDelta', label: 'Price delta' },
          ]}
          onClose={() => {
            if (pending.current) return;
            setCsvKind(null);
            void load();
          }}
          onImport={async rows => {
            if (pending.current) return { success: 0, errors: ['An import is already running'] };
            pending.current = true;
            setBusy(true);
            try {
              const result = await hospApi.importModifiersBatch(rows);
              return { success: result.success, errors: result.errors || [] };
            } catch (err) {
              return {
                success: 0,
                uncertain: true,
                errors: [err instanceof Error ? err.message : 'Import failed. Review the catalog before retrying.'],
              };
            } finally {
              pending.current = false;
              if (mounted.current) setBusy(false);
            }
          }}
        />
      )}
    </div>
  );
}

function Modal({
  title,
  onClose,
  children,
  busy,
  error,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  busy: boolean;
  error: string;
}) {
  return (
    <AppModal
      title={title}
      onClose={() => {
        if (!busy) onClose();
      }}
      closeDisabled={busy}
    >
      {error && (
        <p role="alert" className="mb-3">
          {error}
        </p>
      )}
      <fieldset disabled={busy}>{children}</fieldset>
      {busy && <p role="status">Saving changes…</p>}
    </AppModal>
  );
}
