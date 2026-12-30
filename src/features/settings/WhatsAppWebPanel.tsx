import { useEffect, useRef, useState } from 'react';
import { api, fetchApi } from '../../api';
import { WhatsAppTemplateEditor } from './WhatsAppTemplateEditor';
import { WhatsAppBroadcastPanel } from './WhatsAppBroadcastPanel';
import { CustomerCareSurface } from '../customer-care/CustomerCareSurface';
import { ReportLedger, ReportMetrics } from '../../../packages/design/reports';

type Status = 'disconnected' | 'qr_pending' | 'connecting' | 'connected';
interface SessionState {
  status: Status;
  qrDataUrl: string | null;
  phoneNumber: string | null;
}
interface ReminderLog {
  id: string;
  vendor_name: string;
  phone: string;
  balance: string | null;
  status: string;
  error_message: string | null;
  sent_at: string;
}
const STATUS: Record<Status, string> = {
  disconnected: 'Not connected',
  qr_pending: 'Scan QR code',
  connecting: 'Connecting…',
  connected: 'Connected',
};

function ReminderLogTab() {
  const [rows, setRows] = useState<ReminderLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    fetchApi<ReminderLog[]>('/whatsapp/reminders')
      .then(r => {
        if (active) setRows(r);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [version]);
  if (loading) return <p role="status">Loading reminders…</p>;
  if (error)
    return (
      <div className="communications-notice">
        <p role="alert">Reminder history could not be loaded.</p>
        <button type="button" onClick={() => setVersion(v => v + 1)}>
          Retry reminders
        </button>
      </div>
    );
  return (
    <ReportLedger
      title="Payment reminders"
      empty="No reminders sent yet."
      columns={[
        { key: 'vendor', label: 'Vendor' },
        { key: 'phone', label: 'Phone' },
        { key: 'balance', label: 'Balance', numeric: true },
        { key: 'status', label: 'Result' },
        { key: 'sent', label: 'Sent at' },
        { key: 'error', label: 'Details' },
      ]}
      rows={rows.map(r => ({
        id: r.id,
        cells: {
          vendor: r.vendor_name,
          phone: r.phone,
          balance: r.balance != null ? `₹${Number(r.balance).toLocaleString('en-IN')}` : '—',
          status: r.status === 'sent' ? 'Sent' : 'Failed',
          sent: new Date(r.sent_at).toLocaleString(),
          error: r.error_message || '—',
        },
        tones: { status: r.status === 'sent' ? 'positive' : 'negative' },
      }))}
    />
  );
}

export function WhatsAppWebPanel() {
  const [state, setState] = useState<SessionState | null>(null);
  const [statusError, setStatusError] = useState(false);
  const [statusVersion, setStatusVersion] = useState(0);
  const statusEpoch = useRef(0);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [template, setTemplate] = useState<string | null>(null);
  const [templateLoaded, setTemplateLoaded] = useState(false);
  const [templateError, setTemplateError] = useState(false);
  const [templateVersion, setTemplateVersion] = useState(0);
  const [templateSaving, setTemplateSaving] = useState(false);
  const templatePending = useRef(false);
  const [templateNotice, setTemplateNotice] = useState<{ error: boolean; message: string } | null>(null);
  const [activeSection, setActiveSection] = useState<'connect' | 'template' | 'broadcast' | 'reminders'>('connect');

  useEffect(() => {
    let active = true;
    setTemplateError(false);
    api.settings
      .getBillSettings()
      .then(s => {
        if (active) {
          setTemplate(s.whatsappInvoiceTemplate ?? null);
          setTemplateLoaded(true);
        }
      })
      .catch(() => {
        if (active) setTemplateError(true);
      });
    return () => {
      active = false;
    };
  }, [templateVersion]);

  // One request at a time; resumed QR sessions keep polling after reopening Settings.
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const epoch = ++statusEpoch.current;
    const poll = async () => {
      if (!active || epoch !== statusEpoch.current) return;
      try {
        const next = await fetchApi<SessionState>('/whatsapp-web/status');
        if (!active || epoch !== statusEpoch.current) return;
        setState(next);
        setStatusError(false);
        if (next.status === 'connecting' || next.status === 'qr_pending') timer = setTimeout(poll, 2500);
      } catch {
        if (active && epoch === statusEpoch.current) setStatusError(true);
      }
    };
    void poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [statusVersion]);

  const changeConnection = async (connect: boolean) => {
    if (pending.current || !state || statusError) return;
    pending.current = true;
    ++statusEpoch.current;
    setBusy(true);
    setActionError(null);
    try {
      await fetchApi(connect ? '/whatsapp-web/connect' : '/whatsapp-web/disconnect', {
        method: connect ? 'POST' : 'DELETE',
      });
    } catch {
      setActionError('The connection request could not be confirmed. Check the refreshed status before trying again.');
    } finally {
      setState(null);
      setStatusVersion(v => v + 1);
      pending.current = false;
      setBusy(false);
    }
  };
  const saveTemplate = async () => {
    if (!templateLoaded || templatePending.current) return;
    templatePending.current = true;
    setTemplateSaving(true);
    setTemplateNotice(null);
    try {
      await api.settings.updateBillSettings({ whatsappInvoiceTemplate: template });
      setTemplateNotice({ error: false, message: 'WhatsApp template saved.' });
    } catch {
      setTemplateNotice({
        error: true,
        message: 'Could not save the template. Your changes are still here. Try again.',
      });
    } finally {
      templatePending.current = false;
      setTemplateSaving(false);
    }
  };

  return (
    <CustomerCareSurface
      title="WhatsApp delivery"
      description="Connect your number, personalise invoice messages and track customer communications."
      summary={
        <ReportMetrics
          items={[
            {
              label: 'Connection',
              value: statusError ? 'Status unavailable' : state ? STATUS[state.status] : 'Checking…',
            },
            { label: 'Number', value: state?.phoneNumber ? `+${state.phoneNumber}` : 'Not linked' },
          ]}
        />
      }
      controls={
        <nav className="communications-nav" aria-label="WhatsApp sections">
          {(
            [
              ['connect', 'Connection'],
              ['template', 'Invoice message'],
              ['broadcast', 'Broadcast'],
              ['reminders', 'Reminders'],
            ] as const
          ).map(([id, label]) => (
            <button
              type="button"
              key={id}
              aria-current={activeSection === id ? 'page' : undefined}
              disabled={busy || templateSaving}
              onClick={() => setActiveSection(id)}
            >
              {label}
            </button>
          ))}
        </nav>
      }
    >
      <div className="communications-panel">
        {activeSection === 'connect' && (
          <section className="business-sheet communications-section" aria-label="WhatsApp connection">
            <h3>Link your WhatsApp account</h3>
            <p className="communications-help">Use your existing WhatsApp number to send invoice PDFs and messages.</p>
            {actionError && (
              <p role="alert" className="communications-notice">
                {actionError}
              </p>
            )}
            {statusError ? (
              <div className="communications-notice">
                <p role="alert">Connection status is unavailable. Refresh before making changes.</p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setStatusError(false);
                    setState(null);
                    setStatusVersion(v => v + 1);
                  }}
                >
                  Retry connection status
                </button>
              </div>
            ) : !state ? (
              <p role="status">Checking WhatsApp connection…</p>
            ) : (
              <>
                <p role="status">{STATUS[state.status]}</p>
                {state.status === 'qr_pending' && state.qrDataUrl && (
                  <div className="communications-qr">
                    <img src={state.qrDataUrl} alt="WhatsApp linking QR code" width={192} height={192} />
                    <p>Open WhatsApp → Settings → Linked Devices → Link a Device.</p>
                    <small>The code refreshes automatically while this screen is open.</small>
                  </div>
                )}
                {(state.status === 'connecting' || state.status === 'qr_pending') && !state.qrDataUrl && (
                  <p>Waiting for a QR code…</p>
                )}
                <div className="communications-actions">
                  {state.status === 'disconnected' ? (
                    <button
                      type="button"
                      className="communications-primary"
                      disabled={busy}
                      onClick={() => changeConnection(true)}
                    >
                      {busy ? 'Starting…' : 'Connect WhatsApp'}
                    </button>
                  ) : (
                    <button type="button" disabled={busy} onClick={() => changeConnection(false)}>
                      {busy
                        ? 'Disconnecting…'
                        : state.status === 'connected'
                          ? 'Disconnect WhatsApp'
                          : 'Cancel connection'}
                    </button>
                  )}
                </div>
              </>
            )}
          </section>
        )}
        {activeSection === 'template' && (
          <section className="business-sheet communications-section" aria-label="WhatsApp invoice template">
            {!templateLoaded ? (
              templateError ? (
                <>
                  <p role="alert">WhatsApp template could not be loaded.</p>
                  <button type="button" onClick={() => setTemplateVersion(v => v + 1)}>
                    Retry WhatsApp template
                  </button>
                </>
              ) : (
                <p role="status">Loading WhatsApp template…</p>
              )
            ) : (
              <>
                <fieldset className="communications-fields" disabled={templateSaving}>
                  <legend>Invoice message</legend>
                  <WhatsAppTemplateEditor value={template} onChange={setTemplate} />
                  <div className="communications-actions">
                    <button type="button" className="communications-primary" onClick={saveTemplate}>
                      {templateSaving ? 'Saving…' : 'Save WhatsApp template'}
                    </button>
                  </div>
                </fieldset>
                {templateNotice && (
                  <p role={templateNotice.error ? 'alert' : 'status'} className="communications-notice">
                    {templateNotice.message}
                  </p>
                )}
              </>
            )}
          </section>
        )}
        {activeSection === 'broadcast' && <WhatsAppBroadcastPanel />}
        {activeSection === 'reminders' && <ReminderLogTab />}
      </div>
    </CustomerCareSurface>
  );
}
