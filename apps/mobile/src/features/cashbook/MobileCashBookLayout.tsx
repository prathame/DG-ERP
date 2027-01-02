import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Store,
  Search,
  X,
  Check,
  ChevronDown,
  ArrowDown,
  ArrowUp,
  Receipt,
  Plus,
  Landmark,
  QrCode,
  CreditCard,
  FileText,
  Wallet,
  Trash2,
} from 'lucide-react';
import type { CashBookLayoutProps } from '../../../../../packages/design/cashbook';

// ── helpers ──────────────────────────────────────────────────────────
function fmtINR(n: number) {
  return `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
function toDateOnly(iso: string): string {
  // Handles DATE strings "2027-01-02", ISO "2027-01-02T00:00:00.000Z", or "2027-01-02 00:00:00"
  const m = String(iso).match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : iso;
}
function fmtDateLabel(iso: string) {
  const dOnly = toDateOnly(iso);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dOnly)) return iso;
  try {
    const d = new Date(dOnly + 'T00:00:00');
    if (isNaN(d.getTime())) return dOnly;
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return dOnly;
  }
}
function fmtDateShort(iso: string) {
  const dOnly = toDateOnly(iso);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dOnly)) return iso;
  try {
    const d = new Date(dOnly + 'T00:00:00');
    if (isNaN(d.getTime())) return dOnly;
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return dOnly;
  }
}
function timeFromDate(iso: string) {
  // Expenses are date-only; show the date, not a fake time
  return fmtDateShort(toDateOnly(iso));
}
function PaymentMethodIcon({ method, size = 13 }: { method: string; size?: number }) {
  const m = method.toLowerCase();
  if (m.includes('upi') || m.includes('qr')) return <QrCode size={size} />;
  if (m.includes('bank') || m.includes('transfer')) return <Landmark size={size} />;
  if (m.includes('card')) return <CreditCard size={size} />;
  if (m.includes('cheque') || m.includes('check')) return <FileText size={size} />;
  return <Wallet size={size} />;
}

// ── component ───────────────────────────────────────────────────────
export function MobileCashBookLayout(p: CashBookLayoutProps) {
  const d = p.mobileData;

  const [segFilter, setSegFilter] = useState<'all' | 'in' | 'out'>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [branchSheetOpen, setBranchSheetOpen] = useState(false);
  const [dateSheetOpen, setDateSheetOpen] = useState(false);
  const [fabPos, setFabPos] = useState<{ x: number; y: number } | null>(null);
  const fabRef = useRef<HTMLButtonElement>(null);
  const fabDrag = useRef<{ dragging: boolean; moved: boolean; sx: number; sy: number; sl: number; st: number } | null>(
    null,
  );

  useEffect(() => {
    try {
      const raw = localStorage.getItem('cbm-fab-pos');
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p.x === 'number' && typeof p.y === 'number') setFabPos(p);
      }
    } catch {}
  }, []);
  useEffect(() => {
    if (!fabPos) return;
    try {
      localStorage.setItem('cbm-fab-pos', JSON.stringify(fabPos));
    } catch {}
  }, [fabPos]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setBranchSheetOpen(false);
        setDateSheetOpen(false);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  const canSwitchBranch = !d?.userBranchId || !!d?.visibleBranchIds?.length;
  const displayBranchLabel = useMemo(() => {
    if (!d) return 'All Branches';
    if (d.branchFilter) return d.branchName(d.branchFilter);
    if (d.userBranchId && !d.visibleBranchIds?.length) return d.branchName(d.userBranchId);
    if (d.userBranchId && d.visibleBranchIds?.length)
      return d.branchFilter ? d.branchName(d.branchFilter) : `${d.branchName(d.userBranchId)} + others`;
    return 'All Branches';
  }, [d?.userBranchId, d?.branchFilter, d?.branchName, d?.visibleBranchIds]);

  const dateLabel = useMemo(() => {
    if (!d) return '';
    if (d.from === d.to) return `Today · ${fmtDateShort(d.from)}`;
    return `${fmtDateShort(d.from)} – ${fmtDateShort(d.to)}`;
  }, [d?.from, d?.to]);

  const filteredEntries = useMemo(() => {
    if (!d?.entries) return null;
    const q = searchQuery.trim().toLowerCase();
    return d.entries.filter(e => {
      const dir = e.direction || 'out';
      if (segFilter !== 'all' && dir !== segFilter) return false;
      if (q) {
        const hay =
          `${e.category} ${e.description ?? ''} ${e.notes ?? ''} ${e.paymentMethod} ${d.branchName(e.branchId)} ${e.referenceNumber ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [d.entries, segFilter, searchQuery, d.branchName]);

  const netForVisible = useMemo(() => {
    if (!filteredEntries) return 0;
    return filteredEntries.reduce((acc, e) => acc + (e.direction === 'in' ? e.amount : -e.amount), 0);
  }, [filteredEntries]);

  const summaryLine = useMemo(() => {
    if (!filteredEntries) return '';
    const n = filteredEntries.length;
    const word = n === 1 ? 'entry' : 'entries';
    return `${n} ${word} · Net ${fmtINR(netForVisible)}`;
  }, [filteredEntries, netForVisible]);

  function todayISO() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
  function yesterdayISO() {
    const dt = new Date();
    dt.setDate(dt.getDate() - 1);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }
  function monthStartISO() {
    return todayISO().slice(0, 7) + '-01';
  }
  function weekStartISO() {
    const dt = new Date();
    const day = dt.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    dt.setDate(dt.getDate() + diff);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  const isToday = !!d && d.from === todayISO() && d.to === todayISO();
  const isYesterday = !!d && d.from === yesterdayISO() && d.to === yesterdayISO();
  const isThisWeek = !!d && d.from === weekStartISO() && d.to === todayISO();
  const isThisMonth = !!d && d.from === monthStartISO() && d.to === todayISO();

  // Fallback for non-mobileData (web/desktop passthrough shouldn't hit here, but keep safe)
  if (!d) {
    return (
      <div className="cashbook-workspace cashbook-mobile">
        <header>
          <div>
            <h1>Cash Book</h1>
            <p>Money received and spent for the selected period.</p>
          </div>
          {p.actions}
        </header>
        {p.controls}
        {p.notice}
        {p.summary}
        <div className="cashbook-body">{p.children}</div>
      </div>
    );
  }

  function applyPreset(kind: 'today' | 'yesterday' | 'week' | 'month') {
    if (!d) return;
    if (kind === 'today') d.onToday();
    else if (kind === 'yesterday') {
      d.onFrom(yesterdayISO());
      d.onTo(yesterdayISO());
    } else if (kind === 'week') {
      d.onFrom(weekStartISO());
      d.onTo(todayISO());
    } else if (kind === 'month') d.onThisMonth();
    setDateSheetOpen(false);
  }

  return (
    <div className="cbm-root">
      <style>{CB_CSS}</style>

      <div className="cbm-scroll">
        {/* Filter Bento */}
        <section className="cbm-bento">
          <div className="cbm-bento-row">
            <div className="cbm-chips">
              <button
                type="button"
                className="cbm-chip"
                onClick={() => setDateSheetOpen(true)}
                aria-label="Select date range"
              >
                <CalendarDays size={14} className="cbm-chip-icon" aria-hidden />
                <span className="cbm-chip-label">{dateLabel}</span>
                <ChevronDown size={12} className="cbm-chip-caret" aria-hidden />
              </button>

              {canSwitchBranch ? (
                <button
                  type="button"
                  className="cbm-chip"
                  onClick={() => setBranchSheetOpen(true)}
                  aria-label="Select branch"
                >
                  <Store size={14} className="cbm-chip-icon" aria-hidden />
                  <span className="cbm-chip-label">{displayBranchLabel}</span>
                  <ChevronDown size={12} className="cbm-chip-caret" aria-hidden />
                </button>
              ) : (
                <span className="cbm-chip cbm-chip-static">
                  <Store size={14} className="cbm-chip-icon" aria-hidden />
                  <span className="cbm-chip-label">{displayBranchLabel}</span>
                </span>
              )}
            </div>

            <button
              type="button"
              className={`cbm-search-btn${searchOpen ? ' cbm-search-btn-active' : ''}`}
              onClick={() => setSearchOpen(o => !o)}
              aria-label={searchOpen ? 'Close search' : 'Search entries'}
              aria-expanded={searchOpen}
            >
              {searchOpen ? <X size={16} aria-hidden /> : <Search size={16} aria-hidden />}
            </button>
          </div>

          <div className="cbm-seg" role="tablist" aria-label="Filter by type">
            {(['all', 'in', 'out'] as const).map(seg => (
              <button
                key={seg}
                type="button"
                role="tab"
                aria-selected={segFilter === seg}
                className={`cbm-seg-btn${segFilter === seg ? ' cbm-seg-btn-active' : ''}`}
                onClick={() => setSegFilter(seg)}
              >
                {seg === 'all' ? 'All' : seg === 'in' ? 'Money In' : 'Money Out'}
              </button>
            ))}
          </div>

          {searchOpen && (
            <div className="cbm-search-field">
              <input
                autoFocus
                type="search"
                placeholder="Search category, branch, method…"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="cbm-search-input"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="cbm-search-clear"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                >
                  <X size={14} aria-hidden />
                </button>
              )}
            </div>
          )}
        </section>

        {/* Summary strip */}
        <div className="cbm-summary">
          <div className="cbm-summary-left">
            <Receipt size={16} className="cbm-summary-icon" aria-hidden />
            <span className="cbm-summary-text">{d.loading ? 'Loading…' : summaryLine || '—'}</span>
          </div>
          <span className="cbm-summary-currency">INR</span>
        </div>

        {/* Notices */}
        {(d.rangeError || d.loadError || d.branchError) && (
          <div className="cbm-notices">
            {d.rangeError && (
              <p className="cbm-notice cbm-notice-error" role="alert">
                {d.rangeError}
              </p>
            )}
            {d.loadError && (
              <p className="cbm-notice cbm-notice-error" role="alert">
                {d.loadError}{' '}
                <button type="button" className="cbm-notice-link" onClick={d.onRefresh}>
                  Retry
                </button>
              </p>
            )}
            {d.branchError && (
              <p className="cbm-notice cbm-notice-error" role="alert">
                Branch names could not load. {d.branchError}{' '}
                <button
                  type="button"
                  className="cbm-notice-link"
                  onClick={d.onRetryBranches}
                  disabled={d.branchLoading}
                >
                  Retry branches
                </button>
              </p>
            )}
          </div>
        )}

        {d.loading && !filteredEntries && (
          <div className="cbm-state">
            <div className="cbm-skeleton" />
            <div className="cbm-skeleton" style={{ width: '70%' }} />
            <div className="cbm-skeleton" style={{ width: '85%' }} />
          </div>
        )}

        {/* Entry cards — keep old data visible while refreshing */}
        {filteredEntries && (
          <>
            {filteredEntries.length === 0 ? (
              <div className="cbm-empty">
                <p className="cbm-empty-title">
                  {d.entries && d.entries.length === 0 ? 'No entries for this period' : 'No matching entries'}
                </p>
                <p className="cbm-empty-hint">
                  {searchQuery || segFilter !== 'all'
                    ? 'Try clearing filters or search.'
                    : 'Tap Add Entry to record your first transaction.'}
                </p>
                {(searchQuery || segFilter !== 'all') && (
                  <button
                    type="button"
                    className="cbm-empty-action"
                    onClick={() => {
                      setSearchQuery('');
                      setSegFilter('all');
                    }}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            ) : (
              <section className="cbm-cards" aria-label="Cash book entries">
                {filteredEntries.map(entry => {
                  const isIn = entry.direction === 'in';
                  const branchLabel = d.branchName(entry.branchId);
                  const desc = entry.description || entry.notes || '';
                  const timeLabel = timeFromDate(entry.expenseDate);
                  return (
                    <article key={entry.id} className="cbm-card">
                      <div className="cbm-card-top">
                        <div className="cbm-card-left">
                          <div
                            className={`cbm-card-icon${isIn ? ' cbm-card-icon-in' : ' cbm-card-icon-out'}`}
                            aria-hidden
                          >
                            {isIn ? <ArrowDown size={18} /> : <ArrowUp size={18} />}
                          </div>
                          <div className="cbm-card-meta">
                            <h3 className="cbm-card-title">{entry.category}</h3>
                            <div className="cbm-card-sub">
                              <span>{timeLabel}</span>
                              {entry.referenceNumber && (
                                <>
                                  <span className="cbm-dot">·</span>
                                  <span>{entry.referenceNumber}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="cbm-card-right">
                          <p className={`cbm-card-amount${isIn ? ' cbm-amount-in' : ' cbm-amount-out'}`}>
                            {isIn ? '+' : '−'}
                            {fmtINR(entry.amount)}
                          </p>
                          <span className={`cbm-badge${isIn ? ' cbm-badge-in' : ' cbm-badge-out'}`}>
                            {isIn ? 'Money In' : 'Money Out'}
                          </span>
                        </div>
                      </div>

                      {(desc || entry.paymentMethod || branchLabel) && (
                        <div className="cbm-card-bottom">
                          <div className="cbm-card-pills">
                            {desc && <span className="cbm-pill cbm-pill-category">{desc.slice(0, 28)}</span>}
                            <span className="cbm-pill cbm-pill-branch">{branchLabel}</span>
                          </div>
                          <span className="cbm-pill cbm-pill-method">
                            <PaymentMethodIcon method={entry.paymentMethod} />
                            {entry.paymentMethod}
                          </span>
                        </div>
                      )}

                      {d.canWrite && (
                        <div className="cbm-card-actions">
                          <span className="cbm-card-by">
                            {entry.createdByName ? `by ${entry.createdByName}` : ''}
                            {entry.expenseDate ? ` · ${fmtDateLabel(entry.expenseDate)}` : ''}
                          </span>
                          <button
                            type="button"
                            className="cbm-delete-btn"
                            disabled={d.busy}
                            onClick={() => d.onConfirm({ kind: 'entry', entry })}
                            aria-label={`Delete ${entry.category} entry`}
                          >
                            <Trash2
                              size={12}
                              style={{ display: 'inline', verticalAlign: '-1px', marginRight: 4 }}
                              aria-hidden
                            />
                            Delete
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </section>
            )}
          </>
        )}

        {!d.loading && !d.entries && !d.loadError && !d.rangeError && (
          <div className="cbm-empty">
            <p className="cbm-empty-title">No data</p>
            <p className="cbm-empty-hint">Select a date range to load entries.</p>
          </div>
        )}
      </div>

      {/* FAB — floatable/draggable; hide when any sheet/confirm is open so it doesn't overlay the form */}
      {d.canWrite && !d.addOpen && !d.confirm && !branchSheetOpen && !dateSheetOpen && (
        <button
          ref={fabRef}
          type="button"
          className="cbm-fab"
          aria-label="Add entry"
          title="Drag to move — double tap to reset"
          onDoubleClick={() => {
            setFabPos(null);
            try {
              localStorage.removeItem('cbm-fab-pos');
            } catch {}
          }}
          onPointerDown={e => {
            const el = fabRef.current;
            if (!el) return;
            const r = el.getBoundingClientRect();
            fabDrag.current = { dragging: true, moved: false, sx: e.clientX, sy: e.clientY, sl: r.left, st: r.top };
            (e.target as Element).setPointerCapture?.(e.pointerId);
            e.preventDefault();
          }}
          onPointerMove={e => {
            const drag = fabDrag.current;
            if (!drag?.dragging) return;
            const dx = e.clientX - drag.sx;
            const dy = e.clientY - drag.sy;
            if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.moved = true;
            const el = fabRef.current;
            const w = el?.offsetWidth ?? 140,
              h = el?.offsetHeight ?? 48;
            const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
            const nx = clamp(drag.sl + dx, 8, window.innerWidth - w - 8);
            const ny = clamp(drag.st + dy, 8, window.innerHeight - h - 8);
            setFabPos({ x: nx, y: ny });
          }}
          onPointerUp={() => {
            const drag = fabDrag.current;
            if (!drag) return;
            if (drag.moved) {
              // suppress the click that follows a drag
              const el = fabRef.current;
              if (el) el.dataset.dragged = '1';
              setTimeout(() => {
                const ee = fabRef.current;
                if (ee) delete ee.dataset.dragged;
              }, 300);
            }
            fabDrag.current = null;
          }}
          onPointerCancel={() => {
            fabDrag.current = null;
          }}
          onClick={e => {
            const el = e.currentTarget as HTMLButtonElement;
            if (el.dataset.dragged === '1') {
              delete el.dataset.dragged;
              return;
            }
            d.onAddOpen(true);
          }}
          style={
            fabPos
              ? ({ left: fabPos.x, top: fabPos.y, right: 'auto', bottom: 'auto', touchAction: 'none' } as const)
              : ({ touchAction: 'none' } as const)
          }
        >
          <Plus size={18} className="cbm-fab-icon" aria-hidden />
          <span>Add Entry</span>
        </button>
      )}

      {/* Branch Sheet */}
      {branchSheetOpen && canSwitchBranch && (
        <div className="cbm-overlay" role="presentation" onClick={() => setBranchSheetOpen(false)}>
          <div
            className="cbm-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Select Branch"
            onClick={e => e.stopPropagation()}
          >
            <div className="cbm-sheet-head">
              <h2 className="cbm-sheet-title">Select Branch</h2>
              <button
                type="button"
                className="cbm-sheet-close"
                onClick={() => setBranchSheetOpen(false)}
                aria-label="Close"
              >
                <X size={16} aria-hidden />
              </button>
            </div>
            <div className="cbm-sheet-list">
              {(!d.userBranchId || d.visibleBranchIds?.length) && (
                <button
                  type="button"
                  className={`cbm-sheet-item${!d.branchFilter ? ' cbm-sheet-item-active' : ''}`}
                  onClick={() => {
                    d.onBranchFilter('');
                    setBranchSheetOpen(false);
                  }}
                >
                  <span>All Branches</span>
                  {!d.branchFilter && <Check size={18} className="cbm-check" aria-hidden />}
                </button>
              )}
              {(d.userBranchId && d.visibleBranchIds?.length
                ? d.branches.filter(b => b.id === d.userBranchId || d.visibleBranchIds!.includes(b.id))
                : d.branches
              ).map(b => (
                <button
                  key={b.id}
                  type="button"
                  className={`cbm-sheet-item${d.branchFilter === b.id ? ' cbm-sheet-item-active' : ''}`}
                  onClick={() => {
                    d.onBranchFilter(b.id);
                    setBranchSheetOpen(false);
                  }}
                >
                  <span>{b.name}</span>
                  {d.branchFilter === b.id && <Check size={18} className="cbm-check" aria-hidden />}
                </button>
              ))}
              {d.branches.length === 0 && !d.branchLoading && <p className="cbm-sheet-empty">No branches found.</p>}
              {d.branchLoading && <p className="cbm-sheet-empty">Loading branches…</p>}
            </div>
          </div>
        </div>
      )}

      {/* Date Sheet */}
      {dateSheetOpen && (
        <div className="cbm-overlay" role="presentation" onClick={() => setDateSheetOpen(false)}>
          <div
            className="cbm-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Select Date Range"
            onClick={e => e.stopPropagation()}
          >
            <div className="cbm-sheet-head">
              <h2 className="cbm-sheet-title">Select Date Range</h2>
              <button
                type="button"
                className="cbm-sheet-close"
                onClick={() => setDateSheetOpen(false)}
                aria-label="Close"
              >
                <X size={16} aria-hidden />
              </button>
            </div>
            <div className="cbm-sheet-list">
              {(
                [
                  { label: `Today · ${fmtDateShort(todayISO())}`, active: isToday, action: () => applyPreset('today') },
                  {
                    label: `Yesterday · ${fmtDateShort(yesterdayISO())}`,
                    active: isYesterday,
                    action: () => applyPreset('yesterday'),
                  },
                  { label: 'This Week', active: isThisWeek, action: () => applyPreset('week') },
                  { label: 'This Month', active: isThisMonth, action: () => applyPreset('month') },
                ] as const
              ).map(opt => (
                <button
                  key={opt.label}
                  type="button"
                  className={`cbm-sheet-item${opt.active ? ' cbm-sheet-item-active' : ''}`}
                  onClick={opt.action}
                >
                  <span>{opt.label}</span>
                  {opt.active && <Check size={18} className="cbm-check" aria-hidden />}
                </button>
              ))}

              <div className="cbm-sheet-divider" />

              <div className="cbm-custom-range">
                <p className="cbm-custom-label">Custom Range</p>
                <div className="cbm-custom-inputs">
                  <label className="cbm-custom-field">
                    <span>From</span>
                    <input type="date" value={d.from} onChange={e => d.onFrom(e.target.value)} />
                  </label>
                  <label className="cbm-custom-field">
                    <span>To</span>
                    <input type="date" value={d.to} onChange={e => d.onTo(e.target.value)} />
                  </label>
                </div>
                <button
                  type="button"
                  className="cbm-custom-apply"
                  onClick={() => setDateSheetOpen(false)}
                  disabled={!d.validRange}
                >
                  Apply
                </button>
                {d.rangeError && (
                  <p className="cbm-notice cbm-notice-error" role="alert">
                    {d.rangeError}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Entry Sheet */}
      {d.addOpen && d.canWrite && (
        <div className="cbm-overlay cbm-overlay-modal" role="presentation" onClick={() => d.onAddOpen(false)}>
          <div
            className="cbm-add-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cbm-add-title"
            onClick={e => e.stopPropagation()}
          >
            <div className="cbm-add-head">
              <h2 id="cbm-add-title" className="cbm-add-title">
                Add Entry
              </h2>
              <button
                type="button"
                className="cbm-sheet-close"
                onClick={() => d.onAddOpen(false)}
                aria-label="Close"
                disabled={d.busy}
              >
                <X size={16} aria-hidden />
              </button>
            </div>

            <form onSubmit={d.onSubmit} className="cbm-add-body">
              <fieldset disabled={d.busy} className="cbm-add-fieldset">
                {d.formError && (
                  <p className="cbm-notice cbm-notice-error" role="alert">
                    {d.formError}
                  </p>
                )}

                <div className="cbm-toggle" role="tablist" aria-label="Entry type">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={d.form.direction === 'in'}
                    className={`cbm-toggle-btn${d.form.direction === 'in' ? ' cbm-toggle-btn-active' : ''}`}
                    onClick={() => d.onForm({ direction: 'in', category: '' })}
                  >
                    <ArrowDown size={14} aria-hidden /> Money In
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={d.form.direction === 'out'}
                    className={`cbm-toggle-btn cbm-toggle-out${d.form.direction === 'out' ? ' cbm-toggle-btn-active' : ''}`}
                    onClick={() => d.onForm({ direction: 'out', category: '' })}
                  >
                    <ArrowUp size={14} aria-hidden /> Money Out
                  </button>
                </div>

                <div className="cbm-amount-wrap">
                  <div className="cbm-amount-head">
                    <label htmlFor="cbm-amount" className="cbm-field-label">
                      Amount
                    </label>
                    <span className="cbm-amount-currency">INR</span>
                  </div>
                  <div className="cbm-amount-input-row">
                    <span className="cbm-amount-prefix" aria-hidden>
                      ₹
                    </span>
                    <input
                      id="cbm-amount"
                      type="number"
                      inputMode="decimal"
                      placeholder="0.00"
                      min="0.01"
                      step="0.01"
                      required
                      value={d.form.amount}
                      onChange={e => d.onForm({ amount: e.target.value })}
                      className="cbm-amount-input"
                    />
                  </div>
                </div>

                <div className="cbm-field-group">
                  <label className="cbm-field-label">Category</label>
                  <div className="cbm-pills">
                    {(d.form.direction === 'in' ? d.incomeCategories : d.expenseCategories).map(cat => (
                      <button
                        key={cat}
                        type="button"
                        className={`cbm-pill-btn${d.form.category === cat ? ' cbm-pill-btn-active' : ''}`}
                        onClick={() => d.onForm({ category: cat })}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    placeholder="Or type custom category…"
                    value={d.form.category}
                    onChange={e => d.onForm({ category: e.target.value })}
                    className="cbm-text-input"
                    list="cbm-cat-list"
                  />
                  <datalist id="cbm-cat-list">
                    {(d.form.direction === 'in' ? d.incomeCategories : d.expenseCategories).map(c => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>

                <div className="cbm-field-group">
                  <label className="cbm-field-label">Payment Mode</label>
                  <div className="cbm-mode-grid">
                    {d.paymentMethods.map(m => (
                      <button
                        key={m}
                        type="button"
                        className={`cbm-mode-btn${d.form.paymentMethod === m ? ' cbm-mode-btn-active' : ''}`}
                        onClick={() => d.onForm({ paymentMethod: m })}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="cbm-field-group">
                  <span className="cbm-field-label">Date</span>
                  <input
                    type="date"
                    required
                    value={d.form.expenseDate}
                    onChange={e => d.onForm({ expenseDate: e.target.value })}
                    className="cbm-text-input"
                  />
                </label>

                <label className="cbm-field-group">
                  <span className="cbm-field-label">Notes / Description</span>
                  <textarea
                    placeholder="Add invoice number, party name, or remarks…"
                    value={d.form.description}
                    onChange={e => d.onForm({ description: e.target.value })}
                    rows={2}
                    className="cbm-textarea"
                  />
                </label>

                <button type="submit" className="cbm-save-btn" disabled={d.busy}>
                  {d.busy ? 'Saving…' : 'Save Entry'}
                </button>
              </fieldset>
            </form>
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {d.confirm && (
        <div className="cbm-overlay cbm-overlay-modal" role="presentation" onClick={() => d.onConfirm(null)}>
          <div
            className="cbm-confirm"
            role="dialog"
            aria-modal="true"
            aria-label="Delete entry?"
            onClick={e => e.stopPropagation()}
          >
            <h3 className="cbm-confirm-title">Delete entry?</h3>
            <p className="cbm-confirm-body">
              Delete {d.confirm.entry.category} ({fmtINR(d.confirm.entry.amount)}) dated{' '}
              {fmtDateLabel(d.confirm.entry.expenseDate)}?
            </p>
            {d.formError && (
              <p className="cbm-notice cbm-notice-error" role="alert">
                {d.formError}
              </p>
            )}
            <div className="cbm-confirm-actions">
              <button type="button" className="cbm-btn-ghost" onClick={() => d.onConfirm(null)} disabled={d.busy}>
                Cancel
              </button>
              <button type="button" className="cbm-btn-danger" onClick={d.onDelete} disabled={d.busy}>
                {d.busy ? 'Deleting…' : 'Delete permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const CB_CSS = `
.cbm-root {
  --cb-bg: #faf9fa;
  --cb-surface: #ffffff;
  --cb-surface-low: #f5f3f4;
  --cb-surface-container: #efedee;
  --cb-border: rgba(195,198,213,0.55);
  --cb-border-strong: rgba(195,198,213,0.9);
  --cb-text: #1b1c1d;
  --cb-text-variant: #434653;
  --cb-text-muted: #737784;
  --cb-primary: #3366cc;
  --cb-primary-hover: #2a55aa;
  --cb-primary-fixed: #d9e2ff;
  --cb-on-primary-fixed: #001946;
  --cb-on-primary-fixed-variant: #00419d;
  --cb-error: #ba1a1a;
  --cb-error-container: #ffdad6;
  --cb-on-error-container: #93000a;
  --cb-success: #0d6522;
  --cb-success-bg: #e8f5e9;
  --cb-radius: 16px;
  --cb-radius-sm: 12px;
  --cb-shadow: 0 1px 6px rgba(0,0,0,0.06);
  --cb-shadow-lg: 0 8px 32px rgba(0,0,0,0.14);
  --cb-font: Inter, ui-sans-serif, system-ui, sans-serif;
  position: relative;
  min-height: 100%;
  background: var(--cb-bg);
  color: var(--cb-text);
  font-family: var(--cb-font);
  padding-bottom: 0;
}
html.dark .cbm-root {
  --cb-bg: #121316;
  --cb-surface: #1b1d22;
  --cb-surface-low: #23262d;
  --cb-surface-container: #22252b;
  --cb-border: rgba(255,255,255,0.10);
  --cb-border-strong: rgba(255,255,255,0.16);
  --cb-text: #f2f0f1;
  --cb-text-variant: #a1a6b3;
  --cb-text-muted: #7a7f8e;
  --cb-primary: #8ab4ff;
  --cb-primary-hover: #a8c7ff;
  --cb-primary-fixed: #d9e2ff;
  --cb-on-primary-fixed: #001946;
  --cb-on-primary-fixed-variant: #00419d;
  --cb-error: #ffb4ab;
  --cb-error-container: #93000a;
  --cb-on-error-container: #ffdad6;
  --cb-success: #6fdc8c;
  --cb-success-bg: #1a3320;
  --cb-shadow: 0 1px 8px rgba(0,0,0,0.35);
  --cb-shadow-lg: 0 12px 40px rgba(0,0,0,0.55);
}
.cbm-scroll { padding: 16px 16px 0; display: flex; flex-direction: column; gap: 12px; padding-bottom: calc(var(--app-bottom-nav, 64px) + var(--safe-bottom, 0px) + 80px); }
.cbm-bento { background: var(--cb-surface); border: 1px solid var(--cb-border); border-radius: var(--cb-radius); padding: 12px; display: flex; flex-direction: column; gap: 10px; }
.cbm-bento-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.cbm-chips { display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1; }
.cbm-chip { display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 999px; background: var(--cb-surface-low); border: 1px solid var(--cb-border); font-size: 12px; font-weight: 500; color: var(--cb-text); cursor: pointer; white-space: nowrap; transition: background 0.15s, transform 0.1s; max-width: 50%; overflow: hidden; }
.cbm-chip:active { transform: scale(0.98); }
.cbm-chip:hover { background: var(--cb-surface-container); }
.cbm-chip-static { cursor: default; }
.cbm-chip-static:active { transform: none; }
.cbm-chip-icon { color: var(--cb-text-variant); flex-shrink: 0; }
.cbm-chip-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cbm-chip-caret { color: var(--cb-text-variant); flex-shrink: 0; }
.cbm-search-btn { flex-shrink: 0; width: 36px; height: 36px; display: inline-flex; align-items: center; justify-content: center; border-radius: 999px; background: var(--cb-surface-low); border: 1px solid var(--cb-border); color: var(--cb-text-variant); cursor: pointer; transition: all 0.15s; }
.cbm-search-btn:hover { background: var(--cb-surface-container); color: var(--cb-text); }
.cbm-search-btn-active { background: var(--cb-primary); color: #fff; border-color: var(--cb-primary); }
html.dark .cbm-search-btn-active { background: var(--cb-primary); color: #001946; }
.cbm-search-btn:active { transform: scale(0.95); }
.cbm-seg { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 4px; padding: 4px; background: var(--cb-surface-low); border: 1px solid var(--cb-border); border-radius: 12px; }
.cbm-seg-btn { padding: 7px 8px; border-radius: 8px; font-size: 13px; font-weight: 500; color: var(--cb-text-variant); background: transparent; border: 1px solid transparent; cursor: pointer; transition: all 0.15s; }
.cbm-seg-btn:hover { color: var(--cb-text); }
.cbm-seg-btn-active { background: var(--cb-surface); color: var(--cb-text); font-weight: 600; border-color: var(--cb-border); box-shadow: var(--cb-shadow); }
.cbm-search-field { display: flex; align-items: center; gap: 8px; background: var(--cb-surface-low); border: 1px solid var(--cb-border); border-radius: 12px; padding: 4px 8px 4px 12px; }
.cbm-search-input { flex: 1; border: 0; background: transparent; font-size: 14px; color: var(--cb-text); outline: none; padding: 6px 0; }
.cbm-search-input::placeholder { color: var(--cb-text-muted); }
.cbm-search-clear { width: 28px; height: 28px; border-radius: 999px; border: 1px solid var(--cb-border); background: var(--cb-surface); color: var(--cb-text-variant); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
.cbm-summary { display: flex; align-items: center; justify-content: space-between; background: var(--cb-surface-low); border: 1px solid var(--cb-border); border-radius: var(--cb-radius-sm); padding: 10px 14px; }
.cbm-summary-left { display: flex; align-items: center; gap: 8px; }
.cbm-summary-icon { color: var(--cb-text-variant); }
.cbm-summary-text { font-size: 12px; font-weight: 500; font-family: JetBrains Mono, ui-monospace, monospace; letter-spacing: 0.02em; color: var(--cb-text); }
.cbm-summary-currency { font-size: 12px; color: var(--cb-text-variant); }
.cbm-notices { display: flex; flex-direction: column; gap: 8px; }
.cbm-notice { font-size: 13px; line-height: 1.5; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--cb-border); }
.cbm-notice-info { background: var(--cb-surface); color: var(--cb-text-variant); }
.cbm-notice-error { background: var(--cb-error-container); color: var(--cb-on-error-container); border-color: rgba(186,26,26,0.2); }
html.dark .cbm-notice-error { background: rgba(147,0,10,0.35); color: #ffdad6; border-color: rgba(255,180,171,0.2); }
.cbm-notice-link { font-weight: 600; color: inherit; text-decoration: underline; background: none; border: 0; cursor: pointer; padding: 0; }
.cbm-state { display: flex; flex-direction: column; gap: 10px; }
.cbm-skeleton { height: 72px; border-radius: var(--cb-radius); background: var(--cb-surface); border: 1px solid var(--cb-border); animation: cbm-pulse 1.4s ease-in-out infinite; }
@keyframes cbm-pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.55; } }
.cbm-cards { display: flex; flex-direction: column; gap: 12px; }
.cbm-card { background: var(--cb-surface); border: 1px solid var(--cb-border); border-radius: var(--cb-radius); padding: 14px; transition: background 0.15s; }
.cbm-card:hover { background: var(--cb-surface-container); }
.cbm-card-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.cbm-card-left { display: flex; align-items: flex-start; gap: 12px; min-width: 0; flex: 1; }
.cbm-card-icon { flex-shrink: 0; width: 40px; height: 40px; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center; border: 1px solid var(--cb-border); background: var(--cb-surface-low); color: var(--cb-text-variant); }
.cbm-card-icon-in { background: var(--cb-success-bg); color: var(--cb-success); border-color: rgba(13,101,34,0.15); }
html.dark .cbm-card-icon-in { background: rgba(111,220,140,0.12); border-color: rgba(111,220,140,0.22); }
.cbm-card-icon-out { background: #fef2f2; color: #991b1b; border-color: rgba(186,26,26,0.15); }
html.dark .cbm-card-icon-out { background: rgba(255,180,171,0.10); color: #ffb4ab; border-color: rgba(255,180,171,0.18); }
.cbm-card-meta { min-width: 0; }
.cbm-card-title { font-size: 14px; font-weight: 600; color: var(--cb-text); line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 150px; }
.cbm-card-sub { display: flex; align-items: center; gap: 6px; font-size: 11px; font-family: JetBrains Mono, ui-monospace, monospace; color: var(--cb-text-variant); margin-top: 2px; }
.cbm-dot { opacity: 0.5; }
.cbm-card-right { text-align: right; flex-shrink: 0; }
.cbm-card-amount { font-size: 17px; font-weight: 600; letter-spacing: -0.015em; line-height: 1.2; }
.cbm-amount-in { color: var(--cb-success); }
.cbm-amount-out { color: var(--cb-error); }
html.dark .cbm-amount-out { color: #ffb4ab; }
.cbm-badge { display: inline-block; margin-top: 4px; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 500; border: 1px solid var(--cb-border); background: var(--cb-surface-low); color: var(--cb-text-variant); }
.cbm-badge-in { background: var(--cb-success-bg); color: var(--cb-success); border-color: rgba(13,101,34,0.18); }
html.dark .cbm-badge-in { background: rgba(111,220,140,0.12); color: #6fdc8c; border-color: rgba(111,220,140,0.18); }
.cbm-badge-out { background: #fef2f2; color: #991b1b; border-color: rgba(186,26,26,0.14); }
html.dark .cbm-badge-out { background: rgba(255,180,171,0.10); color: #ffb4ab; border-color: rgba(255,180,171,0.16); }
.cbm-card-bottom { margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--cb-border); display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.cbm-card-pills { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.cbm-pill { padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 500; }
.cbm-pill-category { background: var(--cb-surface-container); color: var(--cb-text); }
.cbm-pill-branch { background: var(--cb-surface-low); border: 1px solid var(--cb-border); color: var(--cb-text-variant); }
.cbm-pill-method { display: inline-flex; align-items: center; gap: 4px; background: var(--cb-surface-low); border: 1px solid var(--cb-border); color: var(--cb-text-variant); }
.cbm-card-actions { margin-top: 10px; display: flex; align-items: center; justify-content: space-between; }
.cbm-card-by { font-size: 11px; color: var(--cb-text-muted); }
.cbm-delete-btn { font-size: 12px; font-weight: 600; color: var(--cb-error); background: none; border: 1px solid transparent; padding: 4px 10px; border-radius: 8px; cursor: pointer; display: inline-flex; align-items: center; }
.cbm-delete-btn:hover { background: var(--cb-error-container); }
html.dark .cbm-delete-btn { color: #ffb4ab; }
html.dark .cbm-delete-btn:hover { background: rgba(147,0,10,0.4); }
.cbm-delete-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.cbm-empty { text-align: center; padding: 32px 16px; background: var(--cb-surface); border: 1px solid var(--cb-border); border-radius: var(--cb-radius); }
.cbm-empty-title { font-size: 14px; font-weight: 600; color: var(--cb-text); }
.cbm-empty-hint { font-size: 13px; color: var(--cb-text-variant); margin-top: 6px; }
.cbm-empty-action { margin-top: 12px; padding: 8px 16px; border-radius: 999px; background: var(--cb-primary); color: #fff; font-size: 13px; font-weight: 600; border: 0; cursor: pointer; }
html.dark .cbm-empty-action { color: #001946; }
.cbm-spacer { height: 16px; }
.cbm-fab { position: fixed; bottom: calc(88px + var(--safe-bottom, 0px) + env(safe-area-inset-bottom, 0px)); right: 16px; z-index: 55; display: inline-flex; align-items: center; gap: 8px; padding: 14px 20px; border-radius: 999px; background: var(--cb-primary); color: #fff; font-size: 14px; font-weight: 600; border: 0; box-shadow: 0 4px 16px rgba(51,102,204,0.35); cursor: pointer; transition: transform 0.15s, box-shadow 0.15s; }
html.dark .cbm-fab { color: #001946; box-shadow: 0 4px 20px rgba(0,0,0,0.5); }
.cbm-fab:hover { transform: translateY(-1px); box-shadow: 0 6px 20px rgba(51,102,204,0.4); }
.cbm-fab:active { transform: scale(0.96); }
.cbm-fab-icon { flex-shrink: 0; }
.cbm-overlay { position: fixed; inset: 0; z-index: 50; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(27,28,29,0.40); backdrop-filter: blur(2px); -webkit-backdrop-filter: blur(2px); }
html.dark .cbm-overlay { background: rgba(0,0,0,0.55); }
.cbm-overlay-modal { align-items: center; }
.cbm-sheet { width: 100%; max-width: 420px; max-height: min(80vh, 560px); overflow-y: auto; background: var(--cb-surface); border: 1px solid var(--cb-border); border-radius: 16px; box-shadow: var(--cb-shadow-lg); padding: 16px 16px 20px; }
.cbm-sheet-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.cbm-sheet-title { font-size: 16px; font-weight: 700; color: var(--cb-text); }
.cbm-sheet-close { width: 32px; height: 32px; border-radius: 999px; border: 1px solid var(--cb-border); background: var(--cb-surface-low); color: var(--cb-text-variant); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
.cbm-sheet-close:hover { background: var(--cb-surface-container); }
.cbm-sheet-list { display: flex; flex-direction: column; gap: 4px; }
.cbm-sheet-item { display: flex; align-items: center; justify-content: space-between; width: 100%; padding: 12px 14px; border-radius: 12px; font-size: 14px; color: var(--cb-text); background: transparent; border: 1px solid transparent; cursor: pointer; text-align: left; transition: background 0.12s; }
.cbm-sheet-item:hover { background: var(--cb-surface-low); }
.cbm-sheet-item-active { background: rgba(51,102,204,0.08); color: var(--cb-primary); font-weight: 600; }
html.dark .cbm-sheet-item-active { background: rgba(138,180,255,0.12); color: var(--cb-primary); }
.cbm-check { color: var(--cb-primary); flex-shrink: 0; }
.cbm-sheet-empty { font-size: 13px; color: var(--cb-text-variant); padding: 12px 4px; }
.cbm-sheet-divider { height: 1px; background: var(--cb-border); margin: 12px 0; }
.cbm-custom-range { display: flex; flex-direction: column; gap: 10px; }
.cbm-custom-label { font-size: 12px; font-weight: 600; color: var(--cb-text-variant); text-transform: uppercase; letter-spacing: 0.04em; }
.cbm-custom-inputs { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.cbm-custom-field { display: flex; flex-direction: column; gap: 4px; }
.cbm-custom-field span { font-size: 11px; font-weight: 500; color: var(--cb-text-variant); }
.cbm-custom-field input { padding: 8px 10px; border-radius: 10px; border: 1px solid var(--cb-border); background: var(--cb-surface-low); font-size: 13px; color: var(--cb-text); }
.cbm-custom-apply { padding: 10px; border-radius: 12px; background: var(--cb-primary); color: #fff; font-size: 13px; font-weight: 600; border: 0; cursor: pointer; }
html.dark .cbm-custom-apply { color: #001946; }
.cbm-custom-apply:disabled { opacity: 0.5; cursor: not-allowed; }
.cbm-add-sheet { width: 100%; max-width: 420px; max-height: min(92vh, 760px); overflow-y: auto; background: var(--cb-surface); border: 1px solid var(--cb-border); border-radius: 16px; box-shadow: var(--cb-shadow-lg); display: flex; flex-direction: column; }
.cbm-add-head { display: flex; align-items: center; justify-content: space-between; padding: 16px 20px 12px; border-bottom: 1px solid var(--cb-border); flex-shrink: 0; }
.cbm-add-title { font-size: 18px; font-weight: 600; color: var(--cb-text); letter-spacing: -0.01em; }
.cbm-add-body { padding: 16px 20px 20px; overflow-y: auto; }
.cbm-add-fieldset { display: flex; flex-direction: column; gap: 16px; border: 0; padding: 0; margin: 0; }
.cbm-add-fieldset:disabled { opacity: 0.7; }
.cbm-toggle { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 4px; background: var(--cb-surface-low); border-radius: 12px; border: 1px solid var(--cb-border); }
.cbm-toggle-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 10px; border-radius: 8px; font-size: 13px; font-weight: 500; color: var(--cb-text-variant); background: transparent; border: 1px solid transparent; cursor: pointer; transition: all 0.15s; }
.cbm-toggle-btn-active { background: var(--cb-primary-fixed); color: var(--cb-on-primary-fixed-variant); font-weight: 600; box-shadow: var(--cb-shadow); border-color: rgba(51,102,204,0.18); }
html.dark .cbm-toggle-btn-active { background: var(--cb-primary); color: #001946; }
.cbm-toggle-out.cbm-toggle-btn-active { background: var(--cb-error-container); color: var(--cb-on-error-container); }
html.dark .cbm-toggle-out.cbm-toggle-btn-active { background: #93000a; color: #ffdad6; }
.cbm-amount-wrap { background: var(--cb-surface-low); border: 1px solid var(--cb-border); border-radius: 12px; padding: 14px 16px; }
.cbm-amount-wrap:focus-within { border-color: var(--cb-primary); box-shadow: 0 0 0 2px rgba(51,102,204,0.12); }
.cbm-amount-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
.cbm-field-label { font-size: 11px; font-weight: 500; color: var(--cb-text-variant); letter-spacing: 0.02em; }
.cbm-amount-currency { font-size: 10px; font-weight: 600; color: var(--cb-text-variant); background: var(--cb-surface-container); padding: 2px 6px; border-radius: 6px; }
.cbm-amount-input-row { display: flex; align-items: baseline; gap: 8px; }
.cbm-amount-prefix { font-size: 24px; font-weight: 500; color: var(--cb-text-variant); }
.cbm-amount-input { flex: 1; border: 0; background: transparent; font-size: 28px; font-weight: 600; color: var(--cb-text); outline: none; min-width: 0; }
.cbm-amount-input::placeholder { color: var(--cb-text-muted); }
.cbm-field-group { display: flex; flex-direction: column; gap: 8px; }
.cbm-pills { display: flex; flex-wrap: wrap; gap: 8px; }
.cbm-pill-btn { padding: 7px 14px; border-radius: 999px; font-size: 12px; font-weight: 500; background: var(--cb-surface-low); color: var(--cb-text-variant); border: 1px solid var(--cb-border); cursor: pointer; transition: all 0.13s; }
.cbm-pill-btn:hover { background: var(--cb-surface-container); }
.cbm-pill-btn-active { background: var(--cb-primary); color: #fff; border-color: var(--cb-primary); font-weight: 600; }
html.dark .cbm-pill-btn-active { color: #001946; }
.cbm-text-input { padding: 10px 12px; border-radius: 10px; border: 1px solid var(--cb-border); background: var(--cb-surface); font-size: 13px; color: var(--cb-text); outline: none; width: 100%; }
.cbm-text-input::placeholder { color: var(--cb-text-muted); }
.cbm-text-input:focus { border-color: var(--cb-primary); box-shadow: 0 0 0 2px rgba(51,102,204,0.10); }
.cbm-textarea { padding: 10px 12px; border-radius: 10px; border: 1px solid var(--cb-border); background: var(--cb-surface); font-size: 13px; color: var(--cb-text); outline: none; width: 100%; resize: none; font-family: inherit; }
.cbm-textarea::placeholder { color: var(--cb-text-muted); }
.cbm-textarea:focus { border-color: var(--cb-primary); box-shadow: 0 0 0 2px rgba(51,102,204,0.10); }
.cbm-mode-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }
.cbm-mode-btn { padding: 10px 8px; border-radius: 10px; font-size: 12px; font-weight: 500; color: var(--cb-text-variant); background: var(--cb-surface-low); border: 1px solid var(--cb-border); cursor: pointer; text-align: center; transition: all 0.13s; }
.cbm-mode-btn:hover { background: var(--cb-surface-container); }
.cbm-mode-btn-active { background: var(--cb-primary-fixed); color: var(--cb-on-primary-fixed-variant); border-color: rgba(51,102,204,0.25); font-weight: 600; }
html.dark .cbm-mode-btn-active { background: rgba(138,180,255,0.20); color: #d9e2ff; border-color: rgba(138,180,255,0.35); }
.cbm-save-btn { width: 100%; padding: 14px; border-radius: 12px; background: var(--cb-primary); color: #fff; font-size: 14px; font-weight: 600; border: 0; cursor: pointer; box-shadow: 0 2px 12px rgba(51,102,204,0.25); transition: opacity 0.15s, transform 0.1s; }
html.dark .cbm-save-btn { color: #001946; }
.cbm-save-btn:hover { opacity: 0.92; }
.cbm-save-btn:active { transform: scale(0.99); }
.cbm-save-btn:disabled { opacity: 0.6; cursor: not-allowed; }
.cbm-confirm { width: 100%; max-width: 400px; background: var(--cb-surface); border: 1px solid var(--cb-border); border-radius: 16px; box-shadow: var(--cb-shadow-lg); padding: 20px; }
.cbm-confirm-title { font-size: 16px; font-weight: 700; color: var(--cb-text); }
.cbm-confirm-body { font-size: 13px; color: var(--cb-text-variant); margin-top: 8px; line-height: 1.5; }
.cbm-confirm-actions { display: flex; gap: 10px; margin-top: 16px; }
.cbm-btn-ghost { flex: 1; padding: 11px; border-radius: 10px; background: var(--cb-surface-low); color: var(--cb-text); font-size: 13px; font-weight: 600; border: 1px solid var(--cb-border); cursor: pointer; }
.cbm-btn-danger { flex: 1; padding: 11px; border-radius: 10px; background: var(--cb-error); color: #fff; font-size: 13px; font-weight: 600; border: 0; cursor: pointer; }
.cbm-btn-danger:disabled, .cbm-btn-ghost:disabled { opacity: 0.6; cursor: not-allowed; }
`;
