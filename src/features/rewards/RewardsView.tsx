import React, { useState, useEffect, useCallback, useRef } from 'react';
import { exportToCsv, formatDate } from '../../lib/utils';
import { api, invalidateCache } from '../../api';
import type { RewardPoint } from '../../types';
import { useToast, LoadingSpinner, AppModal } from '../../components/ui';
import { CustomerCareSurface } from '../customer-care/CustomerCareSurface';
import { ReportLedger } from '../../../packages/design/reports';

type RewardSummary = { vendorName: string; productsSold: number; totalRewardPoints: number };

export function RewardsView({ user }: { user?: { role?: string; vendorId?: string } | null }) {
  const { toast } = useToast();
  const vendorId = user?.role === 'Vendor' ? user?.vendorId : undefined;
  const [rewards, setRewards] = useState<RewardPoint[]>([]);
  const [balance, setBalance] = useState(0);
  const [filter, setFilter] = useState<'All' | 'Earned' | 'Redeemed'>('All');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [summary, setSummary] = useState<RewardSummary[]>([]);
  const [redeemModalOpen, setRedeemModalOpen] = useState(false);
  const [redeemForm, setRedeemForm] = useState({ points: '', description: '' });
  const [redeemSubmitting, setRedeemSubmitting] = useState(false);
  const [redeemError, setRedeemError] = useState<string | null>(null);
  const [redemptionSettings, setRedemptionSettings] = useState<{ minBalance: number; minPoints: number } | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [settingsRetry, setSettingsRetry] = useState(0);
  const version = useRef(0);
  const pending = useRef(false);

  const load = useCallback(async () => {
    const request = ++version.current;
    setLoading(true);
    setLoadError(null);
    try {
      if (vendorId) {
        const [rows, dashboard] = await Promise.all([
          api.rewards.list(filter !== 'All' ? filter : undefined, vendorId),
          api.dashboard.vendor(vendorId),
        ]);
        if (request !== version.current) return;
        setRewards(rows);
        setBalance(dashboard.vendor.totalRewardPoints ?? 0);
        setSummary([
          {
            vendorName: dashboard.vendor.name,
            productsSold: dashboard.vendor.totalSales ?? 0,
            totalRewardPoints: dashboard.vendor.totalRewardPoints ?? 0,
          },
        ]);
      } else {
        const [rows, points, report] = await Promise.all([
          api.rewards.list(filter !== 'All' ? filter : undefined),
          api.rewards.balance(),
          api.dashboard.rewardsSummary().catch(() => null),
        ]);
        if (request !== version.current) return;
        setRewards(rows);
        setBalance(points.balance);
        const vendors = (
          report as unknown as { vendors?: { name: string; productsSold: number; rewardPoints: number }[] }
        )?.vendors;
        setSummary(
          (vendors || []).map(row => ({
            vendorName: row.name,
            productsSold: row.productsSold,
            totalRewardPoints: row.rewardPoints,
          })),
        );
      }
    } catch (error) {
      if (request === version.current) setLoadError(error instanceof Error ? error.message : 'Rewards could not load');
    } finally {
      if (request === version.current) setLoading(false);
    }
  }, [filter, vendorId]);
  useEffect(() => {
    void load();
    return () => {
      version.current += 1;
    };
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    setSettingsError(null);
    setRedemptionSettings(null);
    api.redemptionSettings
      .get()
      .then(data => {
        if (!cancelled) setRedemptionSettings(data);
      })
      .catch(error => {
        if (!cancelled) setSettingsError(error instanceof Error ? error.message : 'Redemption settings could not load');
      });
    return () => {
      cancelled = true;
    };
  }, [settingsRetry]);

  const blocked = loading || !!loadError || !redemptionSettings || redeemSubmitting;
  const close = () => {
    if (!pending.current) setRedeemModalOpen(false);
  };
  const handleRedeem = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending.current || blocked || !redemptionSettings) return;
    const points = parseInt(redeemForm.points, 10);
    let error = '';
    if (!points || points <= 0) error = 'Enter valid points';
    else if (points > balance) error = 'Insufficient balance';
    else if (balance < redemptionSettings.minBalance)
      error = `Minimum balance of ${redemptionSettings.minBalance} pts required to redeem`;
    else if (points < redemptionSettings.minPoints)
      error = `Minimum ${redemptionSettings.minPoints} pts per redemption`;
    if (error) {
      setRedeemError(error);
      return;
    }
    pending.current = true;
    setRedeemSubmitting(true);
    setRedeemError(null);
    try {
      await api.rewards.create({
        userId: 'D1',
        points,
        type: 'Redeemed',
        description: redeemForm.description || 'Points redeemed',
        vendorId,
      });
      setRedeemModalOpen(false);
      setRedeemForm({ points: '', description: '' });
      toast('Points redeemed', 'success');
      if (vendorId) invalidateCache(`/dashboard/vendor/${vendorId}`);
      await load();
    } catch (error) {
      setRedeemError(error instanceof Error ? error.message : 'Redemption failed');
    } finally {
      pending.current = false;
      setRedeemSubmitting(false);
    }
  };

  return (
    <>
      <CustomerCareSurface
        title="Rewards"
        description="Track earned points, redemptions and vendor balances."
        summary={
          <>
            <section className="business-sheet care-balance" aria-label="Points balance">
              <p>Total points balance</p>
              <strong>
                {loading ? 'Loading…' : loadError ? 'Unavailable' : `${balance.toLocaleString('en-IN')} pts`}
              </strong>
              {redemptionSettings && (
                <p className="record-field-hint">
                  Redeem when balance ≥ {redemptionSettings.minBalance} pts. Minimum {redemptionSettings.minPoints} pts
                  per redemption.
                </p>
              )}
              {!redemptionSettings && !settingsError && <p role="status">Loading redemption settings…</p>}
              {settingsError && (
                <div role="alert">
                  <p className="record-field-error">{settingsError}</p>
                  <div className="business-actions">
                    <button type="button" onClick={() => setSettingsRetry(value => value + 1)}>
                      Retry settings
                    </button>
                  </div>
                </div>
              )}
              <div className="business-actions">
                <button
                  type="button"
                  className="business-primary"
                  disabled={blocked}
                  onClick={() => {
                    setRedeemError(null);
                    setRedeemModalOpen(true);
                  }}
                >
                  Redeem points
                </button>
                <button type="button" disabled={redeemSubmitting} onClick={() => setFilter('Redeemed')}>
                  Redemption history
                </button>
              </div>
            </section>
            {!loading && !loadError && !!summary.length && (
              <ReportLedger
                title="Vendor reward summary"
                columns={[
                  { key: 'name', label: 'Vendor' },
                  { key: 'sold', label: 'Products sold', numeric: true },
                  { key: 'points', label: 'Points', numeric: true },
                ]}
                rows={summary.map((row, index) => ({
                  id: String(index),
                  cells: { name: row.vendorName, sold: row.productsSold, points: row.totalRewardPoints },
                }))}
              />
            )}
          </>
        }
        controls={
          <>
            <h3>Points history</h3>
            <div className="business-actions">
              {(['All', 'Earned', 'Redeemed'] as const).map(value => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={filter === value}
                  disabled={redeemSubmitting}
                  onClick={() => setFilter(value)}
                >
                  {value}
                </button>
              ))}
              <button
                type="button"
                disabled={loading || !!loadError || !rewards.length || redeemSubmitting}
                onClick={() =>
                  exportToCsv(
                    rewards.map(row => ({
                      id: row.id,
                      date: row.date,
                      type: row.type,
                      points: row.points,
                      description: row.description,
                    })),
                    'rewards',
                  )
                }
              >
                Export CSV
              </button>
            </div>
          </>
        }
      >
        {loading ? (
          <div className="business-empty" role="status">
            <LoadingSpinner /> Loading rewards…
          </div>
        ) : loadError ? (
          <div className="business-sheet accounts-register-controls" role="alert">
            <p className="record-field-error">{loadError}</p>
            <div className="business-actions">
              <button type="button" disabled={redeemSubmitting} onClick={() => void load()}>
                Retry loading
              </button>
            </div>
          </div>
        ) : (
          <ReportLedger
            title="Points transactions"
            columns={[
              { key: 'description', label: 'Description' },
              { key: 'date', label: 'Date' },
              { key: 'type', label: 'Type' },
              { key: 'points', label: 'Points', numeric: true },
            ]}
            rows={rewards.map(row => ({
              id: row.id,
              cells: {
                description: row.description,
                date: formatDate(row.date),
                type: row.type,
                points: `${row.type === 'Earned' ? '+' : '-'}${row.points}`,
              },
              tones: { points: row.type === 'Earned' ? 'positive' : 'negative' },
            }))}
            empty="No points history in this filter. Points are earned when products are sold."
          />
        )}
      </CustomerCareSurface>
      {redeemModalOpen && redemptionSettings && (
        <AppModal
          title="Redeem points"
          subtitle={`Minimum balance: ${redemptionSettings.minBalance} pts · Minimum redemption: ${redemptionSettings.minPoints} pts`}
          onClose={close}
          closeDisabled={redeemSubmitting}
          footer={
            <div className="business-actions">
              <button type="button" disabled={redeemSubmitting} onClick={close}>
                Cancel
              </button>
              <button type="submit" form="reward-redemption" disabled={blocked}>
                {redeemSubmitting ? 'Redeeming…' : 'Redeem'}
              </button>
            </div>
          }
        >
          <form id="reward-redemption" onSubmit={handleRedeem}>
            {redeemError && (
              <p className="record-field-error" role="alert">
                {redeemError}
              </p>
            )}
            <fieldset disabled={blocked} className="voucher-editor-fields record-editor-grid">
              <label className="business-field">
                <span>Points to redeem</span>
                <input
                  type="number"
                  min={redemptionSettings.minPoints}
                  max={balance}
                  value={redeemForm.points}
                  onChange={event => setRedeemForm({ ...redeemForm, points: event.target.value })}
                />
              </label>
              <label className="business-field">
                <span>Description (optional)</span>
                <input
                  value={redeemForm.description}
                  onChange={event => setRedeemForm({ ...redeemForm, description: event.target.value })}
                  placeholder="e.g. Gift voucher"
                />
              </label>
            </fieldset>
          </form>
        </AppModal>
      )}
    </>
  );
}
