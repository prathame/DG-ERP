import { useEffect, useRef, useState } from 'react';
import { hospApi, type HospTable } from './hospApi';
import { AppModal } from '../../components/ui';
import { isMobileAppShell, isElectronAppShell } from '../../lib/mobileAppShell';
import { ReportLayoutContext, ReportLedger, ReportMetrics } from '../../../packages/design/reports';
import { WebQueueLayout } from '../../../apps/web/features/hospitality/WebQueueLayout';
import { DesktopQueueLayout } from '../../../apps/desktop/src/features/hospitality/DesktopQueueLayout';
import { MobileQueueLayout } from '../../../apps/mobile/src/features/hospitality/MobileQueueLayout';

type QueueEntry = {
  id: string;
  token: string;
  guest_name: string;
  party_size: number;
  status: string;
  table_name: string | null;
};

export function HospitalityQueueView() {
  const mode = isMobileAppShell() ? 'mobile' : isElectronAppShell() ? 'desktop' : 'web';
  const Layout = mode === 'mobile' ? MobileQueueLayout : mode === 'desktop' ? DesktopQueueLayout : WebQueueLayout;
  const [entries, setEntries] = useState<QueueEntry[]>([]);
  const [nowServing, setNowServing] = useState<string | null>(null);
  const [tables, setTables] = useState<HospTable[]>([]);
  const [guestName, setGuestName] = useState('');
  const [partySize, setPartySize] = useState(2);
  const [seatId, setSeatId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const pending = useRef(false);
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);

  // Sequential refreshes; cleanup ignores stale results when a mutation starts or this screen closes.
  useEffect(() => {
    if (busy) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      setRefreshing(true);
      try {
        const [queue, floor] = await Promise.all([hospApi.queue(), hospApi.tables()]);
        if (!active || pending.current) return;
        setEntries(queue.entries as QueueEntry[]);
        setNowServing(queue.nowServing);
        setTables(floor.tables.filter(table => table.status === 'available'));
        setLoaded(true);
        setLoadError(false);
        timer = setTimeout(load, 4000);
      } catch {
        if (active && !pending.current) setLoadError(true);
      } finally {
        if (active && !pending.current) setRefreshing(false);
      }
    };
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [version, busy]);

  const unavailable = !loaded || loadError || refreshing || !!busy;
  const waiting = entries.filter(entry => entry.status === 'waiting');
  const called = entries.filter(entry => entry.status === 'called');
  const seatFor = called.find(entry => entry.id === seatId);

  const mutate = async (label: string, action: () => Promise<unknown>, success?: () => void) => {
    if (pending.current || unavailable) return;
    pending.current = true;
    setBusy(label);
    setNotice(null);
    try {
      await action();
      success?.();
      setNotice({
        error: false,
        text:
          (
            {
              'Issue token': 'Token issued.',
              'Call next': 'Next party called.',
              'Call guest': 'Guest called.',
              'No-show': 'Guest marked as a no-show.',
              'Remove from queue': 'Guest removed from the queue.',
              'Seat guest': 'Guest seated.',
            } as Record<string, string>
          )[label] || `${label} completed.`,
      });
    } catch {
      setNotice({
        error: true,
        text: `${label} could not be confirmed. Review the refreshed queue before trying again.`,
      });
    } finally {
      setRefreshing(true);
      pending.current = false;
      setBusy(null);
    }
  };

  const ledger = (rows: QueueEntry[], isCalled: boolean) => (
    <ReportLedger
      title={isCalled ? 'Called guests' : 'Waiting guests'}
      summary={`${rows.length} ${rows.length === 1 ? 'party' : 'parties'}`}
      empty={isCalled ? 'No guests have been called.' : 'No guests are waiting.'}
      columns={[
        { key: 'guest', label: 'Guest / token' },
        { key: 'party', label: 'Party size', numeric: true },
        { key: 'actions', label: 'Actions' },
      ]}
      rows={rows.map((entry, index) => ({
        id: entry.id,
        cells: {
          guest: (
            <>
              <strong>
                {entry.token} · {entry.guest_name}
              </strong>
              {!isCalled && <span className="queue-position">Position {index + 1}</span>}
            </>
          ),
          party: entry.party_size,
          actions: (
            <div className="queue-actions">
              {isCalled ? (
                <>
                  <button
                    type="button"
                    disabled={unavailable}
                    onClick={() => setSeatId(entry.id)}
                    aria-label={`Seat ${entry.token}`}
                  >
                    Seat
                  </button>
                  <button
                    type="button"
                    disabled={unavailable}
                    onClick={() => void mutate('No-show', () => hospApi.noShow(entry.id))}
                    aria-label={`Mark ${entry.token} no-show`}
                  >
                    No-show
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={unavailable}
                    onClick={() => void mutate('Call guest', () => hospApi.call(entry.id))}
                    aria-label={`Call ${entry.token}`}
                  >
                    Call
                  </button>
                  <button
                    type="button"
                    disabled={unavailable}
                    onClick={() => void mutate('Remove from queue', () => hospApi.leave(entry.id))}
                    aria-label={`Remove ${entry.token} from queue`}
                  >
                    Leave
                  </button>
                </>
              )}
            </div>
          ),
        },
      }))}
    />
  );

  return (
    <ReportLayoutContext.Provider value={mode}>
      <Layout
        calledCount={called.length}
        waitingCount={waiting.length}
        summary={
          <ReportMetrics
            items={[
              { label: 'Now serving', value: loaded ? nowServing || '—' : 'Loading…' },
              { label: 'Waiting parties', value: loaded ? waiting.length : '—' },
              { label: 'Available tables', value: loaded ? tables.length : '—' },
            ]}
          />
        }
        toolbar={
          <div className="queue-toolbar">
            <button
              type="button"
              className="queue-primary"
              disabled={unavailable || !waiting.length}
              onClick={() => void mutate('Call next', () => hospApi.callNext())}
            >
              {busy === 'Call next' ? 'Calling…' : 'Call next'}
            </button>
            <button type="button" disabled={!!busy || refreshing} onClick={() => setVersion(v => v + 1)}>
              Refresh queue
            </button>
            {refreshing && <span role="status">Refreshing queue…</span>}
          </div>
        }
        notice={
          <>
            {loadError && (
              <div className="communications-notice" role="alert">
                Queue or table availability could not be refreshed. Actions are paused. Use Refresh queue to retry.
              </div>
            )}
            {notice && (
              <p className="communications-notice" role={notice.error ? 'alert' : 'status'}>
                {notice.text}
              </p>
            )}
          </>
        }
        intake={
          <form
            className="business-sheet queue-intake"
            onSubmit={event => {
              event.preventDefault();
              if (!guestName.trim() || !Number.isInteger(partySize) || partySize < 1 || partySize > 20) return;
              void mutate(
                'Issue token',
                () => hospApi.addQueue(guestName, partySize),
                () => {
                  setGuestName('');
                  setPartySize(2);
                },
              );
            }}
          >
            <fieldset disabled={unavailable}>
              <legend>Add arriving guests</legend>
              <label className="business-field">
                Guest name
                <input
                  required
                  value={guestName}
                  onChange={event => setGuestName(event.target.value)}
                  autoComplete="off"
                />
              </label>
              <label className="business-field">
                Party size
                <input
                  type="number"
                  required
                  min={1}
                  max={20}
                  step={1}
                  value={partySize}
                  onChange={event => setPartySize(Number(event.target.value))}
                />
              </label>
              <button type="submit" className="queue-primary">
                {busy === 'Issue token' ? 'Issuing…' : 'Issue token'}
              </button>
            </fieldset>
          </form>
        }
        called={loaded ? ledger(called, true) : <p role="status">Loading called guests…</p>}
        waiting={loaded ? ledger(waiting, false) : <p role="status">Loading waiting guests…</p>}
      />
      {seatId && (
        <AppModal
          title={seatFor ? `Seat ${seatFor.token}` : 'Guest status changed'}
          size="lg"
          closeDisabled={!!busy}
          onClose={() => {
            if (!pending.current) setSeatId(null);
          }}
          footer={
            <button type="button" className="queue-dialog-button" disabled={!!busy} onClick={() => setSeatId(null)}>
              Cancel
            </button>
          }
        >
          <div className="queue-seating">
            {notice?.error && <p role="alert">{notice.text}</p>}
            {loadError && (
              <p role="alert">
                Table availability could not be refreshed. Close this dialog and refresh the queue before seating.
              </p>
            )}
            {!seatFor ? (
              <p role="alert">
                This guest is no longer in the called queue. Close this dialog to review the latest queue.
              </p>
            ) : (
              <>
                <p>
                  {seatFor.guest_name} · party of {seatFor.party_size}
                </p>
                <p className="communications-help">Choose an available table. Seat counts are shown for reference.</p>
                {!tables.length ? (
                  <p>No free tables.</p>
                ) : (
                  <div className="queue-table-options">
                    {tables.map(table => (
                      <button
                        type="button"
                        disabled={unavailable}
                        key={table.id}
                        onClick={() =>
                          void mutate(
                            'Seat guest',
                            () => hospApi.seat(seatFor.id, table.id),
                            () => setSeatId(null),
                          )
                        }
                      >
                        <strong>{table.name}</strong>
                        <span>
                          {table.seats} seats{table.zone ? ` · ${table.zone}` : ''}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
            {busy && <p role="status">{busy}…</p>}
          </div>
        </AppModal>
      )}
    </ReportLayoutContext.Provider>
  );
}
