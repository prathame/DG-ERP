import React, { useState, useEffect, useCallback, useRef } from 'react';
import { exportToCsv } from '../../lib/utils';
import { api, type RewardRule } from '../../api';
import { LoadingSpinner, AppModal } from '../../components/ui';
import { canWriteAccess, type AccessLevel } from '../../lib/tabAccess';
import { CustomerCareSurface } from '../customer-care/CustomerCareSurface';
import { ReportLedger } from '../../../packages/design/reports';

type RedemptionSettings = { minBalance: number; minPoints: number };
export function RewardRulesView({ onBack, accessLevel = 'full' }: { onBack: () => void; accessLevel?: AccessLevel }) {
  const canWrite = canWriteAccess(accessLevel);
  const [list, setList] = useState<RewardRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RewardRule | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RewardRule | null>(null);
  const [form, setForm] = useState({ productsSoldThreshold: 10, rewardPoints: 100, description: '' });
  const [busy, setBusy] = useState<'rule' | 'delete' | 'settings' | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [settings, setSettings] = useState<RedemptionSettings | null>(null);
  const [redemptionForm, setRedemptionForm] = useState<RedemptionSettings>({ minBalance: 100, minPoints: 50 });
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [settingsSaveError, setSettingsSaveError] = useState<string | null>(null);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const pending = useRef(false);
  const rulesVersion = useRef(0);
  const settingsVersion = useRef(0);

  const loadRules = useCallback(async () => {
    const version = ++rulesVersion.current;
    setLoading(true);
    setLoadError(null);
    try {
      const rows = await api.rewardRules.list();
      if (version === rulesVersion.current) setList(rows);
    } catch (error) {
      if (version === rulesVersion.current)
        setLoadError(error instanceof Error ? error.message : 'Reward rules could not load');
    } finally {
      if (version === rulesVersion.current) setLoading(false);
    }
  }, []);
  const loadSettings = useCallback(async () => {
    const version = ++settingsVersion.current;
    setSettingsLoading(true);
    setSettingsError(null);
    try {
      const value = await api.redemptionSettings.get();
      if (version === settingsVersion.current) {
        setSettings(value);
        setRedemptionForm(value);
      }
    } catch (error) {
      if (version === settingsVersion.current)
        setSettingsError(error instanceof Error ? error.message : 'Redemption settings could not load');
    } finally {
      if (version === settingsVersion.current) setSettingsLoading(false);
    }
  }, []);
  useEffect(() => {
    void loadRules();
    void loadSettings();
    return () => {
      rulesVersion.current += 1;
      settingsVersion.current += 1;
    };
  }, [loadRules, loadSettings]);
  const ruleBlocked = loading || !!loadError || !!busy;
  const settingsBlocked = !canWrite || settingsLoading || !!settingsError || !settings || !!busy;
  const closeEditor = () => {
    if (!pending.current) setModalOpen(false);
  };
  const closeDelete = () => {
    if (!pending.current) setDeleteTarget(null);
  };

  const openEditor = (rule?: RewardRule) => {
    if (!canWrite || ruleBlocked) return;
    setEditing(rule || null);
    setForm(
      rule
        ? {
            productsSoldThreshold: rule.productsSoldThreshold,
            rewardPoints: rule.rewardPoints,
            description: rule.description || '',
          }
        : { productsSoldThreshold: 10, rewardPoints: 100, description: '' },
    );
    setMutationError(null);
    setModalOpen(true);
  };
  const saveSettings = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending.current || settingsBlocked) return;
    pending.current = true;
    setBusy('settings');
    setSettingsSaveError(null);
    setSettingsSaved(false);
    try {
      const value = await api.redemptionSettings.update(redemptionForm);
      setSettings(value);
      setRedemptionForm(value);
      setSettingsSaved(true);
    } catch (error) {
      setSettingsSaveError(error instanceof Error ? error.message : 'Settings could not save');
    } finally {
      pending.current = false;
      setBusy(null);
    }
  };
  const saveRule = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canWrite || pending.current || ruleBlocked) return;
    pending.current = true;
    setBusy('rule');
    setMutationError(null);
    const data = {
      productsSoldThreshold: form.productsSoldThreshold,
      rewardPoints: form.rewardPoints,
      description: form.description || undefined,
    };
    try {
      if (editing) await api.rewardRules.update(editing.id, data);
      else await api.rewardRules.create(data);
      setModalOpen(false);
      await loadRules();
    } catch (error) {
      setMutationError(error instanceof Error ? error.message : 'Rule could not save');
    } finally {
      pending.current = false;
      setBusy(null);
    }
  };
  const deleteRule = async () => {
    if (!canWrite || !deleteTarget || pending.current || ruleBlocked) return;
    pending.current = true;
    setBusy('delete');
    setMutationError(null);
    try {
      await api.rewardRules.delete(deleteTarget.id);
      setDeleteTarget(null);
      await loadRules();
    } catch (error) {
      setMutationError(error instanceof Error ? error.message : 'Rule could not delete');
    } finally {
      pending.current = false;
      setBusy(null);
    }
  };

  return (
    <>
      <CustomerCareSurface
        title="Reward rules"
        description="Define vendor sales milestones and redemption minimums."
        summary={
          <>
            <section className="business-sheet accounts-register-controls" aria-label="Redemption settings">
              <h3>Redemption settings</h3>
              <p className="record-field-hint">Minimum balance and points required for a redemption.</p>
              {settingsLoading ? (
                <p role="status">Loading settings…</p>
              ) : settingsError ? (
                <div role="alert">
                  <p className="record-field-error">{settingsError}</p>
                  <div className="business-actions">
                    <button type="button" disabled={!!busy} onClick={() => void loadSettings()}>
                      Retry settings
                    </button>
                  </div>
                </div>
              ) : (
                settings && (
                  <form onSubmit={saveSettings}>
                    <fieldset disabled={settingsBlocked} className="voucher-editor-fields record-editor-grid">
                      <label className="business-field">
                        <span>Minimum balance to redeem (pts)</span>
                        <input
                          type="number"
                          min={0}
                          value={redemptionForm.minBalance}
                          onChange={event => {
                            setSettingsSaved(false);
                            setRedemptionForm({ ...redemptionForm, minBalance: Number(event.target.value) });
                          }}
                        />
                      </label>
                      <label className="business-field">
                        <span>Minimum points per redemption</span>
                        <input
                          type="number"
                          min={1}
                          value={redemptionForm.minPoints}
                          onChange={event => {
                            setSettingsSaved(false);
                            setRedemptionForm({ ...redemptionForm, minPoints: Number(event.target.value) });
                          }}
                        />
                      </label>
                    </fieldset>
                    {settingsSaveError && (
                      <p className="record-field-error" role="alert">
                        {settingsSaveError}
                      </p>
                    )}
                    {settingsSaved && <p role="status">Redemption settings saved.</p>}
                    {canWrite && (
                      <div className="business-actions">
                        <button type="submit" disabled={settingsBlocked}>
                          {busy === 'settings' ? 'Saving…' : 'Save redemption settings'}
                        </button>
                      </div>
                    )}
                  </form>
                )
              )}
            </section>
            <section className="business-sheet care-balance">
              <p>Reward milestones</p>
              <strong>{loading ? 'Loading…' : loadError ? 'Unavailable' : list.length}</strong>
              <p className="record-field-hint">Each rule pairs a products-sold threshold with reward points.</p>
              {!canWrite && <p>View-only access</p>}
            </section>
          </>
        }
        controls={
          <div className="business-actions">
            <button type="button" disabled={!!busy} onClick={onBack}>
              Back to masters
            </button>
            <button
              type="button"
              disabled={ruleBlocked || !list.length}
              onClick={() =>
                exportToCsv(
                  list.map(rule => ({
                    id: rule.id,
                    productsSoldThreshold: rule.productsSoldThreshold,
                    rewardPoints: rule.rewardPoints,
                    description: rule.description ?? '',
                  })),
                  'reward-rules',
                )
              }
            >
              Export CSV
            </button>
            {canWrite && (
              <button type="button" className="business-primary" disabled={ruleBlocked} onClick={() => openEditor()}>
                Add rule
              </button>
            )}
          </div>
        }
      >
        {loading ? (
          <div className="business-empty" role="status">
            <LoadingSpinner /> Loading reward rules…
          </div>
        ) : loadError ? (
          <div className="business-sheet accounts-register-controls" role="alert">
            <p className="record-field-error">{loadError}</p>
            <div className="business-actions">
              <button type="button" disabled={!!busy} onClick={() => void loadRules()}>
                Retry rules
              </button>
            </div>
          </div>
        ) : (
          <ReportLedger
            title="Sales milestones"
            columns={[
              { key: 'threshold', label: 'Products sold' },
              { key: 'points', label: 'Reward points', numeric: true },
              { key: 'description', label: 'Description' },
              ...(canWrite ? [{ key: 'actions', label: 'Actions' }] : []),
            ]}
            rows={list.map(rule => ({
              id: rule.id,
              cells: {
                threshold: `${rule.productsSoldThreshold} sold`,
                points: `${rule.rewardPoints} pts`,
                description: rule.description || '—',
                actions: canWrite ? (
                  <div className="business-actions">
                    <button
                      type="button"
                      disabled={ruleBlocked}
                      aria-label={`Edit rule for ${rule.productsSoldThreshold} sold`}
                      onClick={() => openEditor(rule)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={ruleBlocked}
                      aria-label={`Delete rule for ${rule.productsSoldThreshold} sold`}
                      onClick={() => {
                        setMutationError(null);
                        setDeleteTarget(rule);
                      }}
                    >
                      Delete
                    </button>
                  </div>
                ) : null,
              },
            }))}
            empty="No reward rules yet."
          />
        )}
      </CustomerCareSurface>
      {canWrite && modalOpen && (
        <AppModal
          title={editing ? 'Edit reward rule' : 'Add reward rule'}
          onClose={closeEditor}
          closeDisabled={!!busy}
          footer={
            <div className="business-actions">
              <button type="button" disabled={!!busy} onClick={closeEditor}>
                Cancel
              </button>
              <button type="submit" form="reward-rule-editor" disabled={ruleBlocked}>
                {busy === 'rule' ? 'Saving…' : 'Save rule'}
              </button>
            </div>
          }
        >
          <form id="reward-rule-editor" onSubmit={saveRule}>
            {mutationError && (
              <p className="record-field-error" role="alert">
                {mutationError}
              </p>
            )}
            <fieldset disabled={ruleBlocked} className="voucher-editor-fields record-editor-grid">
              <label className="business-field">
                <span>Products sold threshold</span>
                <input
                  type="number"
                  min={1}
                  value={form.productsSoldThreshold}
                  onChange={event => setForm({ ...form, productsSoldThreshold: Number(event.target.value) })}
                />
              </label>
              <label className="business-field">
                <span>Reward points</span>
                <input
                  type="number"
                  min={0}
                  value={form.rewardPoints}
                  onChange={event => setForm({ ...form, rewardPoints: Number(event.target.value) })}
                />
              </label>
              <label className="business-field">
                <span>Description</span>
                <input
                  value={form.description}
                  onChange={event => setForm({ ...form, description: event.target.value })}
                  placeholder="e.g. 10 products sold = 100 pts"
                />
              </label>
            </fieldset>
          </form>
        </AppModal>
      )}
      {canWrite && deleteTarget && (
        <AppModal
          title="Delete reward rule"
          onClose={closeDelete}
          closeDisabled={!!busy}
          footer={
            <div className="business-actions">
              <button type="button" disabled={!!busy} onClick={closeDelete}>
                Keep rule
              </button>
              <button type="button" className="record-danger" disabled={ruleBlocked} onClick={() => void deleteRule()}>
                {busy === 'delete' ? 'Deleting…' : 'Delete rule'}
              </button>
            </div>
          }
        >
          <p>
            Delete the milestone for {deleteTarget.productsSoldThreshold} products sold and {deleteTarget.rewardPoints}{' '}
            reward points?
          </p>
          {deleteTarget.description && <p className="record-field-hint">{deleteTarget.description}</p>}
          {mutationError && (
            <p className="record-field-error" role="alert">
              {mutationError}
            </p>
          )}
        </AppModal>
      )}
    </>
  );
}
