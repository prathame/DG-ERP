import React, { useEffect, useState } from 'react';
import { fetchApi } from '../../api';
import { session } from '../../lib/session';
import { useToast } from '../../components/ui';

const ADMIN_ROLES = ['Admin', 'Super Admin'];

/**
 * Close books through a date — Admin only.
 * Blocks voucher create/edit/delete (and ops dual-write) on or before lock date.
 */
export function BooksPeriodLockPanel({
  lockDate: initialLock,
  onChanged,
}: {
  lockDate?: string | null;
  onChanged?: (lockDate: string | null) => void;
}) {
  const { toast } = useToast();
  const user = session.getUser() as { role?: string } | null;
  const isAdmin = !!(user && ADMIN_ROLES.includes(user.role ?? ''));
  const [lockDate, setLockDate] = useState(initialLock || '');
  const [saving, setSaving] = useState(false);
  const [savedLock, setSavedLock] = useState(initialLock || '');
  const pending = React.useRef(false);

  useEffect(() => {
    setLockDate(initialLock || '');
    setSavedLock(initialLock || '');
  }, [initialLock]);

  if (!isAdmin) {
    if (!initialLock) return null;
    return (
      <section className="business-sheet accounts-register-controls" aria-label="Period lock">
        <h3>Books closed through {initialLock}</h3>
        <p className="record-field-hint">Vouchers on or before this date cannot be changed.</p>
      </section>
    );
  }

  async function save(next: string | null) {
    if (!isAdmin || pending.current) return;
    pending.current = true;
    setSaving(true);
    try {
      const res = await fetchApi<{ lockDate: string | null }>('/books/period-lock', {
        method: 'PUT',
        body: JSON.stringify({ lockDate: next }),
      });
      const value = res.lockDate || '';
      setLockDate(value);
      setSavedLock(value);
      onChanged?.(res.lockDate);
      toast(res.lockDate ? `Books closed through ${res.lockDate}` : 'Books period unlocked', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Failed to update period lock', 'error');
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <section className="business-sheet accounts-register-controls" aria-label="Period lock">
      <h3>Close books / period lock</h3>
      <p className="record-field-hint">
        Vouchers dated on or before this day cannot be created, edited or deleted, including Collections dual-write.
        Leave empty to unlock.
      </p>
      <p role="status">{savedLock ? `Currently locked through ${savedLock}` : 'No period lock is applied.'}</p>
      <div className="catalog-toolbar">
        <label className="business-field">
          <span>Locked through</span>
          <input type="date" value={lockDate} disabled={saving} onChange={event => setLockDate(event.target.value)} />
        </label>
        <div className="business-actions">
          <button type="button" disabled={saving} onClick={() => void save(lockDate.trim() || null)}>
            {saving ? 'Saving…' : 'Save lock'}
          </button>
          {savedLock && (
            <button type="button" disabled={saving} onClick={() => void save(null)}>
              Unlock
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
