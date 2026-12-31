import { useEffect, useRef, useState } from 'react';
import { api } from '../../api';

export type BackupSettings = Awaited<ReturnType<typeof api.backup.settings>>;

/** Save the whole preference draft together; never start an export or restore here. */
export function BackupPreferences({
  offline,
  disabled = false,
  onSaved,
}: {
  offline: boolean;
  disabled?: boolean;
  onSaved: (settings: BackupSettings) => void;
}) {
  const [draft, setDraft] = useState<BackupSettings | null>(null);
  const [version, setVersion] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
  const pending = useRef(false);
  useEffect(() => {
    let active = true;
    setLoadError(false);
    api.backup
      .settings()
      .then(value => {
        if (!active) return;
        setDraft(value);
        onSaved(value);
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => {
      active = false;
    };
  }, [version, onSaved]);

  const save = async () => {
    if (!draft || disabled || pending.current) return;
    pending.current = true;
    setSaving(true);
    setNotice(null);
    try {
      const frequency =
        offline && !['daily', 'weekly', 'monthly'].includes(draft.frequency) ? 'daily' : draft.frequency;
      const result = await api.backup.updateSettings({
        enabled: draft.enabled,
        frequency,
        intervalDays:
          frequency === 'daily' ? 1 : frequency === 'weekly' ? 7 : frequency === 'monthly' ? 30 : draft.intervalDays,
        email: draft.email?.trim() || '',
      });
      const saved = { ...draft, ...result };
      setDraft(saved);
      onSaved(saved);
      setNotice({ error: false, text: 'Backup preferences saved.' });
    } catch {
      setNotice({ error: true, text: 'Could not save backup preferences. Your changes are still here. Try again.' });
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };
  return (
    <section className="data-backup-preferences communications-panel" aria-label="Backup preferences">
      <h4>Backup preferences</h4>
      <p className="communications-help">
        {offline
          ? 'Saves a backup file on this phone. An optional email opens your mail app; it does not upload the backup automatically.'
          : 'These are preferences only. The cloud server does not run scheduled backup jobs. Download a backup manually when needed.'}
      </p>
      {!draft ? (
        loadError ? (
          <div>
            <p role="alert">Backup preferences could not be loaded.</p>
            <button type="button" onClick={() => setVersion(v => v + 1)}>
              Retry backup preferences
            </button>
          </div>
        ) : (
          <p role="status">Loading backup preferences…</p>
        )
      ) : (
        <form
          onSubmit={e => {
            e.preventDefault();
            void save();
          }}
        >
          <fieldset disabled={saving || disabled} className="communications-section communications-fields">
            <legend>Schedule and destination</legend>
            <label className="communications-check">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={e => setDraft({ ...draft, enabled: e.target.checked })}
              />
              Auto Backup
            </label>
            {draft.enabled && (
              <div className="record-editor-grid">
                <label className="business-field">
                  Backup frequency
                  <select
                    value={
                      offline && !['daily', 'weekly', 'monthly'].includes(draft.frequency) ? 'daily' : draft.frequency
                    }
                    onChange={e => setDraft({ ...draft, frequency: e.target.value })}
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    {!offline && <option value="custom">Custom</option>}
                  </select>
                </label>
                {!offline && draft.frequency === 'custom' && (
                  <label className="business-field">
                    Backup interval in days
                    <input
                      type="number"
                      min={1}
                      max={365}
                      step={1}
                      required
                      value={draft.intervalDays}
                      onChange={e => setDraft({ ...draft, intervalDays: Number(e.target.value) })}
                    />
                  </label>
                )}
                <label className="business-field">
                  {offline ? 'Gmail (optional)' : 'Email backup to (optional)'}
                  <input
                    type="email"
                    value={draft.email || ''}
                    onChange={e => setDraft({ ...draft, email: e.target.value })}
                  />
                </label>
              </div>
            )}
            <button type="submit">{saving ? 'Saving…' : 'Save backup preferences'}</button>
          </fieldset>
        </form>
      )}
      {notice && <p role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
    </section>
  );
}
