import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../api';
import { AppModal, LoadingSpinner } from '../../components/ui';
import { isServiceMobileMode } from '../../platforms/service-mobile/mode';
import { isMobileAppShell } from '../../lib/mobileAppShell';
import { Shield, Plus, Trash2, Settings2 } from 'lucide-react';
import { getBusinessConfig } from '../../lib/businessTypeConfig';
import { useTranslation } from '../../i18n';
import { CustomerCareSurface } from '../customer-care/CustomerCareSurface';
import { ReportLedger } from '../../../packages/design/reports';
import {
  ROLE_PRESETS,
  PERMISSION_UI_LEVELS,
  isSoftDeletedUser,
  permissionUiSelected,
  settingsLevelDisabled,
  visiblePermissionModules,
} from './userAccessPolicy';

type Account = {
  id: string;
  name: string;
  email: string;
  role?: string;
  permissions?: Record<string, string> | string[] | null;
  vendorId?: string | null;
  branchId?: string | null;
  visibleBranchIds?: string[] | null;
};
type UserForm = {
  name: string;
  email: string;
  password: string;
  role: string;
  permissions: Record<string, string>;
  vendorId: string;
  branchId: string;
  visibleBranchIds: string[];
};
const blankForm = (): UserForm => ({
  name: '',
  email: '',
  password: '',
  role: 'Staff',
  permissions: { ...ROLE_PRESETS.Staff },
  vendorId: '',
  visibleBranchIds: [],
  branchId: '',
});

