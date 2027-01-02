import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { api } from '../../api';
import { AppModal, useToast } from '../../components/ui';

type Branch = { id: string; name: string };

/** Settings owns branch administration; the ledger only reads branches for filtering. */
export function BranchSettingsPanel() {
  const { toast } = useToast();
  const formId = useId();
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
