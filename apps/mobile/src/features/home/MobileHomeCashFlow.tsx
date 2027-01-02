import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  TrendingDown,
  TrendingUp,
  ArrowDownLeft,
  ArrowUpRight,
  Plus,
  Minus,
  CheckCircle2,
  Info,
  Receipt,
  Store,
  ChevronDown,
  Check,
} from 'lucide-react';
import { api } from '../../../../../src/api';

type HomeSummary = {
  date: string;
  branchId: string | null;
  opening: number;
  closing: number;
  netMovement: number;
  moneyIn: number;
  moneyOut: number;
  inCount: number;
  outCount: number;
  totalCount: number;
  sparkline: { hour: number; cumulative: number }[];
  recent: {
    id: string;
    category: string;
    description: string | null;
    amount: number;
    direction: 'in' | 'out';
    paymentMethod: string;
    referenceNumber: string | null;
    branchId: string | null;
    branchName: string | null;
    expenseDate: string;
    createdAt: string | null;
  }[];
};

function fmtINR(n: number) {
  return `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function Sparkline({ points, isOutflow }: { points: { hour: number; cumulative: number }[]; isOutflow: boolean }) {
  if (points.length < 2) return null;
  const min = Math.min(...points.map(p => p.cumulative));
  const max = Math.max(...points.map(p => p.cumulative));
  const range = max - min || 1;
  const W = 100;
  const H = 48;
  const toX = (i: number) => (i / (points.length - 1)) * W;
  const toY = (v: number) => H - ((v - min) / range) * (H - 8) - 4;

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)} ${toY(p.cumulative).toFixed(1)}`)
    .join(' ');
  const areaPath = linePath + ` L${toX(points.length - 1).toFixed(1)} ${H} L${toX(0).toFixed(1)} ${H} Z`;
  const color = isOutflow ? '#8c3b3b' : '#2b5444';
  const fillColor = isOutflow ? 'rgba(140,59,59,0.12)' : 'rgba(43,84,68,0.12)';

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="hcb-sparkline" fill="none" preserveAspectRatio="none">
      <path d={areaPath} fill={fillColor} />
      <path d={linePath} stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      {points.length > 0 && (
        <circle
          cx={toX(points.length - 1)}
          cy={toY(points[points.length - 1].cumulative)}
          r={2.5}
          fill={color}
          stroke="#fff"
          strokeWidth={1.2}
        />
      )}
    </svg>
  );
}

type Branch = { id: string; name: string };
type Props = {
  onQuickEntry?: (direction: 'in' | 'out') => void;
  onViewAll?: () => void;
  branchFilter?: string;
  compactHeader?: boolean;
  branches?: Branch[];
  canSwitchBranch?: boolean;
  visibleBranchIds?: string[] | null;
  userBranchId?: string | null;
  displayBranchLabel?: string;
  branchLoading?: boolean;
  branchError?: string;
  onBranchFilter?: (id: string) => void;
};