const URM_CSS = `
.urm-root {
  --urm-bg: #faf9fa;
  --urm-surface: #ffffff;
  --urm-surface-low: #f5f3f4;
  --urm-surface-container: #efedee;
  --urm-border: rgba(195,198,213,0.35);
  --urm-border-soft: rgba(195,198,213,0.20);
  --urm-text: #1b1c1d;
  --urm-text-variant: #434653;
  --urm-text-muted: #737784;
  --urm-primary: #3366cc;
  --urm-error: #ba1a1a;
  --urm-error-container: #ffdad6;
  --urm-tertiary-fixed: #f9e37a;
  --urm-on-tertiary-fixed: #211b00;
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  display: flex;
  flex-direction: column;
  gap: 20px;
}
html.dark .urm-root {
  --urm-bg: #121316;
  --urm-surface: #1b1d22;
  --urm-surface-low: #23262d;
  --urm-surface-container: #22252b;
  --urm-border: rgba(255,255,255,0.10);
  --urm-border-soft: rgba(255,255,255,0.08);
  --urm-text: #f2f0f1;
  --urm-text-variant: #a1a6b3;
  --urm-text-muted: #7a7f8e;
  --urm-primary: #8ab4ff;
  --urm-error: #ffb4ab;
  --urm-error-container: #93000a;
  --urm-tertiary-fixed: #534600;
  --urm-on-tertiary-fixed: #f9e37a;
}
.urm-plan-card {
  background: var(--urm-surface);
  border: 1px solid var(--urm-border-soft);
  border-radius: 16px;
  padding: 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.urm-plan-info { display: flex; flex-direction: column; gap: 8px; }
.urm-label { font-size: 11px; font-weight: 600; letter-spacing: 0.06em; color: var(--urm-text-variant); }
.urm-plan-stats { display: flex; gap: 24px; margin-top: 4px; }
.urm-stat-label { font-size: 11px; color: var(--urm-text-variant); }
.urm-stat-value { font-family: "Noto Serif", serif; font-size: 22px; font-weight: 700; color: var(--urm-text); }
.urm-add-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 10px 16px;
  border-radius: 12px;
  background: linear-gradient(135deg, var(--urm-primary) 0%, #5a8de8 100%);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  border: 0;
  cursor: pointer;
  flex-shrink: 0;
}
.urm-add-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.urm-info-card {
  background: var(--urm-surface-low);
  border: 1px solid var(--urm-border-soft);
  border-radius: 16px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.urm-info-head { display: flex; align-items: center; gap: 8px; }
.urm-info-title { font-family: "Noto Serif", serif; font-size: 15px; font-weight: 700; color: var(--urm-text); }
.urm-info-body { font-size: 13px; color: var(--urm-text-variant); line-height: 1.6; }
.urm-directory { display: flex; flex-direction: column; gap: 12px; }
.urm-section-title { font-family: "Noto Serif", serif; font-size: 18px; font-weight: 700; color: var(--urm-text); }
.urm-users { display: flex; flex-direction: column; gap: 10px; }
.urm-users-label { font-size: 11px; font-weight: 600; letter-spacing: 0.07em; color: var(--urm-text-variant); padding: 0 4px; }
.urm-user-card {
  background: var(--urm-surface);
  border: 1px solid var(--urm-border-soft);
  border-radius: 16px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.urm-user-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.urm-user-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
.urm-user-avatar {
  width: 40px; height: 40px;
  border-radius: 999px;
  background: #d9e2ff;
  color: #001946;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  font-weight: 700;
  flex-shrink: 0;
}
html.dark .urm-user-avatar { background: #2a3a5c; color: #d9e2ff; }
.urm-user-name { font-family: "Noto Serif", serif; font-size: 15px; font-weight: 700; color: var(--urm-text); }
.urm-user-email { font-size: 11px; color: var(--urm-text-variant); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.urm-role-badge {
  display: inline-flex;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--urm-tertiary-fixed);
  color: var(--urm-on-tertiary-fixed);
  font-size: 11px;
  font-weight: 600;
  flex-shrink: 0;
}
.urm-user-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  background: var(--urm-surface-low);
  border-radius: 10px;
  padding: 12px;
}
.urm-grid-label { font-size: 10px; font-weight: 600; letter-spacing: 0.05em; color: var(--urm-text-variant); }
.urm-grid-value { font-size: 13px; font-weight: 500; color: var(--urm-text); margin-top: 2px; }
.urm-user-actions { display: flex; gap: 8px; }
.urm-perm-btn {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px;
  border-radius: 10px;
  background: var(--urm-surface-container);
  color: var(--urm-primary);
  font-size: 12px;
  font-weight: 600;
  border: 1px solid var(--urm-border);
  cursor: pointer;
}
.urm-del-btn {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px;
  border-radius: 10px;
  background: var(--urm-error-container);
  color: var(--urm-error);
  font-size: 12px;
  font-weight: 600;
  border: 0;
  cursor: pointer;
}
html.dark .urm-del-btn { background: rgba(147,0,10,0.35); color: #ffb4ab; }
.urm-perm-btn:disabled, .urm-del-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.urm-self-label { font-size: 11px; font-weight: 600; color: var(--urm-text-muted); text-align: center; padding: 4px; }
.urm-loading { font-size: 13px; color: var(--urm-text-variant); padding: 16px; }
.urm-error { background: var(--urm-error-container); color: var(--urm-error); border: 1px solid rgba(186,26,26,0.15); border-radius: 10px; padding: 12px; font-size: 13px; }
.urm-retry { font-weight: 600; text-decoration: underline; background: none; border: 0; color: inherit; cursor: pointer; }
.urm-empty { text-align: center; font-size: 13px; color: var(--urm-text-variant); padding: 20px; }
.urm-overlay {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(27,28,29,0.38);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}
html.dark .urm-overlay { background: rgba(0,0,0,0.55); }
.urm-sheet {
  width: 100%;
  max-width: 420px;
  max-height: min(92vh, 760px);
  overflow-y: auto;
  background: var(--urm-surface);
  border: 1px solid var(--urm-border);
  border-radius: 16px;
  box-shadow: 0 12px 40px rgba(0,0,0,0.15);
  display: flex;
  flex-direction: column;
}
.urm-sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px 12px;
  border-bottom: 1px solid var(--urm-border-soft);
  flex-shrink: 0;
}
.urm-sheet-title { font-family: "Noto Serif", serif; font-size: 16px; font-weight: 600; color: var(--urm-text); }
.urm-sheet-close {
  width: 32px; height: 32px;
  border-radius: 999px;
  background: var(--urm-surface-low);
  color: var(--urm-text-variant);
  border: 1px solid var(--urm-border);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  cursor: pointer;
}
.urm-sheet-body { padding: 16px 20px 20px; display: flex; flex-direction: column; gap: 16px; }
.urm-sheet-footer { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; padding: 16px 20px; border-top: 1px solid var(--urm-border-soft); }
.urm-fieldset { border: 0; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 14px; }
.urm-field { display: flex; flex-direction: column; gap: 6px; }
.urm-field-label { font-size: 11px; font-weight: 600; letter-spacing: 0.04em; color: var(--urm-text-variant); }
.urm-input {
  width: 100%;
  padding: 10px 14px;
  border-radius: 12px;
  background: var(--urm-surface);
  border: 1px solid var(--urm-border);
  font-size: 13px;
  color: var(--urm-text);
  outline: none;
}
.urm-input:focus { border-color: var(--urm-primary); box-shadow: 0 0 0 2px rgba(51,102,204,0.10); }
.urm-select-wrap { position: relative; }
.urm-select {
  width: 100%;
  padding: 10px 36px 10px 14px;
  border-radius: 12px;
  background: var(--urm-surface);
  border: 1px solid var(--urm-border);
  font-size: 13px;
  color: var(--urm-text);
  outline: none;
  appearance: none;
  cursor: pointer;
}
.urm-divider { height: 1px; background: var(--urm-border-soft); }
.urm-perms { display: flex; flex-direction: column; gap: 12px; }
.urm-perms-title { font-family: "Noto Serif", serif; font-size: 15px; font-weight: 600; color: var(--urm-text); }
.urm-perms-sub { font-size: 12px; color: var(--urm-text-variant); }
.urm-perm-group { border: 1px solid var(--urm-border-soft); border-radius: 12px; padding: 12px; background: var(--urm-surface); display: flex; flex-direction: column; gap: 8px; }
.urm-perm-legend { font-size: 13px; font-weight: 600; color: var(--urm-text); }
.urm-perm-options { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; }
.urm-perm-opt {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 8px 6px;
  border-radius: 8px;
  background: var(--urm-surface-low);
  border: 1px solid var(--urm-border-soft);
  font-size: 11px;
  font-weight: 500;
  color: var(--urm-text-variant);
  cursor: pointer;
}
.urm-perm-opt-active { background: var(--urm-primary); color: #fff; border-color: var(--urm-primary); font-weight: 600; }
html.dark .urm-perm-opt-active { color: #001946; }
.urm-perm-opt-disabled { opacity: 0.45; cursor: not-allowed; }
.urm-radio { display: none; }
.urm-btn-ghost { padding: 11px; border-radius: 10px; background: var(--urm-surface-low); color: var(--urm-text); font-size: 13px; font-weight: 600; border: 1px solid var(--urm-border); cursor: pointer; }
.urm-btn-primary { padding: 11px; border-radius: 10px; background: var(--urm-primary); color: #fff; font-size: 13px; font-weight: 600; border: 0; cursor: pointer; }
.urm-btn-danger { flex: 1; padding: 11px; border-radius: 10px; background: var(--urm-error); color: #fff; font-size: 13px; font-weight: 600; border: 0; cursor: pointer; }
.urm-confirm {
  width: 100%;
  max-width: 360px;
  background: var(--urm-surface);
  border: 1px solid var(--urm-border);
  border-radius: 16px;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.urm-confirm-title { font-family: "Noto Serif", serif; font-size: 16px; font-weight: 700; color: var(--urm-text); }
.urm-confirm-body { font-size: 13px; color: var(--urm-text-variant); line-height: 1.5; }
.urm-confirm-actions { display: flex; gap: 10px; }
.urm-field-hint { font-size: 11px; color: var(--urm-text-muted); line-height: 1.4; }
.urm-branch-pick-list { display: flex; flex-wrap: wrap; gap: 8px; }
.urm-branch-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 999px;
  background: var(--urm-surface-low);
  border: 1px solid var(--urm-border-soft);
  font-size: 12px;
  font-weight: 500;
  color: var(--urm-text-variant);
  cursor: pointer;
}
.urm-branch-chip-active { background: var(--urm-primary); color: #fff; border-color: var(--urm-primary); }
html.dark .urm-branch-chip-active { color: #001946; }
.urm-branch-checkbox { accent-color: var(--urm-primary); }
.urm-alert { font-size: 12px; color: var(--urm-error); background: var(--urm-error-container); border: 1px solid rgba(186,26,26,0.15); border-radius: 8px; padding: 8px 10px; }
`;

