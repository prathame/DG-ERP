import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { fetchApi } from '../../api';
import { session } from '../../lib/session';
import { AppModal, LoadingSpinner, useToast } from '../../components/ui';
import { RecordEditorDialog } from '../masters/components/RecordEditorDialog';
import { ReportChip, ReportLedger } from '../../../packages/design/reports';

const ADMIN_ROLES = ['Admin', 'Super Admin'];

interface FinancialYear {
  id: string;
  code: string;
  label: string;
  startDate: string | null;
  endDate: string | null;
  isActive: boolean;
  createdAt: string;
}

export function BooksFinancialYearsPanel({ onChanged }: { onChanged?: () => void | Promise<void> } = {}) {
  const { toast } = useToast();
  const user = session.getUser() as { role?: string } | null;
  const isAdmin = !!(user && ADMIN_ROLES.includes(user.role ?? ''));
  const [years, setYears] = useState<FinancialYear[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [dates, setDates] = useState({ startDate: '', endDate: '' });
  const [closeTarget, setCloseTarget] = useState<FinancialYear | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const requestVersion = React.useRef(0);
  const mutationPending = React.useRef(false);
  // Remains set after an acknowledged write until both year list and parent summary refresh.
  const refreshRequired = React.useRef(false);

  const load = useCallback(async () => {
    const version = ++requestVersion.current;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchApi<FinancialYear[]>('/books/financial-years');
      if (version !== requestVersion.current) return;
      if (refreshRequired.current) await onChanged?.();
      if (version !== requestVersion.current) return;
      setYears(data);
      refreshRequired.current = false;
      setNeedsRefresh(false);
    } catch (error) {
      if (version === requestVersion.current) {
        setError(
          refreshRequired.current
            ? 'The change was saved, but the updated financial years and period lock could not be loaded. Retry refresh before making another change.'
            : error instanceof Error
              ? error.message
              : 'Failed to load financial years',
        );
      }
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [onChanged]);

  useEffect(() => {
    void load();
    return () => {
      requestVersion.current += 1;
    };
  }, [load]);

  async function handleClose() {
    if (
      !isAdmin ||
      !closeTarget ||
      !closeTarget.isActive ||
      !closeTarget.startDate ||
      !closeTarget.endDate ||
      mutationPending.current ||
      refreshRequired.current
    )
      return;
    mutationPending.current = true;
    setSaving(true);
    setMutationError(null);
    try {
      const res = await fetchApi<{ closed: boolean; netProfit: number; ledgersUpdated: number }>(
        `/books/financial-years/${closeTarget.id}/close`,
        { method: 'POST' },
      );
      refreshRequired.current = true;
      setNeedsRefresh(true);
      toast(`${closeTarget.label} closed. Net profit: ₹${res.netProfit.toLocaleString('en-IN')}`, 'success');
      setCloseTarget(null);
      await load();
    } catch (error) {
      setMutationError(error instanceof Error ? error.message : 'Failed to close year');
    } finally {
      mutationPending.current = false;
      setSaving(false);
    }
  }

  async function handleCreate() {
    if (!isAdmin || !dates.startDate || !dates.endDate || mutationPending.current || refreshRequired.current) return;
    if (dates.endDate <= dates.startDate) {
      toast('End date must be after start date', 'error');
      return;
    }
    mutationPending.current = true;
    setSaving(true);
    try {
      await fetchApi('/books/financial-years', { method: 'POST', body: JSON.stringify(dates) });
      refreshRequired.current = true;
      setNeedsRefresh(true);
      toast('Financial year created', 'success');
      setShowCreate(false);
      setDates({ startDate: '', endDate: '' });
      await load();
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Failed to create financial year', 'error');
    } finally {
      mutationPending.current = false;
      setSaving(false);
    }
  }

  if (!loading && !error && !years.length && !isAdmin) return null;
  const busy = saving || loading || needsRefresh;
  return (
    <section className="report-body" aria-label="Financial years">
      <header className="business-sheet accounts-register-controls">
        <h3>Financial years</h3>
        <p className="record-field-hint">Close a year to carry forward balances and lock the period.</p>
        {isAdmin && (
          <div className="business-actions">
            <button type="button" disabled={busy} onClick={() => setShowCreate(true)}>
              <Plus size={16} aria-hidden="true" />
              Add financial year
            </button>
          </div>
        )}
      </header>
      {error && (
        <div className="business-sheet accounts-register-controls" role="alert">
          <p className="record-field-error">{error}</p>
          <div className="business-actions">
            <button type="button" disabled={saving || loading} onClick={() => void load()}>
              Retry refresh
            </button>
          </div>
        </div>
      )}
      {loading ? (
        <div className="business-empty" role="status">
          <LoadingSpinner />
          <span>Loading financial years…</span>
        </div>
      ) : (
        !error && (
          <ReportLedger
            title="Year register"
            columns={[
              { key: 'year', label: 'Year' },
              { key: 'status', label: 'Status' },
              { key: 'start', label: 'Start date' },
              { key: 'end', label: 'End date' },
              ...(isAdmin ? [{ key: 'actions', label: 'Actions' }] : []),
            ]}
            empty="No financial years yet. They are created automatically when vouchers are posted."
            rows={years.map(year => ({
              id: year.id,
              cells: {
                year: year.label || year.code,
                status: <ReportChip>{year.isActive ? 'Active' : 'Closed'}</ReportChip>,
                start: year.startDate || '—',
                end: year.endDate || '—',
                actions:
                  year.isActive && isAdmin && year.startDate && year.endDate ? (
                    <div className="business-actions">
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Close year ${year.label || year.code}`}
                        onClick={() => {
                          setMutationError(null);
                          setCloseTarget(year);
                        }}
                      >
                        Close year
                      </button>
                    </div>
                  ) : null,
              },
            }))}
          />
        )
      )}
      {showCreate && isAdmin && (
        <RecordEditorDialog
          title="Add financial year"
          subtitle="Set the start and end dates for the accounting year."
          values={dates}
          fields={[
            { key: 'startDate', label: 'Start date', type: 'date', required: true },
            { key: 'endDate', label: 'End date', type: 'date', required: true },
          ]}
          saving={saving}
          submitLabel="Create year"
          onChange={(key, value) => setDates(previous => ({ ...previous, [key]: value }))}
          onClose={() => setShowCreate(false)}
          onSubmit={event => {
            event.preventDefault();
            void handleCreate();
          }}
        />
      )}
      {closeTarget && isAdmin && (
        <AppModal
          title={`Close ${closeTarget.label || closeTarget.code}`}
          size="sm"
          closeDisabled={saving}
          onClose={() => {
            if (!mutationPending.current) setCloseTarget(null);
          }}
          footer={
            <div className="business-actions">
              <button type="button" disabled={saving} onClick={() => setCloseTarget(null)}>
                Cancel
              </button>
              <button type="button" disabled={saving} onClick={() => void handleClose()}>
                {saving ? 'Closing…' : 'Close financial year'}
              </button>
            </div>
          }
        >
          <div className="report-body">
            <p>Closing this financial year will:</p>
            <ul className="list-disc pl-5 space-y-2">
              <li>Carry forward balance sheet balances.</li>
              <li>Reset income and expense balances to zero.</li>
              <li>Lock the period through {closeTarget.endDate}.</li>
              <li>Create the next financial year.</li>
            </ul>
            <p>This cannot be undone.</p>
            {mutationError && (
              <p className="record-field-error" role="alert">
                {mutationError}
              </p>
            )}
          </div>
        </AppModal>
      )}
    </section>
  );
}
