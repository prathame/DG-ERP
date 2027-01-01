import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Plus, Pencil, RefreshCw, RotateCcw, Upload } from 'lucide-react';
import { useToast } from '../../components/ui/Toast';
import { AppModal } from '../../components/ui';
import { isMobileAppShell, isElectronAppShell } from '../../lib/mobileAppShell';
import { WebMembersLayout } from '../../../apps/web/features/hospitality/WebMembersLayout';
import { DesktopMembersLayout } from '../../../apps/desktop/src/features/hospitality/DesktopMembersLayout';
import { MobileMembersLayout } from '../../../apps/mobile/src/features/hospitality/MobileMembersLayout';
import { CsvImport } from '../../components/ui/CsvImport';
import { hospApi, type HospMember, type HospMembershipPlan } from './hospApi';
import {
  useHospShell,
  hospPageClass,
  hospEyebrowClass,
  hospTitleClass,
  hospSubClass,
  hospCardClass,
  hospPrimaryBtn,
  hospSecondaryBtn,
  hospInputClass,
  hospChipActive,
  hospChipIdle,
} from './hospUi';
import { cn, exportToCsv } from '../../lib/utils';

type Section = 'members' | 'plans';

export function HospitalityMembersView() {
  const shell = useHospShell();
  const Layout = isMobileAppShell()
    ? MobileMembersLayout
    : isElectronAppShell()
      ? DesktopMembersLayout
      : WebMembersLayout;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const pending = useRef(false);
  const reading = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const { toast } = useToast();
  const [section, setSection] = useState<Section>('members');
  const [loading, setLoading] = useState(true);
  const [plans, setPlans] = useState<HospMembershipPlan[]>([]);
  const [members, setMembers] = useState<HospMember[]>([]);
  const [confirm, setConfirm] = useState<{
    title: string;
    message: string;
    onYes: () => Promise<unknown>;
    label: string;
    done?: () => void;
  } | null>(null);

  const [planForm, setPlanForm] = useState<{
    id?: string;
    name: string;
    period: 'monthly' | 'yearly';
    fee: string;
    discountPercent: string;
    useMemberPrices: boolean;
    active: boolean;
  } | null>(null);

  const [memberForm, setMemberForm] = useState<{
    id?: string;
    name: string;
    phone: string;
    planId: string;
    status: 'active' | 'expired' | 'cancelled';
  } | null>(null);
  const [csvImportOpen, setCsvImportOpen] = useState(false);

  const load = useCallback(async () => {
    if (reading.current) return;
    reading.current = true;
    setLoading(true);
    try {
      const [p, m] = await Promise.all([hospApi.membershipPlans(), hospApi.members()]);
      if (!mounted.current) return;
      setLoadError('');
      setPlans(p.plans);
      setMembers(m.members);
    } catch (e) {
      if (mounted.current) setLoadError(e instanceof Error ? e.message : 'Failed to load memberships');
    } finally {
      reading.current = false;
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openConfirmation(value: NonNullable<typeof confirm>) {
    setError('');
    setConfirm(value);
  }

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
        setError(
          `${e instanceof Error ? e.message : 'Action failed'}. Review the refreshed registry before trying again.`,
        );
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  const [memberQ, setMemberQ] = useState('');
  const filteredMembers = members.filter(m => {
    if (statusFilter === 'current' && !m.currently_active) return false;
    if (statusFilter === 'not-current' && m.currently_active) return false;
    if (statusFilter === 'cancelled' && m.status !== 'cancelled') return false;
    const q = memberQ.trim().toLowerCase();
    if (!q) return true;
    return m.name.toLowerCase().includes(q) || m.phone.includes(q) || (m.plan_name || '').toLowerCase().includes(q);
  });

  return (
    <div className={cn(hospPageClass(shell), 'members-workspace')}>
      {loadError && (
        <div role="alert">
          Memberships could not be refreshed. {loadError}{' '}
          <button
            type="button"
            className={hospSecondaryBtn(shell)}
            disabled={busy || loading}
            onClick={() => void load()}
          >
            Retry memberships
          </button>
        </div>
      )}
      <fieldset disabled={busy || loading || !!loadError} className="members-controls">
        <Layout
          summary={
            <dl className="members-summary">
              <div>
                <dt>Members</dt>
                <dd>{members.length}</dd>
              </div>
              <div>
                <dt>Currently active</dt>
                <dd>{members.filter(member => member.currently_active).length}</dd>
              </div>
              <div>
                <dt>Active plans</dt>
                <dd>{plans.filter(plan => plan.active).length}</dd>
              </div>
            </dl>
          }
          controls={
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className={hospEyebrowClass(shell)}>Hospitality</p>
                  <h1 className={hospTitleClass(shell)}>Members</h1>
                  <p className={hospSubClass(shell)}>Plans and registry — member prices apply on new order lines</p>
                </div>
                <div className="flex gap-2 flex-wrap">
                  {section === 'plans' ? (
                    <>
                      <button
                        type="button"
                        className={hospPrimaryBtn(shell)}
                        onClick={() =>
                          setPlanForm({
                            name: '',
                            period: 'monthly',
                            fee: '0',
                            discountPercent: '0',
                            useMemberPrices: false,
                            active: true,
                          })
                        }
                      >
                        <Plus size={14} className="mr-1" /> Add plan
                      </button>
                      <button type="button" className={hospSecondaryBtn(shell)} onClick={() => setCsvImportOpen(true)}>
                        <Upload size={14} className="mr-1" /> Import
                      </button>
                      <button
                        type="button"
                        className={hospSecondaryBtn(shell)}
                        disabled={!plans.length}
                        onClick={() =>
                          exportToCsv(
                            plans.map(p => ({
                              name: p.name,
                              period: p.period,
                              fee: p.fee,
                              discountPercent: p.discount_percent,
                              useMemberPrices: p.use_member_prices ? 'Y' : 'N',
                              active: p.active === false ? 'N' : 'Y',
                            })),
                            'hotel-membership-plans',
                          )
                        }
                      >
                        <Download size={14} className="mr-1" /> Export
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className={hospPrimaryBtn(shell)}
                      disabled={!plans.length}
                      onClick={() =>
                        setMemberForm({
                          name: '',
                          phone: '',
                          planId: plans.find(p => p.active)?.id || plans[0]?.id || '',
                          status: 'active',
                        })
                      }
                    >
                      <Plus size={14} className="mr-1" /> Add member
                    </button>
                  )}
                  <button type="button" className={hospSecondaryBtn(shell)} onClick={() => void load()}>
                    <RefreshCw size={14} className="mr-1.5" />
                    Refresh
                  </button>
                </div>
              </div>

              <div className="flex gap-2 flex-wrap" role="group" aria-label="Members sections">
                {(
                  [
                    { id: 'members' as const, label: 'Member directory' },
                    { id: 'plans' as const, label: 'Plans' },
                  ] as const
                ).map(t => (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={section === t.id}
                    className={section === t.id ? hospChipActive(shell) : hospChipIdle(shell)}
                    onClick={() => setSection(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </>
          }
        >
          {loading ? (
            <div className={cn(hospCardClass(shell), 'p-8 text-center text-sm', hospSubClass(shell))}>Loading…</div>
          ) : section === 'plans' ? (
            <section className="space-y-3">
              {plans.length > 0 ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {plans.map(p => (
                    <article key={p.id} className={cn(hospCardClass(shell), 'p-4')}>
                      <div className="flex justify-between gap-2">
                        <div>
                          <h3 className="font-bold">{p.name}</h3>
                          <p className={cn('text-xs', hospSubClass(shell))}>
                            {p.period} · fee ₹{Number(p.fee).toLocaleString('en-IN')}
                            {!p.active ? ' · inactive' : ''}
                          </p>
                          <p className="text-sm mt-1">
                            {p.use_member_prices ? 'Member prices' : `${Number(p.discount_percent)}% off`}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Edit plan ${p.name}`}
                          className={hospSecondaryBtn(shell)}
                          onClick={() =>
                            setPlanForm({
                              id: p.id,
                              name: p.name,
                              period: p.period,
                              fee: String(p.fee),
                              discountPercent: String(p.discount_percent),
                              useMemberPrices: p.use_member_prices,
                              active: p.active,
                            })
                          }
                        >
                          <Pencil size={14} />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className={cn(hospCardClass(shell), 'p-8 text-center space-y-3')}>
                  <p className="font-semibold">No plans yet</p>
                  <p className={cn('text-sm max-w-sm mx-auto', hospSubClass(shell))}>
                    Create a membership plan (fee + discount or member prices), then add guests to the registry.
                  </p>
                  <button
                    type="button"
                    className={hospPrimaryBtn(shell)}
                    onClick={() =>
                      setPlanForm({
                        name: '',
                        period: 'monthly',
                        fee: '499',
                        discountPercent: '10',
                        useMemberPrices: false,
                        active: true,
                      })
                    }
                  >
                    <Plus size={14} className="mr-1" /> Add plan
                  </button>
                </div>
              )}
            </section>
          ) : (
            <section className="space-y-3">
              {!plans.length ? (
                <div className={cn(hospCardClass(shell), 'p-8 text-center space-y-3')}>
                  <p className="font-semibold">Create a plan first</p>
                  <p className={cn('text-sm', hospSubClass(shell))}>
                    Members need a plan before you can register them.
                  </p>
                  <button type="button" className={hospPrimaryBtn(shell)} onClick={() => setSection('plans')}>
                    Go to Plans
                  </button>
                </div>
              ) : (
                <>
                  <input
                    className={cn(hospInputClass(shell), 'w-full max-w-md')}
                    type="search"
                    aria-label="Search members"
                    placeholder="Search name, phone or plan"
                    value={memberQ}
                    onChange={e => setMemberQ(e.target.value)}
                  />
                  <label className="business-field">
                    Membership status
                    <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                      <option value="all">All members</option>
                      <option value="current">Currently active</option>
                      <option value="not-current">Not currently active</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </label>
                  {filteredMembers.length > 0 ? (
                    <div className="members-directory">
                      {filteredMembers.map(m => (
                        <article
                          key={m.id}
                          className={cn(hospCardClass(shell), 'p-3 flex flex-wrap justify-between gap-2 items-center')}
                        >
                          <div>
                            <p className="font-semibold">
                              {m.name} · {m.phone}
                            </p>
                            <p className={cn('text-xs', hospSubClass(shell))}>
                              {m.plan_name} · {m.status}
                              {m.currently_active ? ' · active now' : ' · not currently active'} · until{' '}
                              {String(m.valid_until).slice(0, 10)}
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              className={hospSecondaryBtn(shell)}
                              aria-label={`Renew ${m.name}`}
                              onClick={() =>
                                openConfirmation({
                                  title: 'Renew membership?',
                                  message: `Renew ${m.name} (${m.phone}) on ${m.plan_name || 'their current plan'}? Current validity ends ${String(m.valid_until).slice(0, 10)}. The server determines the new validity dates.`,
                                  label: 'Renew membership',
                                  onYes: () => hospApi.renewMember(m.id),
                                  done: () => toast('Membership renewed', 'success'),
                                })
                              }
                            >
                              <RotateCcw size={14} className="mr-1" /> Renew
                            </button>
                            <button
                              type="button"
                              className={hospSecondaryBtn(shell)}
                              aria-label={`Edit member ${m.name}`}
                              onClick={() =>
                                setMemberForm({
                                  id: m.id,
                                  name: m.name,
                                  phone: m.phone,
                                  planId: m.plan_id,
                                  status: m.status,
                                })
                              }
                            >
                              <Pencil size={14} />
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className={cn(hospCardClass(shell), 'p-8 text-center space-y-3')}>
                      <p className="font-semibold">
                        {memberQ.trim() || statusFilter !== 'all' ? 'No matches' : 'No members yet'}
                      </p>
                      <p className={cn('text-sm', hospSubClass(shell))}>
                        {memberQ.trim() || statusFilter !== 'all'
                          ? 'Try another search or membership status.'
                          : 'Register guests by phone so waiters can attach member pricing on orders.'}
                      </p>
                      {!memberQ.trim() && statusFilter === 'all' && (
                        <button
                          type="button"
                          className={hospPrimaryBtn(shell)}
                          onClick={() =>
                            setMemberForm({
                              name: '',
                              phone: '',
                              planId: plans.find(p => p.active)?.id || plans[0]?.id || '',
                              status: 'active',
                            })
                          }
                        >
                          <Plus size={14} className="mr-1" /> Add member
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </section>
          )}
        </Layout>
      </fieldset>

      {planForm && !confirm && (
        <Modal
          title={planForm.id ? 'Edit plan' : 'New plan'}
          busy={busy}
          error={error}
          onClose={() => {
            setError('');
            setPlanForm(null);
          }}
        >
          <label htmlFor="membership-field-1" className="block text-xs font-bold opacity-60 mb-1">
            Name
          </label>
          <input
            id="membership-field-1"
            className={hospInputClass(shell)}
            value={planForm.name}
            onChange={e => setPlanForm({ ...planForm, name: e.target.value })}
          />
          <label htmlFor="membership-field-2" className="block text-xs font-bold opacity-60 mb-1 mt-3">
            Period
          </label>
          <select
            id="membership-field-2"
            className={hospInputClass(shell)}
            value={planForm.period}
            onChange={e => setPlanForm({ ...planForm, period: e.target.value as 'monthly' | 'yearly' })}
          >
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
          </select>
          <label htmlFor="membership-field-3" className="block text-xs font-bold opacity-60 mb-1 mt-3">
            Fee (₹)
          </label>
          <input
            id="membership-field-3"
            className={hospInputClass(shell)}
            inputMode="decimal"
            value={planForm.fee}
            onChange={e => setPlanForm({ ...planForm, fee: e.target.value })}
          />
          <label htmlFor="membership-field-4" className="block text-xs font-bold opacity-60 mb-1 mt-3">
            Discount %
          </label>
          <input
            id="membership-field-4"
            className={hospInputClass(shell)}
            inputMode="decimal"
            value={planForm.discountPercent}
            onChange={e => setPlanForm({ ...planForm, discountPercent: e.target.value })}
          />
          <label className="flex items-center gap-2 mt-3 text-sm">
            <input
              type="checkbox"
              checked={planForm.useMemberPrices}
              onChange={e => setPlanForm({ ...planForm, useMemberPrices: e.target.checked })}
            />
            Use member prices on dishes (when set)
          </label>
          <label className="flex items-center gap-2 mt-2 text-sm">
            <input
              type="checkbox"
              checked={planForm.active}
              onChange={e => setPlanForm({ ...planForm, active: e.target.checked })}
            />
            Active
          </label>
          <div className="flex gap-2 mt-4">
            <button
              type="button"
              className={cn(hospPrimaryBtn(shell), 'flex-1')}
              onClick={() => {
                const fee = Number(planForm.fee);
                const discountPercent = Number(planForm.discountPercent);
                if (!planForm.name.trim() || !planForm.fee.trim() || !Number.isFinite(fee) || fee < 0) {
                  setError('Name and a valid fee are required');
                  return;
                }
                if (
                  !planForm.discountPercent.trim() ||
                  !Number.isFinite(discountPercent) ||
                  discountPercent < 0 ||
                  discountPercent > 100
                ) {
                  setError('Discount % must be 0–100');
                  return;
                }
                const body = {
                  name: planForm.name.trim(),
                  period: planForm.period,
                  fee,
                  discountPercent,
                  useMemberPrices: planForm.useMemberPrices,
                  active: planForm.active,
                };
                void save(
                  () => (planForm.id ? hospApi.updatePlan(planForm.id, body) : hospApi.createPlan(body)),
                  () => {
                    toast('Plan saved', 'success');
                    setPlanForm(null);
                  },
                );
              }}
            >
              Save
            </button>
            {planForm.id && (
              <button
                type="button"
                className={hospSecondaryBtn(shell)}
                onClick={() =>
                  openConfirmation({
                    title: 'Delete plan?',
                    message: `Delete ${planForm.name}? Only allowed if no members use this plan.`,
                    label: 'Delete plan',
                    onYes: () => hospApi.deletePlan(planForm.id!),
                    done: () => {
                      toast('Plan deleted', 'success');
                      setPlanForm(null);
                    },
                  })
                }
              >
                Delete
              </button>
            )}
          </div>
        </Modal>
      )}

      {memberForm && (
        <Modal
          title={memberForm.id ? 'Edit member' : 'Add member'}
          busy={busy}
          error={error}
          onClose={() => {
            setError('');
            setMemberForm(null);
          }}
        >
          <label htmlFor="membership-field-5" className="block text-xs font-bold opacity-60 mb-1">
            Name
          </label>
          <input
            id="membership-field-5"
            className={hospInputClass(shell)}
            value={memberForm.name}
            onChange={e => setMemberForm({ ...memberForm, name: e.target.value })}
          />
          <label htmlFor="membership-field-6" className="block text-xs font-bold opacity-60 mb-1 mt-3">
            Phone
          </label>
          <input
            id="membership-field-6"
            className={hospInputClass(shell)}
            type="tel"
            value={memberForm.phone}
            onChange={e => setMemberForm({ ...memberForm, phone: e.target.value })}
          />
          <label htmlFor="membership-field-7" className="block text-xs font-bold opacity-60 mb-1 mt-3">
            Plan
          </label>
          <select
            id="membership-field-7"
            className={hospInputClass(shell)}
            value={memberForm.planId}
            onChange={e => setMemberForm({ ...memberForm, planId: e.target.value })}
          >
            {plans.map(p => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.active ? '' : ' (inactive)'}
              </option>
            ))}
          </select>
          {memberForm.id && (
            <>
              <label htmlFor="membership-field-8" className="block text-xs font-bold opacity-60 mb-1 mt-3">
                Status
              </label>
              <select
                id="membership-field-8"
                className={hospInputClass(shell)}
                value={memberForm.status}
                onChange={e =>
                  setMemberForm({
                    ...memberForm,
                    status: e.target.value as 'active' | 'expired' | 'cancelled',
                  })
                }
              >
                <option value="active">Active</option>
                <option value="expired">Expired</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </>
          )}
          <button
            type="button"
            className={cn(hospPrimaryBtn(shell), 'w-full mt-4')}
            onClick={() => {
              if (!memberForm.name.trim() || !memberForm.phone.trim() || !memberForm.planId) {
                setError('Name, phone, and plan required');
                return;
              }
              const body = { name: memberForm.name.trim(), phone: memberForm.phone.trim(), planId: memberForm.planId };
              void save(
                () =>
                  memberForm.id
                    ? hospApi.updateMember(memberForm.id, { ...body, status: memberForm.status })
                    : hospApi.createMember(body),
                () => {
                  toast('Member saved', 'success');
                  setMemberForm(null);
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
            void load();
          }}
        >
          <p>{confirm.message}</p>
          {error && <p>Close this confirmation to refresh the registry before another attempt.</p>}
          <button
            type="button"
            className={hospPrimaryBtn(shell)}
            disabled={!!error}
            onClick={() =>
              void save(confirm.onYes, () => {
                confirm.done?.();
                setConfirm(null);
              })
            }
          >
            {confirm.label}
          </button>
        </Modal>
      )}

      {csvImportOpen && (
        <CsvImport
          itemLabel="plans"
          templateName="hotel-membership-plans"
          columns={[
            { key: 'name', label: 'Plan name', required: true },
            { key: 'period', label: 'Period (monthly/yearly)' },
            { key: 'fee', label: 'Fee', required: true },
            { key: 'discountPercent', label: 'Discount %' },
            { key: 'useMemberPrices', label: 'Use member prices (Y/N)' },
            { key: 'active', label: 'Active (Y/N)' },
          ]}
          onClose={() => {
            if (pending.current) return;
            setCsvImportOpen(false);
            void load();
          }}
          onImport={async rows => {
            if (pending.current) return { success: 0, errors: ['An import is already running'] };
            pending.current = true;
            setBusy(true);
            try {
              const result = await hospApi.importPlansBatch(rows);
              return { success: result.success, errors: result.errors || [] };
            } catch (err) {
              return {
                success: 0,
                uncertain: true,
                errors: [
                  err instanceof Error
                    ? err.message
                    : 'Import result could not be confirmed. Review the refreshed plans before retrying.',
                ],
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