export function UserAccessPanel({
  user,
  tabConfig,
}: {
  user: { id: string; role?: string };
  tabConfig: Record<string, { visible?: boolean }>;
}) {
  const { t } = useTranslation();
  const allowed = ['Admin', 'Super Admin'].includes(user.role || '') && !isServiceMobileMode();
  const [users, setUsers] = useState<Account[]>([]);
  const [limit, setLimit] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editor, setEditor] = useState<{ account: Account | null } | null>(null);
  const [form, setForm] = useState<UserForm>(blankForm);
  const [deleteTarget, setDeleteTarget] = useState<Account | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [vendors, setVendors] = useState<{ id: string; name: string }[]>([]);
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const pending = useRef(false);
  const listVersion = useRef(0);
  const lookupVersion = useRef(0);

  const loadUsers = useCallback(async () => {
    if (!allowed) return;
    const version = ++listVersion.current;
    setLoading(true);
    setLoadError(null);
    try {
      const payload = await api.admin.listUsers(user.id);
      if (version !== listVersion.current) return;
      setUsers((Array.isArray(payload.users) ? payload.users : []).filter(row => !isSoftDeletedUser(row)));
      setLimit(Number(payload.planMaxUsers ?? -1));
    } catch (error) {
      if (version === listVersion.current)
        setLoadError(error instanceof Error ? error.message : 'Users could not load');
    } finally {
      if (version === listVersion.current) setLoading(false);
    }
  }, [allowed, user.id]);
  const loadLookups = useCallback(async () => {
    if (!allowed) return;
    const version = ++lookupVersion.current;
    setLookupLoading(true);
    setLookupError(null);
    try {
      const [vendorRows, branchRows] = await Promise.all([api.vendors.list(), api.branches.list()]);
      if (version !== lookupVersion.current) return;
      setVendors(vendorRows);
      setBranches(branchRows);
    } catch (error) {
      if (version === lookupVersion.current)
        setLookupError(error instanceof Error ? error.message : 'Vendor and branch choices could not load');
    } finally {
      if (version === lookupVersion.current) setLookupLoading(false);
    }
  }, [allowed]);
  useEffect(() => {
    void loadUsers();
    void loadLookups();
    return () => {
      listVersion.current += 1;
      lookupVersion.current += 1;
    };
  }, [loadUsers, loadLookups]);
  const atCap = limit !== null && limit !== -1 && users.length >= limit;
  const unavailable = loading || !!loadError || limit === null;
  const openEditor = (account: Account | null) => {
    if (!allowed || pending.current || unavailable || (!account && atCap) || account?.id === user.id) return;
    setForm(
      account
        ? {
            name: account.name,
            email: account.email,
            password: '',
            role: account.role || 'Staff',
            permissions: {
              ...(account.permissions && !Array.isArray(account.permissions)
                ? account.permissions
                : ROLE_PRESETS[account.role || 'Staff'] || ROLE_PRESETS.Staff),
            },
            vendorId: account.vendorId || '',
            branchId: account.branchId || '',
            visibleBranchIds: (account as { visibleBranchIds?: string[] }).visibleBranchIds ?? [],
          }
        : blankForm(),
    );
    setSaveError(null);
    setEditor({ account });
    void loadLookups();
  };
  const closeEditor = () => {
    if (!pending.current) {
      setEditor(null);
      setForm(blankForm());
    }
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!allowed || !editor || pending.current || unavailable || lookupLoading || lookupError) return;
    if (!editor.account && atCap) {
      setSaveError(`Plan limit reached: your plan allows ${limit} users.`);
      return;
    }
    if (form.role === 'Vendor' && !form.vendorId) {
      setSaveError('Select vendor for Vendor role');
      return;
    }
    pending.current = true;
    setBusy(true);
    setSaveError(null);
    try {
      if (editor.account)
        await api.admin.updateUser(user.id, editor.account.id, {
          role: form.role,
          permissions: form.permissions,
          vendorId: form.role === 'Vendor' ? form.vendorId : undefined,
          ...(branches.length ? { branchId: form.branchId || '' } : {}),
          ...(branches.length && form.branchId ? { visibleBranchIds: form.visibleBranchIds } : {}),
        });
      else
        await api.admin.createUser(user.id, {
          ...form,
          vendorId: form.role === 'Vendor' ? form.vendorId : undefined,
          branchId: branches.length ? form.branchId || undefined : undefined,
          ...(branches.length && form.branchId && form.visibleBranchIds.length
            ? { visibleBranchIds: form.visibleBranchIds }
            : {}),
        });
      setEditor(null);
      setForm(blankForm());
      await loadUsers();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'User could not save');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!allowed || !deleteTarget || deleteTarget.id === user.id || pending.current || unavailable) return;
    pending.current = true;
    setBusy(true);
    setSaveError(null);
    try {
      await api.admin.deleteUser(deleteTarget.id);
      setDeleteTarget(null);
      await loadUsers();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'User could not delete');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  if (!allowed) return null;
  const lookupNotice = lookupLoading ? (
    <p role="status">Loading vendor and branch choices…</p>
  ) : lookupError ? (
    <div role="alert">
      <p className="record-field-error">{lookupError}</p>
      <div className="business-actions">
        <button type="button" disabled={busy} onClick={() => void loadLookups()}>
          Retry choices
        </button>
      </div>
    </div>
  ) : null;
  const isMobile = isMobileAppShell();

  if (isMobile) {
    const atCapMobile = limit !== null && limit !== -1 && users.length >= limit;
    return (
      <>
        <section className="urm-root">
          <style>{URM_CSS}</style>
          <div className="urm-plan-card">
            <div className="urm-plan-info">
              <p className="urm-label">Users on plan</p>
              <div className="urm-plan-stats">
                <div>
                  <p className="urm-stat-label">Users created</p>
                  <p className="urm-stat-value">{loading ? '\u2014' : users.length}</p>
                </div>
                <div>
                  <p className="urm-stat-label">Users allowed</p>
                  <p className="urm-stat-value">{limit === -1 ? 'Unlimited' : (limit ?? '\u2014')}</p>
                </div>
              </div>
            </div>
            <button
              type="button"
              className="urm-add-btn"
              disabled={busy || unavailable || atCapMobile}
              onClick={() => openEditor(null)}
            >
              <Plus size={16} aria-hidden /> Add User
            </button>
          </div>
          <div className="urm-info-card">
            <div className="urm-info-head">
              <Shield size={18} className="urm-info-icon" aria-hidden />
              <h3 className="urm-info-title">Role and access</h3>
            </div>
            <p className="urm-info-body">
              Role presets supply the starting permissions. Read includes viewing and printing; Write includes creating,
              editing and deleting. Settings Write requires an Admin role.
            </p>
            {!editor && lookupNotice && <div className="urm-notice">{lookupNotice}</div>}
          </div>
          <div className="urm-directory">
            <h3 className="urm-section-title">Team directory</h3>
            {loading ? (
              <div className="urm-loading" role="status">
                <LoadingSpinner /> Loading users\u2026
              </div>
            ) : loadError ? (
              <div className="urm-error" role="alert">
                <p>{loadError}</p>
                <button type="button" className="urm-retry" disabled={busy} onClick={() => void loadUsers()}>
                  Retry users
                </button>
              </div>
            ) : users.length === 0 ? (
              <p className="urm-empty">No active users found.</p>
            ) : (
              <div className="urm-users">
                <p className="urm-users-label">USERS</p>
                {users.map(account => {
                  const isSelf = account.id === user.id;
                  const branchName = branches.find(b => b.id === account.branchId)?.name || 'Head Office';
                  const initial = (account.name || account.email || '?').charAt(0).toUpperCase();
                  return (
                    <article key={account.id} className="urm-user-card">
                      <div className="urm-user-top">
                        <div className="urm-user-left">
                          <div className="urm-user-avatar">{initial}</div>
                          <div className="urm-user-meta">
                            <h4 className="urm-user-name">{account.name || '\u2014'}</h4>
                            <p className="urm-user-email">{account.email || '\u2014'}</p>
                          </div>
                        </div>
                        <span className="urm-role-badge">{account.role || 'Staff'}</span>
                      </div>
                      <div className="urm-user-grid">
                        <div>
                          <p className="urm-grid-label">Role</p>
                          <p className="urm-grid-value">{account.role || 'Staff'}</p>
                        </div>
                        <div>
                          <p className="urm-grid-label">Branch</p>
                          <p className="urm-grid-value">{branchName}</p>
                        </div>
                      </div>
                      {!isSelf ? (
                        <div className="urm-user-actions">
                          <button
                            type="button"
                            className="urm-perm-btn"
                            disabled={busy}
                            onClick={() => openEditor(account)}
                          >
                            <Settings2 size={14} aria-hidden /> Permissions
                          </button>
                          <button
                            type="button"
                            className="urm-del-btn"
                            disabled={busy}
                            onClick={() => {
                              setSaveError(null);
                              setDeleteTarget(account);
                            }}
                          >
                            <Trash2 size={14} aria-hidden /> Delete
                          </button>
                        </div>
                      ) : (
                        <p className="urm-self-label">You</p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
        {editor && (
          <div className="urm-overlay" role="presentation" onClick={closeEditor}>
            <div className="urm-sheet" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
              <header className="urm-sheet-head">
                <h2 className="urm-sheet-title">
                  {editor.account ? 'Edit: ' + editor.account.name : 'Create new user'}
                </h2>
                <button type="button" className="urm-sheet-close" onClick={closeEditor}>
                  \u00d7
                </button>
              </header>
              <form id="user-access-editor-mobile" onSubmit={save} className="urm-sheet-body">
                {saveError && (
                  <p className="urm-alert" role="alert">
                    {saveError}
                  </p>
                )}
                {lookupNotice}
                <fieldset disabled={busy || lookupLoading || !!lookupError} className="urm-fieldset">
                  {!editor.account && (
                    <>
                      <label className="urm-field">
                        <span className="urm-field-label">Name</span>
                        <input
                          required
                          autoComplete="name"
                          value={form.name}
                          onChange={e => setForm({ ...form, name: e.target.value })}
                          className="urm-input"
                          placeholder="e.g. Aarav Sharma"
                        />
                      </label>
                      <label className="urm-field">
                        <span className="urm-field-label">Email</span>
                        <input
                          type="email"
                          required
                          autoComplete="email"
                          value={form.email}
                          onChange={e => setForm({ ...form, email: e.target.value })}
                          className="urm-input"
                          placeholder="aarav@rajmandir.com"
                        />
                      </label>
                      <label className="urm-field">
                        <span className="urm-field-label">Password</span>
                        <input
                          type="password"
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={form.password}
                          onChange={e => setForm({ ...form, password: e.target.value })}
                          className="urm-input"
                          placeholder="\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022"
                        />
                      </label>
                    </>
                  )}
                  <label className="urm-field">
                    <span className="urm-field-label">Role (preset)</span>
                    <div className="urm-select-wrap">
                      <select
                        value={form.role}
                        onChange={e =>
                          setForm({
                            ...form,
                            role: e.target.value,
                            permissions: { ...(ROLE_PRESETS[e.target.value] || ROLE_PRESETS.Staff) },
                          })
                        }
                        className="urm-select"
                      >
                        <option>Admin</option>
                        <option>Manager</option>
                        <option>Staff</option>
                        <option>Accountant</option>
                        <option>Warehouse</option>
                        <option>Vendor</option>
                      </select>
                    </div>
                  </label>
                  {form.role === 'Vendor' && (
                    <label className="urm-field">
                      <span className="urm-field-label">Vendor (required)</span>
                      <div className="urm-select-wrap">
                        <select
                          required
                          value={form.vendorId}
                          onChange={e => setForm({ ...form, vendorId: e.target.value })}
                          className="urm-select"
                        >
                          <option value="">Select vendor</option>
                          {vendors.map(v => (
                            <option key={v.id} value={v.id}>
                              {v.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </label>
                  )}
                  {!!branches.length && (
                    <label className="urm-field">
                      <span className="urm-field-label">Branch</span>
                      <div className="urm-select-wrap">
                        <select
                          value={form.branchId}
                          onChange={e => setForm({ ...form, branchId: e.target.value, visibleBranchIds: [] })}
                          className="urm-select"
                        >
                          <option value="">Head Office (all branches)</option>
                          {branches.map(b => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </label>
                  )}
                  {!!form.branchId && branches.length > 1 && (
                    <div className="urm-field">
                      <span className="urm-field-label">Can view other branches</span>
                      <p className="urm-field-hint">
                        Select which other branches this user may view. Writes stay on their own branch.
                      </p>
                      <div className="urm-branch-pick-list">
                        {branches
                          .filter(b => b.id !== form.branchId)
                          .map(b => {
                            const checked = form.visibleBranchIds.includes(b.id);
                            return (
                              <label
                                key={b.id}
                                className={`urm-branch-chip ${checked ? 'urm-branch-chip-active' : ''}`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={e => {
                                    const next = e.target.checked
                                      ? [...form.visibleBranchIds, b.id]
                                      : form.visibleBranchIds.filter(id => id !== b.id);
                                    setForm({ ...form, visibleBranchIds: next });
                                  }}
                                  className="urm-branch-checkbox"
                                />
                                <span>{b.name}</span>
                              </label>
                            );
                          })}
                      </div>
                    </div>
                  )}
                  <div className="urm-divider" />
                  <section className="urm-perms" aria-label="Tab permissions">
                    <h3 className="urm-perms-title">Tab permissions</h3>
                    <p className="urm-perms-sub">Choose access for each available module.</p>
                    {visiblePermissionModules(tabConfig).map(module => (
                      <fieldset key={module.id} className="urm-perm-group">
                        <legend className="urm-perm-legend">{module.label}</legend>
                        <div className="urm-perm-options">
                          {PERMISSION_UI_LEVELS.map(({ id: level, label }) => {
                            const disabled = settingsLevelDisabled(module.id, level, form.role);
                            const selected = permissionUiSelected(form.permissions[module.id], level);
                            return (
                              <label
                                key={level}
                                className={
                                  'urm-perm-opt' +
                                  (disabled ? ' urm-perm-opt-disabled' : '') +
                                  (selected ? ' urm-perm-opt-active' : '')
                                }
                              >
                                <input
                                  type="radio"
                                  name={'user-access-m-' + module.id}
                                  className="urm-radio"
                                  checked={selected}
                                  disabled={disabled}
                                  title={disabled ? 'Write access to Settings requires the Admin role' : undefined}
                                  onChange={() =>
                                    setForm({ ...form, permissions: { ...form.permissions, [module.id]: level } })
                                  }
                                  onClick={() => {
                                    if (!disabled && selected && level !== 'hidden')
                                      setForm({ ...form, permissions: { ...form.permissions, [module.id]: 'hidden' } });
                                  }}
                                />
                                <span>{label}</span>
                              </label>
                            );
                          })}
                        </div>
                      </fieldset>
                    ))}
                  </section>
                </fieldset>
                <div className="urm-sheet-footer">
                  <button type="button" className="urm-btn-ghost" disabled={busy} onClick={closeEditor}>
                    {t('common.cancel')}
                  </button>
                  <button
                    type="submit"
                    className="urm-btn-primary"
                    disabled={busy || unavailable || lookupLoading || !!lookupError}
                  >
                    {busy ? t('settings.saving') : editor.account ? t('common.save') : 'Create user'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        {deleteTarget && (
          <div
            className="urm-overlay"
            role="presentation"
            onClick={() => {
              if (!pending.current) setDeleteTarget(null);
            }}
          >
            <div className="urm-confirm" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
              <h3 className="urm-confirm-title">Delete user?</h3>
              <p className="urm-confirm-body">
                {deleteTarget.name || 'This user'} will be anonymized and cannot log in.
              </p>
              {saveError && (
                <p className="urm-alert" role="alert">
                  {saveError}
                </p>
              )}
              <div className="urm-confirm-actions">
                <button type="button" className="urm-btn-ghost" disabled={busy} onClick={() => setDeleteTarget(null)}>
                  Keep user
                </button>
                <button
                  type="button"
                  className="urm-btn-danger"
                  disabled={busy || unavailable}
                  onClick={() => void remove()}
                >
                  {busy ? 'Deleting...' : 'Delete user'}
                </button>
              </div>
            </div>
          </div>
        )}
        <style>{URM_CSS}</style>
      </>
    );
  }

  return (
    <>
      <CustomerCareSurface
        title={t('settings.userManagement')}
        description="Manage team sign-ins, roles and module access."
        summary={
          <>
            <section className="business-sheet care-balance">
              <p>Users on plan</p>
              <strong>
                {unavailable
                  ? 'Unavailable'
                  : limit === -1
                    ? `${users.length} · unlimited`
                    : `${users.length} of ${limit}`}
              </strong>
              {atCap && !unavailable && (
                <p className="record-field-hint">
                  Plan user limit reached. Contact Dhandho to upgrade and add more users.
                </p>
              )}
              <div className="business-actions">
                <button
                  type="button"
                  className="business-primary"
                  disabled={busy || unavailable || atCap}
                  onClick={() => openEditor(null)}
                >
                  {t('settings.addUser')}
                </button>
              </div>
            </section>
            <section className="business-sheet accounts-register-controls">
              <h3>Role and access</h3>
              <p className="record-field-hint">
                Role presets supply the starting permissions. Read includes viewing and printing; Write includes
                creating, editing and deleting. Settings Write requires an Admin role.
              </p>
              {!editor && lookupNotice}
            </section>
          </>
        }
        controls={<h3>Team directory</h3>}
      >
        {loading ? (
          <div className="business-empty" role="status">
            <LoadingSpinner /> Loading users…
          </div>
        ) : loadError ? (
          <div className="business-sheet accounts-register-controls" role="alert">
            <p className="record-field-error">{loadError}</p>
            <div className="business-actions">
              <button type="button" disabled={busy} onClick={() => void loadUsers()}>
                Retry users
              </button>
            </div>
          </div>
        ) : (
          <ReportLedger
            title="Users"
            columns={[
              { key: 'name', label: 'Name' },
              { key: 'email', label: 'Email' },
              { key: 'role', label: 'Role' },
              ...(branches.length ? [{ key: 'branch', label: 'Branch' }] : []),
              { key: 'actions', label: 'Actions' },
            ]}
            rows={users.map(account => ({
              id: account.id,
              cells: {
                name: account.name || '—',
                email: account.email || '—',
                role: account.role || 'Staff',
                branch: branches.find(branch => branch.id === account.branchId)?.name || 'Head Office',
                actions:
                  account.id === user.id ? (
                    'You'
                  ) : (
                    <div className="business-actions">
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Permissions for ${account.name || account.email}`}
                        onClick={() => openEditor(account)}
                      >
                        Permissions
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Delete ${account.name || account.email}`}
                        onClick={() => {
                          setSaveError(null);
                          setDeleteTarget(account);
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  ),
              },
            }))}
            empty="No active users found."
          />
        )}
      </CustomerCareSurface>
      {editor && (
        <AppModal
          title={editor.account ? `Edit permissions: ${editor.account.name}` : 'Create new user'}
          size="xl"
          onClose={closeEditor}
          closeDisabled={busy}
          footer={
            <div className="business-actions">
              <button type="button" disabled={busy} onClick={closeEditor}>
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                form="user-access-editor"
                disabled={busy || unavailable || lookupLoading || !!lookupError}
              >
                {busy ? t('settings.saving') : editor.account ? t('common.save') : 'Create user'}
              </button>
            </div>
          }
        >
          <form id="user-access-editor" onSubmit={save}>
            {saveError && (
              <p className="record-field-error" role="alert">
                {saveError}
              </p>
            )}
            {lookupNotice}
            <fieldset
              disabled={busy || lookupLoading || !!lookupError}
              className="voucher-editor-fields user-access-editor"
            >
              <div className="record-editor-grid">
                {!editor.account && (
                  <>
                    <label className="business-field">
                      <span>Name</span>
                      <input
                        required
                        autoComplete="name"
                        value={form.name}
                        onChange={event => setForm({ ...form, name: event.target.value })}
                      />
                    </label>
                    <label className="business-field">
                      <span>Email</span>
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={form.email}
                        onChange={event => setForm({ ...form, email: event.target.value })}
                      />
                    </label>
                    <label className="business-field">
                      <span>Password</span>
                      <input
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={form.password}
                        onChange={event => setForm({ ...form, password: event.target.value })}
                      />
                    </label>
                  </>
                )}
                <label className="business-field">
                  <span>Role (preset)</span>
                  <select
                    value={form.role}
                    onChange={event =>
                      setForm({
                        ...form,
                        role: event.target.value,
                        permissions: { ...(ROLE_PRESETS[event.target.value] || ROLE_PRESETS.Staff) },
                      })
                    }
                  >
                    <option>Admin</option>
                    <option>Manager</option>
                    <option>Staff</option>
                    <option>Accountant</option>
                    {getBusinessConfig().features.hospitality && (
                      <>
                        <option value="Waiter">Waiter</option>
                        <option value="Host">Host (Queue)</option>
                        <option value="Kitchen">Kitchen</option>
                      </>
                    )}
                    <option>Warehouse</option>
                    <option>Vendor</option>
                  </select>
                </label>
                {form.role === 'Vendor' && (
                  <label className="business-field">
                    <span>Vendor (required)</span>
                    <select
                      required
                      value={form.vendorId}
                      onChange={event => setForm({ ...form, vendorId: event.target.value })}
                    >
                      <option value="">Select vendor</option>
                      {vendors.map(vendor => (
                        <option key={vendor.id} value={vendor.id}>
                          {vendor.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {!!branches.length && (
                  <label className="business-field">
                    <span>Branch</span>
                    <select
                      value={form.branchId}
                      onChange={event => setForm({ ...form, branchId: event.target.value })}
                    >
                      <option value="">Head Office (all branches)</option>
                      {branches.map(branch => (
                        <option key={branch.id} value={branch.id}>
                          {branch.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              <section className="user-access-permissions" aria-label="Tab permissions">
                <h3>Tab permissions</h3>
                <p className="record-field-hint">Choose access for each available module.</p>
                {visiblePermissionModules(tabConfig).map(module => (
                  <fieldset key={module.id}>
                    <legend>{module.label}</legend>
                    <div>
                      {PERMISSION_UI_LEVELS.map(({ id: level, label }) => {
                        const disabled = settingsLevelDisabled(module.id, level, form.role);
                        const selected = permissionUiSelected(form.permissions[module.id], level);
                        return (
                          <label key={level}>
                            <input
                              type="radio"
                              name={`user-access-${module.id}`}
                              aria-label={`${module.label} ${label}`}
                              checked={selected}
                              disabled={disabled}
                              title={disabled ? 'Write access to Settings requires the Admin role' : undefined}
                              onChange={() =>
                                setForm({ ...form, permissions: { ...form.permissions, [module.id]: level } })
                              }
                              onClick={() => {
                                if (!disabled && selected && level !== 'hidden')
                                  setForm({ ...form, permissions: { ...form.permissions, [module.id]: 'hidden' } });
                              }}
                            />
                            <span>{label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                ))}
              </section>
            </fieldset>
          </form>
        </AppModal>
      )}
      {deleteTarget && (
        <AppModal
          title="Delete user?"
          onClose={() => {
            if (!pending.current) setDeleteTarget(null);
          }}
          closeDisabled={busy}
          footer={
            <div className="business-actions">
              <button type="button" disabled={busy} onClick={() => setDeleteTarget(null)}>
                Keep user
              </button>
              <button
                type="button"
                className="record-danger"
                disabled={busy || unavailable}
                onClick={() => void remove()}
              >
                {busy ? 'Deleting…' : 'Delete user'}
              </button>
            </div>
          }
        >
          <p>{deleteTarget.name || 'This user'} will be anonymized and cannot log in.</p>
          {saveError && (
            <p className="record-field-error" role="alert">
              {saveError}
            </p>
          )}
        </AppModal>
      )}
    </>
  );
}
