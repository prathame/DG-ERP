/** SMTP credentials, invoice templates and delivery history. */
import { useEffect, useRef, useState } from 'react';
import { fetchApi } from '../../api';
import { CustomerCareSurface } from '../customer-care/CustomerCareSurface';
import { ReportLedger, ReportMetrics } from '../../../packages/design/reports';

interface EmailSettings {
  smtpHost: string;
  smtpPort: number;
  smtpUser: string | null;
  hasPassword: boolean;
  fromName: string | null;
  fromEmail: string | null;
  useSsl: boolean;
  invoiceSubject: string;
  invoiceTemplate: string;
}
interface EmailLog {
  id: string;
  to_email: string;
  to_name: string | null;
  subject: string;
  status: 'sent' | 'failed';
  error_message: string | null;
  sent_at: string;
}
const PLACEHOLDERS = ['customerName', 'invoiceNumber', 'amount', 'date', 'businessName'];
const PRESETS = [
  { label: 'Gmail', host: 'smtp.gmail.com', port: 587, ssl: false },
  { label: 'Gmail (SSL)', host: 'smtp.gmail.com', port: 465, ssl: true },
  { label: 'Outlook', host: 'smtp.office365.com', port: 587, ssl: false },
  { label: 'Yahoo', host: 'smtp.mail.yahoo.com', port: 587, ssl: false },
];
type Tab = 'smtp' | 'template' | 'log';

