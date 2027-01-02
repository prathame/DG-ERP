import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Smartphone, Monitor, Plus, Unlink, RefreshCw, KeyRound, Bell, Copy, Check, Trash2 } from 'lucide-react';
import { session } from '../../lib/session';
import { AppModal, useToast } from '../../components/ui';
import { cn } from '../../lib/utils';
import { mobileFeatureOptions, normalizeMobileFeatures, type MobileFeatures } from '../../../shared/mobileFeatures';

type AccessMode = 'mobile' | 'desktop' | 'browser' | 'both';

type DeviceSlot = {
  id: string;
  userId: string;
  deviceKind: 'mobile' | 'desktop';
  machineId: string | null;
  label: string | null;
  boundAt: string | null;
  lastSeen: string | null;
};

type SeatUser = {
  id: string;
  email: string;
  name: string;
  role: string;
  mobileSlots: number;
  desktopSlots: number;
  devices: DeviceSlot[];
  whatsappApiAllowed?: boolean;
  whatsappPhoneNumberId?: string;
  whatsappAccessTokenConfigured?: boolean;
  whatsappAccessToken?: string;
};

type SeatsPayload = {
  clientAccessMode: AccessMode | null;
  businessType?: string;
  companySessionLock?: boolean;
  /** Plan-wide login user cap (-1 = unlimited) — separate from per-user device slots below. */
  planMaxUsers?: number;
  activeUserCount?: number;
  mobileFeatures?: MobileFeatures;
  whatsappBusinessEnabled?: boolean;
  whatsappSendMode?: string | null;
  activeSession: {
    userId: string;
    userName: string;
    client: string;
    expiresAt: string;
  } | null;
  users: SeatUser[];
};

type ResetModal = {
  resetLink: string;
  expiresAt: string;
  userName: string;
  email: string;
};

interface Props {
  tenantId: string;
  /** Refresh parent tenant Users table after create/delete. */
  onUsersChanged?: () => void;
}

export function ServiceCloudSeatsPanel(props: Props) {
  return (
    <React.Fragment key={props.tenantId}>
      <ServiceCloudSeatsWorkspace {...props} />
    </React.Fragment>
  );
}

