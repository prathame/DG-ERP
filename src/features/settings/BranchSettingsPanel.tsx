import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Store, Plus, Trash2 } from 'lucide-react';
import { api } from '../../api';
import { AppModal, useToast } from '../../components/ui';
import { isMobileAppShell } from '../../lib/mobileAppShell';

type Branch = { id: string; name: string };

/** Settings owns branch administration; the ledger only reads branches for filtering. */
export function BranchSettingsPanel() {
  const { toast } = useToast();
  const formId = useId();
  const isMobile = isMobileAppShell();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [target, setTarget] = useState<Branch | null>(null);
  const pending = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    api.branches
      .list()
      .then(result => {
        if (active) setBranches(result);
      })
      .catch(e => {
        if (active) setLoadError(e instanceof Error ? e.message : 'Could not load branches');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [version]);

  function close() {
    if (pending.current) return;
    setCreateOpen(false);
    setTarget(null);
    setError('');
    setVersion(v => v + 1);
  }
  async function write(action: () => Promise<unknown>, message: string) {
    if (pending.current || loading || loadError) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
      if (!mounted.current) return;
      setCreateOpen(false);
      setTarget(null);
      setName('');
      toast(message, 'success');
    } catch (e) {
      if (mounted.current)
        setError(`${e instanceof Error ? e.message : 'Action failed'}. Review refreshed branches before retrying.`);
    } finally {
      pending.current = false;
      if (mounted.current) {
        setBusy(false);
        setVersion(v => v + 1);
      }
    }
  }
  function create(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError('Enter a branch name');
      return;
    }
    void write(() => api.branches.create(name.trim()), 'Branch added');
  }

  // ── Mobile: Stitch branches_minimal design ──────────────────────
  if (isMobile) {
    return (
      <section className="brm-root" aria-label="Branch management">
        <style>{BRM_CSS}</style>

        <div className="brm-card">
          <div className="brm-card-head">
            <h3 className="brm-card-title">Branches</h3>
            <p className="brm-card-sub">Create branches here. Assign users to a branch in Settings → Users.</p>
          </div>

          <button
            type="button"
            className="brm-add-btn"
            disabled={loading || busy || !!loadError}
            onClick={() => {
              setError('');
              setCreateOpen(true);
            }}
          >
            <Plus size={18} aria-hidden />
            Add branch
          </button>

          {loadError && (
            <p className="brm-alert" role="alert">
              {loadError}{' '}
              <button className="brm-link" disabled={busy} onClick={() => setVersion(v => v + 1)}>
                Retry
              </button>
            </p>
          )}

          {loading ? (
            <p className="brm-muted" role="status">
              Loading branches…
            </p>
          ) : !loadError ? (
            branches.length === 0 ? (
              <div className="brm-empty">
                <Store size={28} aria-hidden />
                <p>No branches added yet.</p>
              </div>
            ) : (
              <ul className="brm-list">
                {branches.map(branch => (
                  <li key={branch.id} className="brm-item">
                    <div className="brm-item-left">
                      <div className="brm-item-icon">
                        <Store size={18} aria-hidden />
                      </div>
                      <span className="brm-item-name">{branch.name}</span>
                    </div>
                    <button
                      type="button"
                      className="brm-delete"
                      disabled={busy}
                      aria-label={`Delete branch ${branch.name}`}
                      onClick={() => {
                        setError('');
                        setTarget(branch);
                      }}
                    >
                      <Trash2 size={14} aria-hidden /> Delete
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : null}
        </div>

        {createOpen && (
          <div className="brm-overlay" role="presentation" onClick={close}>
            <div
              className="brm-modal"
              role="dialog"
              aria-modal="true"
              aria-label="Add branch"
              onClick={e => e.stopPropagation()}
            >
              <h3 className="brm-modal-title">Add branch</h3>
              <p className="brm-modal-sub">Enter the name of the new branch location.</p>
              <form id={formId} onSubmit={create} className="brm-form">
                {error && (
                  <p className="brm-alert" role="alert">
                    {error}
                  </p>
                )}
                {loadError && (
                  <p className="brm-alert" role="alert">
                    {loadError} Close this form to retry.
                  </p>
                )}
                <fieldset disabled={busy || loading || !!loadError} className="brm-fieldset">
                  <label className="brm-label" htmlFor={`${formId}-name`}>
                    Branch name
                  </label>
                  <input
                    id={`${formId}-name`}
                    required
                    placeholder="e.g., Ahmedabad"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className="brm-input"
                  />
                </fieldset>
                <div className="brm-modal-actions">
                  <button type="button" className="brm-btn-ghost" onClick={close}>
                    Cancel
                  </button>
                  <button
                    form={formId}
                    type="submit"
                    className="brm-btn-primary"
                    disabled={busy || loading || !!loadError}
                  >
                    {busy ? 'Saving…' : 'Save branch'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {target && (
          <div className="brm-overlay" role="presentation" onClick={close}>
            <div
              className="brm-modal"
              role="dialog"
              aria-modal="true"
              aria-label="Delete branch?"
              onClick={e => e.stopPropagation()}
            >
              <h3 className="brm-modal-title">Delete branch?</h3>
              <p className="brm-modal-body">Delete {target.name}? Users assigned to it will be unassigned.</p>
              {error && (
                <p className="brm-alert" role="alert">
                  {error}
                </p>
              )}
              {loadError && (
                <p className="brm-alert" role="alert">
                  {loadError}
                </p>
              )}
              <div className="brm-modal-actions">
                <button type="button" className="brm-btn-ghost" onClick={close}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="brm-btn-danger"
                  disabled={busy || loading || !!error || !!loadError}
                  onClick={() => void write(() => api.branches.remove(target.id), 'Branch deleted')}
                >
                  {busy ? 'Deleting…' : 'Delete permanently'}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    );
  }

  // ── Desktop / Web: original layout ──────────────────────────────
  return (
    <section className="cashbook-dialog branch-settings" aria-label="Branch management">
      <header>
        <h3>Branches</h3>
        <p>Create branches here. Assign users to a branch in Settings → Users.</p>
      </header>
      {loadError && (
        <p role="alert">
          {loadError}{' '}
          <button disabled={busy} onClick={() => setVersion(v => v + 1)}>
            Retry branches
          </button>
        </p>
      )}
      <button
        type="button"
        disabled={loading || busy || !!loadError}
        onClick={() => {
          setError('');
          setCreateOpen(true);
        }}
      >
        Add branch
      </button>
      {loading ? (
        <p role="status">Loading branches…</p>
      ) : (
        !loadError && (
          <ul className="cashbook-branches">
            {branches.map(branch => (
              <li key={branch.id}>
                <span>{branch.name}</span>
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`Delete branch ${branch.name}`}
                  onClick={() => {
                    setError('');
                    setTarget(branch);
                  }}
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )
      )}
      {!loading && !loadError && branches.length === 0 && <p>No branches yet.</p>}
      {createOpen && (
        <AppModal
          title="Add branch"
          size="sm"
          closeDisabled={busy}
          onClose={close}
          footer={
            <button form={formId} type="submit" disabled={busy || loading || !!loadError}>
              {busy ? 'Saving…' : 'Save branch'}
            </button>
          }
        >
          <form id={formId} onSubmit={create} className="cashbook-dialog">
            {error && <p role="alert">{error}</p>}
            {loadError && <p role="alert">{loadError} Close this form to retry loading branches.</p>}
            <fieldset disabled={busy || loading || !!loadError}>
              <label className="business-field">
                New branch name
                <input required value={name} onChange={event => setName(event.target.value)} />
              </label>
            </fieldset>
          </form>
        </AppModal>
      )}
      {target && (
        <AppModal
          title="Delete branch?"
          size="sm"
          closeDisabled={busy}
          onClose={close}
          footer={
            <button
              type="button"
              disabled={busy || loading || !!error || !!loadError}
              onClick={() => void write(() => api.branches.remove(target.id), 'Branch deleted')}
            >
              {busy ? 'Deleting…' : 'Delete permanently'}
            </button>
          }
        >
          <p>Delete {target.name}? Users assigned to it will be unassigned.</p>
          {error && <p role="alert">{error} Close this confirmation to review refreshed records.</p>}
          {loadError && <p role="alert">{loadError} Close this confirmation to retry loading branches.</p>}
        </AppModal>
      )}
    </section>
  );
}

const BRM_CSS = `
.brm-root {
  --brm-bg: #faf9fa;
  --brm-surface: #ffffff;
  --brm-surface-low: #f5f3f4;
  --brm-surface-container: #efedee;
  --brm-border: rgba(195,198,213,0.45);
  --brm-border-soft: rgba(195,198,213,0.22);
  --brm-text: #1b1c1d;
  --brm-text-variant: #434653;
  --brm-text-muted: #737784;
  --brm-primary: #3366cc;
  --brm-primary-hover: #2a55aa;
  --brm-error: #ba1a1a;
  --brm-error-container: #ffdad6;
  --brm-on-error: #ffffff;
  --brm-font: Inter, ui-sans-serif, system-ui, sans-serif;
  font-family: var(--brm-font);
}
html.dark .brm-root {
  --brm-bg: #121316;
  --brm-surface: #1b1d22;
  --brm-surface-low: #23262d;
  --brm-surface-container: #22252b;
  --brm-border: rgba(255,255,255,0.10);
  --brm-border-soft: rgba(255,255,255,0.08);
  --brm-text: #f2f0f1;
  --brm-text-variant: #a1a6b3;
  --brm-text-muted: #7a7f8e;
  --brm-primary: #8ab4ff;
  --brm-primary-hover: #a8c7ff;
  --brm-error: #ffb4ab;
  --brm-error-container: #93000a;
  --brm-on-error: #ffdad6;
}
.brm-card {
  background: var(--brm-surface);
  border: 1px solid var(--brm-border-soft);
  border-radius: 16px;
  padding: 20px;
  box-shadow: 0 4px 24px rgba(27,28,29,0.05);
  display: flex;
  flex-direction: column;
  gap: 16px;
}
html.dark .brm-card { box-shadow: 0 4px 24px rgba(0,0,0,0.25); }
.brm-card-head { display: flex; flex-direction: column; gap: 6px; }
.brm-card-title { font-family: "Noto Serif", serif; font-size: 20px; font-weight: 600; color: var(--brm-text); letter-spacing: -0.01em; }
.brm-card-sub { font-size: 13px; color: var(--brm-text-variant); line-height: 1.5; }
.brm-add-btn {
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 13px;
  border-radius: 12px;
  background: linear-gradient(135deg, var(--brm-primary) 0%, #5a8de8 100%);
  color: #fff;
  font-size: 14px;
  font-weight: 600;
  border: 0;
  cursor: pointer;
  transition: opacity 0.15s, transform 0.1s;
}
.brm-add-btn:hover { opacity: 0.93; }
.brm-add-btn:active { transform: scale(0.99); }
.brm-add-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.brm-list { display: flex; flex-direction: column; gap: 8px; }
.brm-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--brm-surface-low);
  transition: background 0.15s;
}
.brm-item:hover { background: var(--brm-surface-container); }
.brm-item-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
.brm-item-icon {
  width: 36px; height: 36px;
  border-radius: 10px;
  background: var(--brm-surface);
  color: var(--brm-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.brm-item-name { font-family: "Noto Serif", serif; font-size: 15px; font-weight: 500; color: var(--brm-text); }
.brm-delete {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 10px;
  border-radius: 8px;
  font-size: 11px;
  font-weight: 500;
  color: var(--brm-text-variant);
  background: transparent;
  border: 0;
  cursor: pointer;
  transition: background 0.12s, color 0.12s;
}
.brm-delete:hover { background: var(--brm-error-container); color: var(--brm-error); }
html.dark .brm-delete:hover { background: rgba(147,0,10,0.35); color: #ffb4ab; }
.brm-delete:disabled { opacity: 0.5; cursor: not-allowed; }
.brm-empty { text-align: center; padding: 20px; background: var(--brm-surface-low); border-radius: 12px; color: var(--brm-text-variant); font-size: 13px; display: flex; flex-direction: column; align-items: center; gap: 8px; }
.brm-muted { font-size: 13px; color: var(--brm-text-variant); }
.brm-alert { font-size: 13px; color: var(--brm-error); background: var(--brm-error-container); border: 1px solid rgba(186,26,26,0.15); border-radius: 10px; padding: 10px 12px; line-height: 1.5; }
html.dark .brm-alert { background: rgba(147,0,10,0.30); color: #ffdad6; }
.brm-link { font-weight: 600; text-decoration: underline; background: none; border: 0; color: inherit; cursor: pointer; padding: 0; }

/* Modal */
.brm-overlay {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(27,28,29,0.35);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}
html.dark .brm-overlay { background: rgba(0,0,0,0.55); }
.brm-modal {
  width: 100%;
  max-width: 360px;
  background: var(--brm-surface);
  border: 1px solid var(--brm-border);
  border-radius: 16px;
  padding: 20px;
  box-shadow: 0 12px 40px rgba(0,0,0,0.15);
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.brm-modal-title { font-family: "Noto Serif", serif; font-size: 17px; font-weight: 600; color: var(--brm-text); }
.brm-modal-sub { font-size: 12px; color: var(--brm-text-variant); }
.brm-modal-body { font-size: 13px; color: var(--brm-text-variant); line-height: 1.6; }
.brm-form { display: flex; flex-direction: column; gap: 14px; }
.brm-fieldset { border: 0; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 6px; }
.brm-label { font-size: 11px; font-weight: 600; letter-spacing: 0.05em; color: var(--brm-text-variant); }
.brm-input {
  width: 100%;
  padding: 11px 14px;
  border-radius: 12px;
  background: var(--brm-surface-low);
  border: 1px solid var(--brm-border);
  font-size: 14px;
  color: var(--brm-text);
  outline: none;
}
.brm-input::placeholder { color: var(--brm-text-muted); }
.brm-input:focus { border-color: var(--brm-primary); box-shadow: 0 0 0 2px rgba(51,102,204,0.12); background: var(--brm-surface); }
.brm-modal-actions { display: flex; gap: 10px; }
.brm-btn-ghost {
  flex: 1;
  padding: 11px;
  border-radius: 10px;
  background: var(--brm-surface-low);
  color: var(--brm-text);
  font-size: 13px;
  font-weight: 600;
  border: 1px solid var(--brm-border);
  cursor: pointer;
}
.brm-btn-primary {
  flex: 1;
  padding: 11px;
  border-radius: 10px;
  background: var(--brm-primary);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  border: 0;
  cursor: pointer;
}
.brm-btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
.brm-btn-danger {
  flex: 1;
  padding: 11px;
  border-radius: 10px;
  background: var(--brm-error);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  border: 0;
  cursor: pointer;
}
.brm-btn-danger:disabled { opacity: 0.5; cursor: not-allowed; }
`;