export function MobileHomeCashFlow({
  onQuickEntry,
  onViewAll,
  branchFilter,
  compactHeader: _compactHeader,
  branches = [],
  canSwitchBranch = true,
  visibleBranchIds,
  userBranchId,
  displayBranchLabel,
  branchLoading: _branchLoading,
  branchError: _branchError,
  onBranchFilter,
}: Props) {
  const [data, setData] = useState<HomeSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.expenses.homeSummary(undefined, branchFilter || undefined);
      setData(res as unknown as HomeSummary);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load home summary');
    } finally {
      setLoading(false);
    }
  }, [branchFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const [branchOpen, setBranchOpen] = useState(false);
  const allowedBranches = useMemo(() => {
    if (!userBranchId || !visibleBranchIds?.length) {
      if (!canSwitchBranch && userBranchId) return branches.filter(b => b.id === userBranchId);
      return branches;
    }
    return branches.filter(b => b.id === userBranchId || visibleBranchIds.includes(b.id));
  }, [branches, userBranchId, visibleBranchIds, canSwitchBranch]);
  const branchLabel =
    displayBranchLabel ??
    (branchFilter ? (branches.find(b => b.id === branchFilter)?.name ?? 'Branch') : 'All Branches');
  useEffect(() => {
    if (!branchOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBranchOpen(false);
    };
    const onClick = () => setBranchOpen(false);
    window.addEventListener('keydown', onKey);
    const t = setTimeout(() => window.addEventListener('click', onClick), 0);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('click', onClick);
      clearTimeout(t);
    };
  }, [branchOpen]);

  if (loading) {
    return (
      <div className="hcb-root">
        <style>{HCB_CSS}</style>
        <div className="hcb-skeleton" />
        <div className="hcb-skeleton hcb-skeleton-sm" />
        <div className="hcb-skeleton" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="hcb-root">
        <style>{HCB_CSS}</style>
        <div className="hcb-error">
          <p>{error}</p>
          <button type="button" className="hcb-retry" onClick={() => void load()}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const isOutflow = data.netMovement < 0;
  const inPct =
    data.moneyIn + data.moneyOut > 0 ? Math.round((data.moneyIn / (data.moneyIn + data.moneyOut)) * 100) : 0;
  const outPct = 100 - inPct;

  return (
    <div className="hcb-root">
      <style>{HCB_CSS}</style>
      {(branches.length > 0 || branchFilter) && (
        <div className="hcb-branch-wrap">
          {canSwitchBranch ? (
            <button
              type="button"
              className="hcb-branch-pill"
              onClick={e => {
                e.stopPropagation();
                setBranchOpen(o => !o);
              }}
              aria-expanded={branchOpen}
              aria-haspopup="menu"
            >
              <Store size={14} className="hcb-branch-icon" aria-hidden />
              <span className="hcb-branch-label">{branchLabel}</span>
              <ChevronDown
                size={14}
                className={`hcb-branch-caret ${branchOpen ? 'hcb-branch-caret-open' : ''}`}
                aria-hidden
              />
            </button>
          ) : (
            <span className="hcb-branch-pill hcb-branch-pill-static">
              <Store size={14} className="hcb-branch-icon" aria-hidden />
              <span className="hcb-branch-label">{branchLabel}</span>
            </span>
          )}
          {branchOpen && canSwitchBranch && (
            <div className="hcb-branch-menu" role="menu" onClick={e => e.stopPropagation()}>
              <button
                type="button"
                className={`hcb-branch-item ${!branchFilter ? 'hcb-branch-item-active' : ''}`}
                role="menuitem"
                onClick={() => {
                  onBranchFilter?.('');
                  setBranchOpen(false);
                }}
              >
                <span>All Branches</span>
                {!branchFilter && <Check size={14} className="hcb-branch-check" aria-hidden />}
              </button>
              {allowedBranches.map(b => (
                <button
                  key={b.id}
                  type="button"
                  className={`hcb-branch-item ${branchFilter === b.id ? 'hcb-branch-item-active' : ''}`}
                  role="menuitem"
                  onClick={() => {
                    onBranchFilter?.(b.id);
                    setBranchOpen(false);
                  }}
                >
                  <span>{b.name}</span>
                  {branchFilter === b.id && <Check size={14} className="hcb-branch-check" aria-hidden />}
                </button>
              ))}
              {allowedBranches.length === 0 && <p className="hcb-branch-empty">No branches</p>}
            </div>
          )}
        </div>
      )}

      {/* Hero: Net Movement */}
      <section className="hcb-hero">
        <div className="hcb-hero-head">
          <div className="hcb-hero-label-row">
            <span className="hcb-hero-label">Net Movement</span>
            <Info size={13} className="hcb-info-icon" aria-hidden />
          </div>
          <span className={`hcb-hero-badge ${isOutflow ? 'hcb-hero-badge-out' : 'hcb-hero-badge-in'}`}>
            {isOutflow ? <TrendingDown size={12} aria-hidden /> : <TrendingUp size={12} aria-hidden />}
            {isOutflow ? 'Outflow' : data.netMovement === 0 ? 'Balanced' : 'Inflow'}
          </span>
        </div>

        <div className="hcb-hero-body">
          <div>
            <p className={`hcb-hero-amount ${isOutflow ? 'hcb-hero-amount-out' : ''}`}>
              {data.netMovement < 0 ? '' : data.netMovement > 0 ? '+' : ''}
              {fmtINR(data.netMovement)} <span className="hcb-hero-currency">INR</span>
            </p>
            <p className="hcb-hero-sub">
              Opening {fmtINR(data.opening)} · Closing {fmtINR(data.closing)}
            </p>
          </div>
          <div className="hcb-hero-spark">
            {data.sparkline.length >= 2 ? (
              <Sparkline points={data.sparkline} isOutflow={isOutflow} />
            ) : (
              <span className="hcb-spark-empty">No intraday data</span>
            )}
          </div>
        </div>

        <div className="hcb-hero-bar">
          <div className="hcb-bar-head">
            <span>Money In vs Money Out</span>
            <span>
              {inPct}% / {outPct}%
            </span>
          </div>
          <div className="hcb-bar-track">
            <div className="hcb-bar-fill-in" style={{ width: `${inPct}%` }} />
            <div className="hcb-bar-fill-out" style={{ width: `${outPct}%` }} />
          </div>
        </div>
      </section>

      {/* Money In / Money Out cards */}
      <section className="hcb-stats">
        <div className="hcb-stat">
          <div className="hcb-stat-head">
            <span className="hcb-stat-label">Money In</span>
            <span className="hcb-stat-icon hcb-stat-icon-in">
              <ArrowDownLeft size={14} aria-hidden />
            </span>
          </div>
          <p className="hcb-stat-amount hcb-stat-amount-in">{fmtINR(data.moneyIn)}</p>
          <p className="hcb-stat-count">
            {data.inCount} {data.inCount === 1 ? 'receipt' : 'receipts'}
          </p>
        </div>
        <div className="hcb-stat">
          <div className="hcb-stat-head">
            <span className="hcb-stat-label">Money Out</span>
            <span className="hcb-stat-icon hcb-stat-icon-out">
              <ArrowUpRight size={14} aria-hidden />
            </span>
          </div>
          <p className="hcb-stat-amount hcb-stat-amount-out">{fmtINR(data.moneyOut)}</p>
          <p className="hcb-stat-count">
            {data.outCount} {data.outCount === 1 ? 'voucher' : 'vouchers'}
          </p>
        </div>
      </section>

      {/* Quick actions */}
      <section className="hcb-actions">
        <button
          type="button"
          className="hcb-action hcb-action-in"
          onClick={() => onQuickEntry?.('in')}
          disabled={!onQuickEntry}
        >
          <Plus size={16} aria-hidden /> Money In
        </button>
        <button
          type="button"
          className="hcb-action hcb-action-out"
          onClick={() => onQuickEntry?.('out')}
          disabled={!onQuickEntry}
        >
          <Minus size={16} aria-hidden /> Money Out
        </button>
      </section>

      {/* Recent transactions */}
      <section className="hcb-recent">
        <div className="hcb-recent-head">
          <h2 className="hcb-recent-title">Recent Transactions</h2>
          {onViewAll && (
            <button type="button" className="hcb-view-all" onClick={onViewAll}>
              View All →
            </button>
          )}
        </div>

        {data.recent.length === 0 ? (
          <p className="hcb-recent-empty">No transactions today. Use the quick actions above.</p>
        ) : (
          <div className="hcb-recent-list">
            {data.recent.map(entry => {
              const isIn = entry.direction === 'in';
              const timeLabel = entry.createdAt
                ? new Date(entry.createdAt).toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: true,
                  })
                : entry.expenseDate.slice(0, 10);
              return (
                <div key={entry.id} className="hcb-recent-row">
                  <div className={`hcb-recent-icon ${isIn ? 'hcb-recent-icon-in' : 'hcb-recent-icon-out'}`}>
                    <Receipt size={16} aria-hidden />
                  </div>
                  <div className="hcb-recent-meta">
                    <p className="hcb-recent-category">{entry.category}</p>
                    <p className="hcb-recent-sub">
                      {timeLabel}
                      {entry.branchName ? ` · ${entry.branchName}` : ''}
                      {entry.paymentMethod ? <span className="hcb-recent-method">{entry.paymentMethod}</span> : null}
                    </p>
                  </div>
                  <p className={`hcb-recent-amount ${isIn ? 'hcb-recent-amount-in' : 'hcb-recent-amount-out'}`}>
                    {isIn ? '+' : '−'}
                    {fmtINR(entry.amount)}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {data.recent.length > 0 && (
          <div className="hcb-sync">
            <CheckCircle2 size={14} className="hcb-sync-icon" aria-hidden />
            <span>All cash vouchers synced</span>
            <span className="hcb-sync-time">Just now</span>
          </div>
        )}
      </section>
    </div>
  );
}

const HCB_CSS = `
.hcb-root {
  --hcb-bg: #faf9fa;
  --hcb-surface: #ffffff;
  --hcb-surface-low: #f5f3f4;
  --hcb-border: rgba(195,198,213,0.50);
  --hcb-text: #1b1c1d;
  --hcb-text-variant: #434653;
  --hcb-text-muted: #737784;
  --hcb-primary: #3366cc;
  --hcb-error: #b3261e;
  --hcb-error-container: #ffdad6;
  --hcb-on-error: #93000a;
  --hcb-success: #2b5444;
  --hcb-success-bg: #eef3f0;
  --hcb-success-border: #cfe0d7;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px;
  padding-bottom: calc(var(--app-bottom-nav, 64px) + var(--safe-bottom, 0px) + 48px);
  background: var(--hcb-bg);
  min-height: 100%;
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
}
html.dark .hcb-root {
  --hcb-bg: #121316;
  --hcb-surface: #1b1d22;
  --hcb-surface-low: #23262d;
  --hcb-border: rgba(255,255,255,0.10);
  --hcb-text: #f2f0f1;
  --hcb-text-variant: #a1a6b3;
  --hcb-text-muted: #7a7f8e;
  --hcb-primary: #8ab4ff;
  --hcb-error: #ffb4ab;
  --hcb-error-container: #3a0a0a;
  --hcb-on-error: #ffdad6;
  --hcb-success: #6fdc8c;
  --hcb-success-bg: #1a3320;
  --hcb-success-border: rgba(111,220,140,0.22);
}

/* Hero */
.hcb-hero {
  background: var(--hcb-surface);
  border: 1px solid var(--hcb-border);
  border-radius: 16px;
  padding: 16px;
}
.hcb-hero-head { display: flex; align-items: center; justify-content: space-between; }
.hcb-hero-label { font-size: 12px; color: var(--hcb-text-variant); }
.hcb-info-icon { color: var(--hcb-text-muted); }
.hcb-hero-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
}
.hcb-hero-badge-out { background: var(--hcb-error-container); color: var(--hcb-on-error); border: 1px solid rgba(181,0,16,0.18); }
.hcb-hero-badge-in { background: var(--hcb-success-bg); color: var(--hcb-success); border: 1px solid var(--hcb-success-border); }
.hcb-hero-body { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; margin-top: 10px; }
.hcb-hero-amount { font-family: "Noto Serif", serif; font-size: 24px; font-weight: 700; letter-spacing: -0.02em; color: var(--hcb-text); line-height: 1.2; }
.hcb-hero-amount-out { color: var(--hcb-error); }
.hcb-hero-currency { font-family: JetBrains Mono, monospace; font-size: 11px; color: var(--hcb-text-variant); font-weight: 500; }
.hcb-hero-sub { font-family: JetBrains Mono, monospace; font-size: 11px; color: var(--hcb-text-variant); margin-top: 4px; }
.hcb-hero-spark { width: 96px; height: 48px; flex-shrink: 0; }
.hcb-sparkline { width: 100%; height: 100%; overflow: visible; }
.hcb-spark-empty { font-size: 10px; color: var(--hcb-text-muted); }
.hcb-hero-bar { margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--hcb-border); }
.hcb-bar-head { display: flex; justify-content: space-between; font-size: 11px; color: var(--hcb-text-variant); margin-bottom: 6px; }
.hcb-bar-head span:last-child { font-family: JetBrains Mono, monospace; }
.hcb-bar-track { display: flex; height: 6px; border-radius: 999px; overflow: hidden; background: var(--hcb-surface-low); }
.hcb-bar-fill-in { background: var(--hcb-success); transition: width 0.3s; }
.hcb-bar-fill-out { background: var(--hcb-error); opacity: 0.85; transition: width 0.3s; }

/* Stats */
.hcb-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.hcb-stat {
  background: var(--hcb-surface);
  border: 1px solid var(--hcb-border);
  border-radius: 16px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.hcb-stat-head { display: flex; align-items: center; justify-content: space-between; }
.hcb-stat-label { font-size: 12px; color: var(--hcb-text-variant); }
.hcb-stat-icon {
  width: 28px; height: 28px;
  border-radius: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.hcb-stat-icon-in { background: var(--hcb-success-bg); color: var(--hcb-success); border: 1px solid var(--hcb-success-border); }
.hcb-stat-icon-out { background: var(--hcb-error-container); color: var(--hcb-error); border: 1px solid rgba(181,0,16,0.12); }
.hcb-stat-amount { font-family: Inter, sans-serif; font-size: 18px; font-weight: 600; letter-spacing: -0.01em; }
.hcb-stat-amount-in { color: var(--hcb-success); }
.hcb-stat-amount-out { color: var(--hcb-error); }
.hcb-stat-count { font-size: 12px; color: var(--hcb-text-variant); }

/* Actions */
.hcb-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.hcb-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 12px;
  border-radius: 12px;
  font-family: "Noto Serif", serif;
  font-size: 14px;
  font-weight: 600;
  border: 1px solid transparent;
  cursor: pointer;
  transition: opacity 0.15s, transform 0.1s;
}
.hcb-action:disabled { opacity: 0.5; cursor: not-allowed; }
.hcb-action:active:not(:disabled) { transform: scale(0.98); }
.hcb-action-in { background: var(--hcb-success-bg); color: #2b5444; border-color: var(--hcb-success-border); }
html.dark .hcb-action-in { color: #6fdc8c; }
.hcb-action-out { background: var(--hcb-error-container); color: var(--hcb-on-error); border: 1px solid rgba(181,0,16,0.12); }
.hcb-action-in:hover { background: #e5ede8; }
.hcb-action-out:hover { background: #f0e4e4; }

/* Recent */
.hcb-recent {
  background: var(--hcb-surface);
  border: 1px solid var(--hcb-border);
  border-radius: 16px;
  padding: 16px;
}
.hcb-recent-head { display: flex; align-items: center; justify-content: space-between; }
.hcb-recent-title { font-family: "Noto Serif", serif; font-size: 15px; font-weight: 700; color: var(--hcb-text); }
.hcb-view-all { font-size: 12px; font-weight: 600; color: var(--hcb-primary); background: none; border: 0; cursor: pointer; }
.hcb-recent-empty { font-size: 13px; color: var(--hcb-text-variant); padding: 16px 0 4px; }
.hcb-recent-list { display: flex; flex-direction: column; margin-top: 12px; }
.hcb-recent-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid var(--hcb-border);
}
.hcb-recent-row:last-child { border-bottom: 0; }
.hcb-recent-icon {
  width: 38px; height: 38px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  border: 1px solid var(--hcb-border);
  background: var(--hcb-surface-low);
  color: var(--hcb-text-variant);
}
.hcb-recent-icon-in { background: var(--hcb-success-bg); color: var(--hcb-success); border-color: var(--hcb-success-border); }
.hcb-recent-icon-out { background: var(--hcb-error-container); color: var(--hcb-error); border-color: rgba(181,0,16,0.12); }
html.dark .hcb-recent-icon-out { background: rgba(255,180,171,0.10); color: #ffb4ab; }
.hcb-recent-meta { min-width: 0; flex: 1; }
.hcb-recent-category { font-size: 13px; font-weight: 600; color: var(--hcb-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hcb-recent-sub { font-size: 11px; color: var(--hcb-text-variant); margin-top: 2px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.hcb-recent-method {
  display: inline-flex;
  padding: 1px 6px;
  border-radius: 6px;
  background: var(--hcb-surface-low);
  border: 1px solid var(--hcb-border);
  font-size: 10px;
  font-weight: 500;
}
.hcb-recent-amount { font-size: 14px; font-weight: 600; flex-shrink: 0; }
.hcb-recent-amount-in { color: var(--hcb-success); }
.hcb-recent-amount-out { color: var(--hcb-error); }
.hcb-sync {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--hcb-border);
  font-size: 11px;
  color: var(--hcb-text-variant);
}
.hcb-sync-icon { color: var(--hcb-success); }
.hcb-sync-time { margin-left: auto; font-family: JetBrains Mono, monospace; }

/* Branch filter (Stitch: All Branches pill + dropdown) */
.hcb-branch-wrap { position: relative; display: flex; }
.hcb-branch-pill { display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 999px; background: var(--hcb-surface); border: 1px solid var(--hcb-border); font-size: 12px; font-weight: 500; color: var(--hcb-text); cursor: pointer; white-space: nowrap; }
.hcb-branch-pill-static { cursor: default; }
.hcb-branch-icon { color: var(--hcb-text-variant); flex-shrink: 0; }
.hcb-branch-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hcb-branch-caret { color: var(--hcb-text-variant); transition: transform 0.15s; }
.hcb-branch-caret-open { transform: rotate(180deg); }
.hcb-branch-menu { position: absolute; left: 0; top: calc(100% + 6px); z-index: 30; min-width: 180px; max-width: 220px; background: var(--hcb-surface); border: 1px solid var(--hcb-border); border-radius: 12px; box-shadow: 0 8px 24px rgba(0,0,0,0.12); padding: 4px; display: flex; flex-direction: column; gap: 2px; }
html.dark .hcb-branch-menu { box-shadow: 0 8px 24px rgba(0,0,0,0.45); }
.hcb-branch-item { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; padding: 8px 10px; border-radius: 8px; font-size: 12px; font-weight: 500; color: var(--hcb-text-variant); background: transparent; border: 0; cursor: pointer; text-align: left; }
.hcb-branch-item:hover { background: var(--hcb-surface-low); color: var(--hcb-text); }
.hcb-branch-item-active { background: var(--hcb-surface-low); color: var(--hcb-text); font-weight: 600; }
.hcb-branch-check { color: var(--hcb-primary); flex-shrink: 0; }
.hcb-branch-empty { font-size: 12px; color: var(--hcb-text-muted); padding: 8px 10px; }

/* Skeletons */
.hcb-skeleton { height: 120px; border-radius: 16px; background: var(--hcb-surface); border: 1px solid var(--hcb-border); animation: hcb-pulse 1.4s ease-in-out infinite; }
.hcb-skeleton-sm { height: 80px; }
@keyframes hcb-pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.55; } }
.hcb-error { text-align: center; padding: 24px; background: var(--hcb-surface); border: 1px solid var(--hcb-border); border-radius: 16px; }
.hcb-error p { font-size: 13px; color: var(--hcb-error); }
.hcb-retry { margin-top: 10px; font-size: 13px; font-weight: 600; color: var(--hcb-primary); background: none; border: 0; text-decoration: underline; cursor: pointer; }
`;