function ServiceCloudSeatsWorkspace({ tenantId, onUsersChanged }: Props) {
  const { toast } = useToast();
  const [data, setData] = useState<SeatsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const pending = useRef(false);
  const mounted = useRef(false);
  const readVersion = useRef(0);
  const previousData = useRef<SeatsPayload | null>(null);
  const [confirmation, setConfirmation] = useState<
    { kind: 'unbind'; id: string } | { kind: 'delete'; user: SeatUser } | null
  >(null);
  const [search, setSearch] = useState('');
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [saving, setSaving] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    mobileSlots: 1,
    desktopSlots: 1,
  });
  const [editSlots, setEditSlots] = useState<Record<string, { mobile: number; desktop: number }>>({});
  const [waEdit, setWaEdit] = useState<
    Record<string, { allowed: boolean; phoneNumberId: string; accessToken: string }>
  >({});
  const [resetModal, setResetModal] = useState<ResetModal | null>(null);
  const [copied, setCopied] = useState(false);
  const [notifyUser, setNotifyUser] = useState<SeatUser | null>(null);
  const [notifyForm, setNotifyForm] = useState({ title: '', message: '' });

  const token = () => session.getToken();

  const load = useCallback(() => {
    const version = ++readVersion.current;
    setLoading(true);
    setLoadError('');
    fetch(`/api/super-admin/tenants/${tenantId}/service-cloud`, {
      headers: { Authorization: `Bearer ${session.getToken()}` },
    })
      .then(async response => {
        if (!response.ok) throw new Error((await response.json()).error || 'Failed to load');
        return response.json();
      })
      .then((rawPayload: SeatsPayload) => {
        const payload = {
          ...rawPayload,
          mobileFeatures: rawPayload.mobileFeatures
            ? normalizeMobileFeatures(rawPayload.mobileFeatures, rawPayload.businessType)
            : rawPayload.mobileFeatures,
        };
        if (!mounted.current || version !== readVersion.current) return;
        const previous = previousData.current;
        setData(payload);
        setEditSlots(drafts =>
          Object.fromEntries(
            payload.users.map(user => {
              const old = previous?.users.find(item => item.id === user.id);
              const draft = drafts[user.id];
              const dirty = draft && old && (draft.mobile !== old.mobileSlots || draft.desktop !== old.desktopSlots);
              return [user.id, dirty ? draft : { mobile: user.mobileSlots, desktop: user.desktopSlots }];
            }),
          ),
        );
        setWaEdit(drafts =>
          Object.fromEntries(
            payload.users.map(user => {
              const old = previous?.users.find(item => item.id === user.id);
              const draft = drafts[user.id];
              const dirty =
                draft &&
                old &&
                (draft.allowed !== !!old.whatsappApiAllowed ||
                  draft.phoneNumberId !== (old.whatsappPhoneNumberId || '') ||
                  !!draft.accessToken);
              return [
                user.id,
                dirty
                  ? draft
                  : {
                      allowed: !!user.whatsappApiAllowed,
                      phoneNumberId: user.whatsappPhoneNumberId || '',
                      accessToken: '',
                    },
              ];
            }),
          ),
        );
        previousData.current = payload;
      })
      .catch(err => {
        if (mounted.current && version === readVersion.current)
          setLoadError(err instanceof Error ? err.message : 'Could not load seats');
      })
      .finally(() => {
        if (mounted.current && version === readVersion.current) setLoading(false);
      });
  }, [tenantId]);

  useEffect(() => {
    load();
  }, [load]);

  const setMode = async (mode: AccessMode) => {
    if (pending.current || loading || !data || loadError) return;
    pending.current = true;
    setError('');
    setSaving(true);
    try {
      const res = await fetch(`/api/super-admin/tenants/${tenantId}/service-cloud/access-mode`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({ clientAccessMode: mode }),
      });
      if (!mounted.current) return;
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      toast('Access mode updated', 'success');
      load();
    } catch (err) {
      if (mounted.current) setError(`${(err as Error).message}. Review the current state before retrying.`);
    } finally {
      pending.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  const saveMobileFeatures = async (next: MobileFeatures) => {
    if (pending.current || loading || !data || loadError) return;
    pending.current = true;
    setError('');
    setSaving(true);
    try {
      const res = await fetch(`/api/super-admin/tenants/${tenantId}/service-cloud/mobile-features`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({ mobileFeatures: next }),
      });
      if (!mounted.current) return;
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      toast('Mobile features updated', 'success');
      load();
    } catch (err) {
      if (mounted.current) setError(`${(err as Error).message}. Review the current state before retrying.`);
    } finally {
      pending.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  const addUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (![form.mobileSlots, form.desktopSlots].every(value => Number.isInteger(value) && value >= 0 && value <= 20)) {
      setError('Device slot counts must be whole numbers from 0 to 20');
      return;
    }
    if (pending.current || loading || !data || loadError) return;
    pending.current = true;
    setError('');
    setSaving(true);
    try {
      const res = await fetch(`/api/super-admin/tenants/${tenantId}/service-cloud/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify(form),
      });
      if (!mounted.current) return;
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      toast('User created with device slots', 'success');
      setShowAdd(false);
      setForm({ name: '', email: '', password: '', mobileSlots: 1, desktopSlots: 1 });
      load();
      onUsersChanged?.();
    } catch (err) {
      if (mounted.current) setError(`${(err as Error).message}. Review the current state before retrying.`);
    } finally {
      pending.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  const saveSlots = async (userId: string) => {
    const slots = editSlots[userId];
    if (!slots) return;
    if (![slots.mobile, slots.desktop].every(value => Number.isInteger(value) && value >= 0 && value <= 20)) {
      setError('Device slot counts must be whole numbers from 0 to 20');
      return;
    }
    if (pending.current || loading || !data || loadError) return;
    pending.current = true;
    setError('');
    setSaving(true);
    try {
      const res = await fetch(`/api/super-admin/tenants/${tenantId}/service-cloud/users/${userId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({ mobileSlots: slots.mobile, desktopSlots: slots.desktop }),
      });
      if (!mounted.current) return;
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      setEditSlots(drafts => {
        const next = { ...drafts };
        delete next[userId];
        return next;
      });
      toast('Device slots updated', 'success');
      load();
    } catch (err) {
      if (mounted.current) setError(`${(err as Error).message}. Review the current state before retrying.`);
    } finally {
      pending.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  const saveWhatsAppUser = async (userId: string) => {
    const wa = waEdit[userId];
    if (!wa) return;
    if (pending.current || loading || !data || loadError) return;
    pending.current = true;
    setError('');
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        whatsappApiAllowed: wa.allowed,
        whatsappPhoneNumberId: wa.phoneNumberId,
      };
      if (wa.accessToken && !/^•+$/.test(wa.accessToken)) {
        body.whatsappAccessToken = wa.accessToken;
      }
      const res = await fetch(`/api/super-admin/tenants/${tenantId}/service-cloud/users/${userId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify(body),
      });
      if (!mounted.current) return;
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      setWaEdit(drafts => {
        const next = { ...drafts };
        delete next[userId];
        return next;
      });
      toast('WhatsApp settings saved', 'success');
      load();
    } catch (err) {
      if (mounted.current) setError(`${(err as Error).message}. Review the current state before retrying.`);
    } finally {
      pending.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  const unbind = async (slotId: string) => {
    if (pending.current || loading || !data || loadError) return;
    pending.current = true;
    setError('');
    setSaving(true);
    try {
      const res = await fetch(`/api/super-admin/tenants/${tenantId}/service-cloud/slots/${slotId}/unbind`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token()}` },
      });
      if (!mounted.current) return;
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      setConfirmation(null);
      toast('Device unbound', 'success');
      load();
    } catch (err) {
      if (mounted.current) setError(`${(err as Error).message}. Review the current state before retrying.`);
    } finally {
      pending.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  const shareReset = async (u: SeatUser) => {
    if (pending.current || loading || !data || loadError) return;
    pending.current = true;
    setError('');
    setSaving(true);
    try {
      const res = await fetch(`/api/super-admin/tenants/${tenantId}/reset-token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({ email: u.email }),
      });
      if (!mounted.current) return;
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      const body = (await res.json()) as ResetModal;
      setResetModal(body);
      setCopied(false);
    } catch (err) {
      if (mounted.current) setError(`${(err as Error).message}. Review the current state before retrying.`);
    } finally {
      pending.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  const sendNotify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifyUser) return;
    if (pending.current || loading || !data || loadError) return;
    pending.current = true;
    setError('');
    setSaving(true);
    try {
      const res = await fetch(`/api/super-admin/tenants/${tenantId}/notify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({
          title: notifyForm.title,
          message: notifyForm.message,
          userId: notifyUser.id,
        }),
      });
      if (!mounted.current) return;
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      toast(`Notification sent to ${notifyUser.name}`, 'success');
      setNotifyUser(null);
      setNotifyForm({ title: '', message: '' });
    } catch (err) {
      if (mounted.current) setError(`${(err as Error).message}. Review the current state before retrying.`);
    } finally {
      pending.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  const deleteUser = async (u: SeatUser) => {
    if (pending.current || loading || !data || loadError) return;
    pending.current = true;
    setError('');
    setSaving(true);
    try {
      const res = await fetch(`/api/super-admin/tenants/${tenantId}/service-cloud/users/${u.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token()}` },
      });
      if (!mounted.current) return;
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      setConfirmation(null);
      toast('User deleted', 'success');
      load();
      onUsersChanged?.();
    } catch (err) {
      if (mounted.current) setError(`${(err as Error).message}. Review the current state before retrying.`);
    } finally {
      pending.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  if (!data)
    return (
      <section className="seat-workspace">
        <h2>Cloud user access</h2>
        {loading ? (
          <p role="status">Loading cloud seats…</p>
        ) : (
          <div role="alert">
            {loadError}
            <button type="button" onClick={load}>
              Retry seats
            </button>
          </div>
        )}
      </section>
    );

  const mode = data?.clientAccessMode;
  const isService = data?.businessType === 'service';
  const companyLock = data?.companySessionLock ?? isService;
  const planMaxUsers = data?.planMaxUsers ?? -1;
  const activeUserCount = data?.activeUserCount ?? (data?.users.length || 0);
  const atUserCap = planMaxUsers !== -1 && activeUserCount >= planMaxUsers;

  return (
    <div className="seat-workspace">
      {loadError && (
        <p role="alert">
          {loadError}{' '}
          <button type="button" disabled={loading || saving} onClick={load}>
            Retry seats
          </button>
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <fieldset disabled={saving || loading || !!loadError} className="seat-controls">
        <div className="p-6 border-b border-gray-100 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Cloud user access</h2>
            <p className="text-sm text-gray-500 mt-1">
              Cap Online, cloud desktop, and browser. Laptop / desktop slots are shared with browser login. Not Offline
              Mobile (DG-SM).
              {companyLock
                ? ' Service: one live session company-wide; 5‑minute idle release.'
                : ' Multi-user: several people can work at once (DB locks on payments).'}
            </p>
          </div>
          <button
            type="button"
            onClick={load}
            className="p-2 rounded-lg hover:bg-gray-50 text-gray-500"
            aria-label="Refresh seats"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div>
            <p className="text-xs font-bold text-gray-500 uppercase mb-2">Client access mode</p>
            <div className="flex flex-wrap gap-2">
              {(['mobile', 'desktop', 'browser', 'both'] as AccessMode[]).map(m => (
                <button
                  key={m}
                  type="button"
                  disabled={saving}
                  aria-pressed={mode === m}
                  onClick={() => setMode(m)}
                  className={`px-4 py-2 rounded-xl text-sm font-semibold border transition-colors ${
                    mode === m
                      ? 'bg-brand text-white border-brand'
                      : 'bg-white text-gray-700 border-gray-200 hover:border-brand/40'
                  }`}
                >
                  {m === 'both'
                    ? 'All (mobile + laptop + browser)'
                    : m === 'mobile'
                      ? 'Mobile only'
                      : m === 'browser'
                        ? 'Browser only'
                        : 'Laptop / Browser'}
                </button>
              ))}
            </div>
            {!mode && (
              <p className="text-xs text-amber-600 mt-2">
                Not set — clients cannot claim devices until you choose a mode.
              </p>
            )}
          </div>

          {!isService && data?.mobileFeatures && (mode === 'mobile' || mode === 'both') && (
            <div>
              <p className="text-xs font-bold text-gray-500 uppercase mb-2">Cap / mobile tabs</p>
              <p className="text-[11px] text-gray-400 mb-2">
                Grant or deny each tab on Cap Online for this company. Settings stays available on device.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {mobileFeatureOptions(data.businessType).map(({ key, label }) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl border border-gray-200 text-sm cursor-pointer hover:border-gray-300"
                  >
                    <input
                      type="checkbox"
                      disabled={saving}
                      checked={Boolean(data.mobileFeatures?.[key])}
                      onChange={e => {
                        if (!data.mobileFeatures) return;
                        void saveMobileFeatures({ ...data.mobileFeatures, [key]: e.target.checked });
                      }}
                      className="rounded border-gray-300 text-brand focus:ring-brand"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>
          )}

          {data?.activeSession && companyLock && (
            <div className="rounded-xl bg-amber-50 border border-amber-100 px-4 py-3 text-sm text-amber-800">
              Live session: <strong>{data.activeSession.userName}</strong> on {data.activeSession.client}
              <span className="text-amber-600">
                {' '}
                · expires {new Date(data.activeSession.expiresAt).toLocaleString('en-IN')}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-gray-500 uppercase">Users (password, devices, notify)</p>
              <p className="text-[11px] text-gray-400 mt-0.5">
                {planMaxUsers === -1
                  ? `${activeUserCount} user${activeUserCount === 1 ? '' : 's'} · plan: unlimited`
                  : `${activeUserCount} of ${planMaxUsers} users on plan`}
                {' — device slots below are separate from this plan cap.'}
              </p>
            </div>
            <button
              type="button"
              disabled={atUserCap}
              title={atUserCap ? 'Plan user limit reached — upgrade the plan to add more users' : undefined}
              onClick={() => setShowAdd(v => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand/10 text-brand text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Plus size={14} /> Add user
            </button>
          </div>

          {atUserCap && (
            <p className="text-xs text-amber-600 -mt-2">
              Plan limit reached: this tenant's plan allows {planMaxUsers} users. Upgrade the plan (Tenant → Change
              Plan) to add more.
            </p>
          )}

          {showAdd && (
            <form
              onSubmit={addUser}
              className="grid sm:grid-cols-2 gap-3 p-4 rounded-xl bg-gray-50 border border-gray-100"
            >
              <input
                required
                aria-label="New user name"
                placeholder="Name"
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-gray-200 text-sm"
              />
              <input
                required
                type="email"
                aria-label="New user email"
                placeholder="Email"
                value={form.email}
                onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-gray-200 text-sm"
              />
              <input
                required
                type="password"
                minLength={8}
                aria-label="New user password"
                autoComplete="new-password"
                placeholder="Password (min 8)"
                value={form.password}
                onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-gray-200 text-sm"
              />
              <div className="flex gap-3">
                <label className="flex-1 text-xs text-gray-500">
                  Mobile (phone app)
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={form.mobileSlots}
                    onChange={e => setForm(f => ({ ...f, mobileSlots: Number(e.target.value) }))}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-gray-200 text-sm"
                  />
                </label>
                <label className="flex-1 text-xs text-gray-500">
                  Laptop / Browser
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={form.desktopSlots}
                    onChange={e => setForm(f => ({ ...f, desktopSlots: Number(e.target.value) }))}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-gray-200 text-sm"
                  />
                </label>
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2">
                <button type="button" onClick={() => setShowAdd(false)} className="px-3 py-2 text-sm text-gray-600">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-semibold disabled:opacity-50"
                >
                  Create
                </button>
              </div>
            </form>
          )}

          <label className="business-field">
            Find a user
            <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Name or email" />
          </label>
          <div className="seat-user-list">
            {(data?.users ?? [])
              .filter(user => `${user.name} ${user.email}`.toLowerCase().includes(search.trim().toLowerCase()))
              .map(u => {
                const devices = Array.isArray(u.devices) ? u.devices : [];
                const slots = editSlots[u.id] || {
                  mobile: Number(u.mobileSlots) || 0,
                  desktop: Number(u.desktopSlots) || 0,
                };
                const dirty = slots.mobile !== u.mobileSlots || slots.desktop !== u.desktopSlots;
                const wa = waEdit[u.id] || {
                  allowed: !!u.whatsappApiAllowed,
                  phoneNumberId: u.whatsappPhoneNumberId || '',
                  accessToken: '',
                };
                const waDirty =
                  wa.allowed !== !!u.whatsappApiAllowed ||
                  wa.phoneNumberId !== (u.whatsappPhoneNumberId || '') ||
                  (!!wa.accessToken && !/^•+$/.test(wa.accessToken));
                const isLive = data?.activeSession?.userId === u.id;
                const showWaSelected = !!data?.whatsappBusinessEnabled && data.whatsappSendMode === 'company_selected';
                const showWaPerUser = !!data?.whatsappBusinessEnabled && data.whatsappSendMode === 'per_user';
                return (
                  <article key={u.id} aria-label={u.name || u.email} className="seat-user-card space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-gray-900 flex items-center gap-2">
                          {u.name || 'User'}
                          {isLive && (
                            <span className="text-[10px] font-bold uppercase tracking-wide bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">
                              Live
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-gray-500">
                          {u.email || '—'} · {u.role || 'Staff'}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void shareReset(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-50 text-sky-800 border border-sky-100"
                        >
                          <KeyRound size={12} /> Share reset link
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => {
                            setError('');
                            setNotifyUser(u);
                            setNotifyForm({ title: '', message: '' });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-100"
                        >
                          <Bell size={12} /> Notify
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => {
                            setError('');
                            setConfirmation({ kind: 'delete', user: u });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-800 border border-rose-100"
                        >
                          <Trash2 size={12} /> Delete
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-end gap-2">
                      <label className="text-xs text-gray-500">
                        <span className="inline-flex items-center gap-1">
                          <Smartphone size={12} /> Mobile
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={20}
                          value={slots.mobile}
                          onChange={e =>
                            setEditSlots(s => ({
                              ...s,
                              [u.id]: { ...slots, mobile: Number(e.target.value) },
                            }))
                          }
                          className="mt-1 w-20 px-2 py-1.5 rounded-lg border border-gray-200 text-sm"
                        />
                      </label>
                      <label className="text-xs text-gray-500">
                        <span className="inline-flex items-center gap-1">
                          <Monitor size={12} /> Laptop / Browser
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={20}
                          value={slots.desktop}
                          onChange={e =>
                            setEditSlots(s => ({
                              ...s,
                              [u.id]: { ...slots, desktop: Number(e.target.value) },
                            }))
                          }
                          className="mt-1 w-20 px-2 py-1.5 rounded-lg border border-gray-200 text-sm"
                        />
                      </label>
                      {dirty && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => saveSlots(u.id)}
                          className="px-3 py-1.5 rounded-lg bg-brand text-white text-xs font-semibold disabled:opacity-50"
                        >
                          Save slots
                        </button>
                      )}
                    </div>

                    {(showWaSelected || showWaPerUser) && (
                      <div className="rounded-lg bg-emerald-50/60 border border-emerald-100 p-3 space-y-2">
                        <p className="text-xs font-bold text-emerald-800 uppercase tracking-wider">WhatsApp Business</p>
                        {showWaSelected && (
                          <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={wa.allowed}
                              onChange={e =>
                                setWaEdit(s => ({
                                  ...s,
                                  [u.id]: { ...wa, allowed: e.target.checked },
                                }))
                              }
                            />
                            Use company WhatsApp
                          </label>
                        )}
                        {showWaPerUser && (
                          <div className="grid sm:grid-cols-2 gap-2">
                            <label className="text-xs text-gray-500">
                              Phone number ID
                              <input
                                type="text"
                                value={wa.phoneNumberId}
                                onChange={e =>
                                  setWaEdit(s => ({
                                    ...s,
                                    [u.id]: { ...wa, phoneNumberId: e.target.value },
                                  }))
                                }
                                className="mt-1 w-full px-2 py-1.5 rounded-lg border border-gray-200 text-sm"
                                placeholder="Meta phone_number_id"
                              />
                            </label>
                            <label className="text-xs text-gray-500">
                              Access token
                              <input
                                type="password"
                                value={wa.accessToken}
                                onChange={e =>
                                  setWaEdit(s => ({
                                    ...s,
                                    [u.id]: { ...wa, accessToken: e.target.value },
                                  }))
                                }
                                className="mt-1 w-full px-2 py-1.5 rounded-lg border border-gray-200 text-sm font-mono"
                                placeholder={
                                  u.whatsappAccessTokenConfigured ? 'Configured — paste to replace' : 'Access token'
                                }
                                autoComplete="off"
                              />
                            </label>
                          </div>
                        )}
                        {waDirty && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void saveWhatsAppUser(u.id)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                          >
                            Save WhatsApp
                          </button>
                        )}
                      </div>
                    )}

                    {devices.length === 0 ? (
                      <p className="text-xs text-gray-400">No device slots yet — set counts above and save.</p>
                    ) : (
                      <div className="space-y-2">
                        {(() => {
                          const mobile = devices.filter(d => d.deviceKind === 'mobile');
                          const desktop = devices.filter(d => d.deviceKind === 'desktop');
                          const boundOf = (list: DeviceSlot[]) => list.filter(d => d.machineId).length;
                          const parts: string[] = [];
                          if (mobile.length) parts.push(`Mobile ${boundOf(mobile)} of ${mobile.length} bound`);
                          if (desktop.length)
                            parts.push(`Laptop / Browser ${boundOf(desktop)} of ${desktop.length} bound`);
                          return parts.length ? (
                            <p className="text-[11px] text-gray-500 font-medium">{parts.join(' · ')}</p>
                          ) : null;
                        })()}
                        <ul className="space-y-2">
                          {devices.map(d => {
                            const kindLabel = d.deviceKind === 'mobile' ? 'Mobile' : 'Laptop / Browser';
                            const bound = !!d.machineId;
                            const deviceName = d.label || (d.machineId ? `${d.machineId.slice(0, 12)}…` : null);
                            return (
                              <li
                                key={d.id}
                                className="flex items-center justify-between gap-2 text-xs bg-gray-50 rounded-lg px-3 py-2"
                              >
                                <div className="min-w-0">
                                  <span className="font-semibold text-gray-700">{kindLabel}</span>
                                  {bound ? (
                                    <>
                                      <span className="ml-2 inline-flex items-center rounded bg-emerald-50 text-emerald-800 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide">
                                        Bound
                                      </span>
                                      {deviceName && (
                                        <span className="ml-2 font-mono text-gray-500 truncate">{deviceName}</span>
                                      )}
                                    </>
                                  ) : (
                                    <span className="ml-2 text-gray-500">
                                      Unbound seat
                                      <span className="text-gray-400"> · available to claim on login</span>
                                    </span>
                                  )}
                                </div>
                                {bound && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setError('');
                                      setConfirmation({ kind: 'unbind', id: d.id });
                                    }}
                                    className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700 font-semibold shrink-0"
                                  >
                                    <Unlink size={12} /> Unbind
                                  </button>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                  </article>
                );
              })}
          </div>
        </div>
      </fieldset>

      {confirmation && (
        <AppModal
          title={confirmation.kind === 'delete' ? 'Delete user?' : 'Unbind device?'}
          size="md"
          closeDisabled={saving}
          onClose={() => {
            if (!pending.current) {
              setConfirmation(null);
              setError('');
              load();
            }
          }}
        >
          <div className="seat-dialog">
            <p>
              {confirmation.kind === 'delete'
                ? `Delete ${confirmation.user.name}? They will be anonymized and cannot log in. Their device slots are removed.`
                : 'Unbind this device? The user can claim a new device on their next login.'}
            </p>
            {error && <p role="alert">{error} Close this confirmation to refresh before another attempt.</p>}
            <button
              type="button"
              disabled={saving || loading || !!loadError || !!error}
              onClick={() =>
                void (confirmation.kind === 'delete' ? deleteUser(confirmation.user) : unbind(confirmation.id))
              }
            >
              {saving ? 'Working…' : 'Confirm'}
            </button>
          </div>
        </AppModal>
      )}
      {resetModal && (
        <AppModal title="Share password reset" size="md" onClose={() => setResetModal(null)}>
          <div className="seat-dialog">
            <p className="text-sm text-gray-500 text-center mb-4">
              For {resetModal.userName} ({resetModal.email}) — works on Mobile, Laptop, or Browser after they set a new
              password.
            </p>
            <div className="bg-gray-50 rounded-xl p-4 mb-4">
              <label htmlFor="seat-reset-link" className="block text-xs font-bold text-gray-400 uppercase mb-2">
                Reset link
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  id="seat-reset-link"
                  readOnly
                  value={resetModal.resetLink}
                  className="flex-1 px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono select-all"
                  onClick={e => (e.target as HTMLInputElement).select()}
                />
                <button
                  type="button"
                  aria-label="Copy reset link"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(resetModal.resetLink);
                      setCopied(true);
                    } catch {
                      toast('Could not copy. Select and copy the reset link manually.', 'error');
                    }
                  }}
                  className={cn(
                    'px-3 py-2 rounded-lg text-xs font-bold transition-colors',
                    copied ? 'bg-green-100 text-green-600' : 'bg-gray-200 text-gray-600 hover:bg-gray-300',
                  )}
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                </button>
              </div>
              <p className="text-xs text-gray-400 mt-2">
                Expires: {new Date(resetModal.expiresAt).toLocaleString('en-IN')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setResetModal(null)}
              className="w-full py-2.5 border border-gray-200 rounded-xl font-medium text-sm"
            >
              Close
            </button>
          </div>
        </AppModal>
      )}

      {notifyUser && (
        <AppModal
          title={`Notify ${notifyUser.name}`}
          size="md"
          closeDisabled={saving}
          onClose={() => {
            if (!pending.current) setNotifyUser(null);
          }}
        >
          <form onSubmit={e => void sendNotify(e)} className="seat-dialog">
            <fieldset disabled={saving}>
              {error && <p role="alert">{error}</p>}
              <p className="text-xs text-gray-500">In-app message for this user only (Bell feed).</p>
              <input
                required
                aria-label="Notification title"
                placeholder="Title"
                value={notifyForm.title}
                onChange={e => setNotifyForm(f => ({ ...f, title: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm"
              />
              <textarea
                required
                rows={3}
                aria-label="Notification message"
                placeholder="Message"
                value={notifyForm.message}
                onChange={e => setNotifyForm(f => ({ ...f, message: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm"
              />
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (!pending.current) setNotifyUser(null);
                  }}
                  className="px-3 py-2 text-sm text-gray-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-semibold disabled:opacity-50"
                >
                  Send
                </button>
              </div>
            </fieldset>
          </form>
        </AppModal>
      )}
    </div>
  );
}