export function EmailSettingsPanel() {
  const [activeTab, setActiveTab] = useState<Tab>('smtp');
  const [settings, setSettings] = useState<EmailSettings | null>(null);
  const [savedSettings, setSavedSettings] = useState<EmailSettings | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'save' | 'test' | null>(null);
  const pending = useRef(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const [notice, setNotice] = useState<{ error: boolean; message: string } | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loadVersion, setLoadVersion] = useState(0);
  const [log, setLog] = useState<EmailLog[]>([]);
  const [loadingLog, setLoadingLog] = useState(true);
  const [logError, setLogError] = useState(false);
  const [logVersion, setLogVersion] = useState(0);
  const dirty = password !== '' || JSON.stringify(settings) !== JSON.stringify(savedSettings);

  useEffect(() => {
    let active = true;
    setLoadError(false);
    fetchApi<EmailSettings>('/email/settings')
      .then(s => {
        if (active) {
          setSettings(s);
          setSavedSettings(s);
        }
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => {
      active = false;
    };
  }, [loadVersion]);
  useEffect(() => {
    if (activeTab !== 'log') return;
    let active = true;
    setLoadingLog(true);
    setLogError(false);
    fetchApi<EmailLog[]>('/email/log')
      .then(rows => {
        if (active) setLog(rows);
      })
      .catch(() => {
        if (active) setLogError(true);
      })
      .finally(() => {
        if (active) setLoadingLog(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, logVersion]);

  const save = async () => {
    if (!settings || pending.current) return;
    pending.current = true;
    setBusy('save');
    setNotice(null);
    try {
      const saved = await fetchApi<EmailSettings>('/email/settings', {
        method: 'PUT',
        body: JSON.stringify({ ...settings, smtpPassword: password || undefined }),
      });
      setSettings(saved);
      setSavedSettings(saved);
      setPassword('');
      setNotice({ error: false, message: 'Email settings saved.' });
    } catch {
      setNotice({ error: true, message: 'Could not save email settings. Your changes are still here. Try again.' });
    } finally {
      pending.current = false;
      setBusy(null);
    }
  };
  const testEmail = async () => {
    if (pending.current || dirty || !savedSettings?.fromEmail) return;
    pending.current = true;
    setBusy('test');
    setNotice(null);
    try {
      await fetchApi('/email/test', { method: 'POST', body: JSON.stringify({}) });
      setNotice({ error: false, message: `Test email sent to ${savedSettings.fromEmail}.` });
    } catch {
      setNotice({
        error: true,
        message: 'Could not send the test email. Check your saved sender and SMTP credentials before retrying.',
      });
    } finally {
      pending.current = false;
      setBusy(null);
    }
  };
  const insert = (key: string) => {
    if (!settings || pending.current) return;
    const ta = textarea.current;
    const start = ta?.selectionStart ?? settings.invoiceTemplate.length;
    const end = ta?.selectionEnd ?? start;
    setSettings({
      ...settings,
      invoiceTemplate: settings.invoiceTemplate.slice(0, start) + key + settings.invoiceTemplate.slice(end),
    });
    requestAnimationFrame(() => {
      ta?.focus();
      ta?.setSelectionRange(start + key.length, start + key.length);
    });
  };

  return (
    <CustomerCareSurface
      title="Email delivery"
      description="Set your sender, personalise invoice emails and review delivery results."
      summary={
        <div className="communications-summary">
          <ReportMetrics
            items={[
              { label: 'Sender', value: savedSettings?.fromEmail || 'Not configured' },
              { label: 'Credentials', value: savedSettings?.hasPassword ? 'Password saved' : 'Not configured' },
            ]}
          />
        </div>
      }
      controls={
        <nav className="communications-nav" aria-label="Email sections">
          {(
            [
              ['smtp', 'Sender setup'],
              ['template', 'Invoice template'],
              ['log', 'Delivery history'],
            ] as const
          ).map(([id, label]) => (
            <button
              type="button"
              key={id}
              aria-current={activeTab === id ? 'page' : undefined}
              onClick={() => setActiveTab(id)}
              disabled={!!busy}
            >
              {label}
            </button>
          ))}
        </nav>
      }
    >
      <div className="communications-panel">
        {notice && (
          <p role={notice.error ? 'alert' : 'status'} className="communications-notice">
            {notice.message}
          </p>
        )}
        {!settings ? (
          <div className="business-sheet communications-section">
            {loadError ? (
              <>
                <p role="alert">Email settings could not be loaded.</p>
                <button type="button" onClick={() => setLoadVersion(v => v + 1)}>
                  Retry email settings
                </button>
              </>
            ) : (
              <p role="status">Loading email settings…</p>
            )}
          </div>
        ) : (
          activeTab !== 'log' && (
            <form
              className="business-sheet communications-section"
              onSubmit={e => {
                e.preventDefault();
                void save();
              }}
            >
              <fieldset disabled={!!busy} className="communications-fields">
                <legend>{activeTab === 'smtp' ? 'Sender setup' : 'Invoice template'}</legend>
                {activeTab === 'smtp' ? (
                  <>
                    <p className="communications-help">
                      Choose a provider to fill its server settings, or enter your own.
                    </p>
                    <div className="communications-actions">
                      {PRESETS.map(p => (
                        <button
                          type="button"
                          key={p.label}
                          onClick={() =>
                            setSettings({ ...settings, smtpHost: p.host, smtpPort: p.port, useSsl: p.ssl })
                          }
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                    <div className="record-editor-grid">
                      <label className="business-field">
                        SMTP host
                        <input
                          required
                          value={settings.smtpHost}
                          onChange={e => setSettings({ ...settings, smtpHost: e.target.value })}
                          placeholder="smtp.example.com"
                        />
                      </label>
                      <label className="business-field">
                        Port
                        <input
                          type="number"
                          required
                          min={1}
                          max={65535}
                          step={1}
                          value={settings.smtpPort}
                          onChange={e => setSettings({ ...settings, smtpPort: Number(e.target.value) })}
                        />
                      </label>
                      <label className="business-field">
                        SMTP username
                        <input
                          value={settings.smtpUser || ''}
                          autoComplete="username"
                          onChange={e => setSettings({ ...settings, smtpUser: e.target.value })}
                        />
                      </label>
                      <label className="business-field">
                        App password
                        <input
                          type="password"
                          autoComplete="new-password"
                          value={password}
                          onChange={e => setPassword(e.target.value)}
                          placeholder={
                            settings.hasPassword ? 'Leave blank to keep saved password' : 'Provider app password'
                          }
                        />
                      </label>
                      <label className="business-field">
                        Sender name
                        <input
                          value={settings.fromName || ''}
                          onChange={e => setSettings({ ...settings, fromName: e.target.value })}
                        />
                      </label>
                      <label className="business-field">
                        Sender email
                        <input
                          type="email"
                          required
                          value={settings.fromEmail || ''}
                          onChange={e => setSettings({ ...settings, fromEmail: e.target.value })}
                        />
                      </label>
                    </div>
                    <label className="communications-check">
                      <input
                        type="checkbox"
                        checked={settings.useSsl}
                        onChange={e => setSettings({ ...settings, useSsl: e.target.checked })}
                      />
                      Use SSL (port 465)
                    </label>
                    <p className="communications-help">
                      Use the SMTP credentials supplied by your email provider. Leave the password blank to keep the
                      saved password.
                    </p>
                  </>
                ) : (
                  <>
                    <label className="business-field">
                      Subject
                      <input
                        value={settings.invoiceSubject}
                        onChange={e => setSettings({ ...settings, invoiceSubject: e.target.value })}
                      />
                    </label>
                    <label className="business-field">
                      Email body
                      <textarea
                        ref={textarea}
                        rows={8}
                        value={settings.invoiceTemplate}
                        onChange={e => setSettings({ ...settings, invoiceTemplate: e.target.value })}
                      />
                    </label>
                    <div className="communications-actions" aria-label="Email placeholders">
                      {PLACEHOLDERS.map(key => (
                        <button type="button" key={key} onClick={() => insert(`{${key}}`)}>{`{${key}}`}</button>
                      ))}
                    </div>
                  </>
                )}
                <div className="communications-actions">
                  <button className="communications-primary" type="submit">
                    {busy === 'save' ? 'Saving…' : 'Save email settings'}
                  </button>
                  {activeTab === 'smtp' && (
                    <button type="button" disabled={dirty || !savedSettings?.fromEmail} onClick={testEmail}>
                      {busy === 'test' ? 'Sending…' : 'Send test email'}
                    </button>
                  )}
                </div>
                {activeTab === 'smtp' && (
                  <p className="communications-help">
                    {dirty
                      ? 'Save your changes before sending a test.'
                      : 'The test uses saved settings and sends to your sender email address.'}
                  </p>
                )}
              </fieldset>
            </form>
          )
        )}
        {activeTab === 'log' &&
          (loadingLog ? (
            <p role="status">Loading email history…</p>
          ) : logError ? (
            <div className="communications-notice">
              <p role="alert">Email history could not be loaded.</p>
              <button type="button" onClick={() => setLogVersion(v => v + 1)}>
                Retry email history
              </button>
            </div>
          ) : (
            <ReportLedger
              title="Email delivery history"
              empty="No emails sent yet."
              columns={[
                { key: 'recipient', label: 'Recipient' },
                { key: 'subject', label: 'Subject' },
                { key: 'status', label: 'Result' },
                { key: 'sent', label: 'Sent at' },
                { key: 'error', label: 'Details' },
              ]}
              rows={log.map(row => ({
                id: row.id,
                cells: {
                  recipient: row.to_name ? `${row.to_name} <${row.to_email}>` : row.to_email,
                  subject: row.subject,
                  status: row.status === 'sent' ? 'Sent' : 'Failed',
                  sent: new Date(row.sent_at).toLocaleString(),
                  error: row.error_message || '—',
                },
                tones: { status: row.status === 'sent' ? 'positive' : 'negative' },
              }))}
            />
          ))}
      </div>
    </CustomerCareSurface>
  );
}
