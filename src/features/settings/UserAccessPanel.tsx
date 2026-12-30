import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../api';
import { AppModal, LoadingSpinner } from '../../components/ui';
import { isServiceMobileMode } from '../../platforms/service-mobile/mode';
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
};
type UserForm = {
  name: string;
  email: string;
  password: string;
  role: string;
  permissions: Record<string, string>;
  vendorId: string;
  branchId: string;
};
const blankForm = (): UserForm => ({
  name: '',
  email: '',
  password: '',
  role: 'Staff',
  permissions: { ...ROLE_PRESETS.Staff },
  vendorId: '',
  branchId: '',
});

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
        });
      else
        await api.admin.createUser(user.id, {
          ...form,
          vendorId: form.role === 'Vendor' ? form.vendorId : undefined,
          branchId: branches.length ? form.branchId || undefined : undefined,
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
