import { useId, useState } from 'react';
import { Mail, MessageCircle } from 'lucide-react';
import { AppModal } from '../../../components/ui/AppModal';

export function VendorCredentialsDialog(p: {
  label: string;
  credentials: { vendorName: string; email: string; password: string; phone?: string };
  loginUrl: string;
  onClose: () => void;
  onWhatsApp: () => void;
  onEmail: () => void;
}) {
  const id = useId();
  const [revealed, setRevealed] = useState(false);
  return (
    <AppModal
      title={`${p.label} created`}
      subtitle={`Login details for ${p.credentials.vendorName}.`}
      size="lg"
      zIndex={100}
      onClose={p.onClose}
      className="record-editor"
      footer={
        <div className="business-actions record-editor-actions">
          <button type="button" onClick={p.onWhatsApp} disabled={!p.credentials.phone}>
            <MessageCircle size={16} />
            Send on WhatsApp
          </button>
          <button type="button" onClick={p.onEmail}>
            <Mail size={16} />
            Email
          </button>
          <button type="button" className="business-primary" onClick={p.onClose}>
            Done
          </button>
        </div>
      }
    >
      <div className="record-editor-grid">
        <div className="business-field record-editor-wide">
          <label htmlFor={`${id}-url`}>Login URL</label>
          <input id={`${id}-url`} readOnly value={p.loginUrl} />
        </div>
        <div className="business-field record-editor-wide">
          <label htmlFor={`${id}-email`}>Login email</label>
          <input id={`${id}-email`} readOnly value={p.credentials.email} />
        </div>
        <div className="business-field record-editor-wide">
          <label htmlFor={`${id}-password`}>Password</label>
          <input
            id={`${id}-password`}
            readOnly
            type={revealed ? 'text' : 'password'}
            autoComplete="off"
            value={p.credentials.password}
          />
          <div className="business-actions">
            <button
              type="button"
              aria-controls={`${id}-password`}
              aria-pressed={revealed}
              onClick={() => setRevealed(value => !value)}
            >
              {revealed ? 'Hide password' : 'Show password'}
            </button>
          </div>
        </div>
        <p className="record-field-hint record-editor-wide">
          Share these details with the {p.label.toLowerCase()}. They can change the password after first login.
        </p>
      </div>
    </AppModal>
  );
}
