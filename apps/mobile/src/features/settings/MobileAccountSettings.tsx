/**
 * Account Settings — Stitch UI (account_settings_minimal light + dark)
 * Mobile-only, scoped CSS via html.dark
 */
import { useState } from 'react';
import { User, Phone, Shield, Trash2, Eye, EyeOff } from 'lucide-react';

type Props = {
  userName: string;
  userEmail: string;
  userRole: string;
  profileForm: { name: string; phone: string; address: string; role: string };
  onProfileField: (field: string, value: string) => void;
  onSavePersonal: (e: import('react').FormEvent) => void;
  onSaveContact: (e: import('react').FormEvent) => void;
  profileSubmitting: boolean;
  passwordForm: { currentPassword: string; newPassword: string; confirmNewPassword: string };
  onPasswordField: (field: string, value: string) => void;
  onUpdatePassword: (e: import('react').FormEvent) => void;
  deletePassword: string;
  onDeletePassword: (v: string) => void;
  onDeleteAccount: (e: import('react').FormEvent) => void;
};

export function MobileAccountSettings({
  userName,
  userEmail,
  userRole,
  profileForm,
  onProfileField,
  onSavePersonal,
  onSaveContact,
  profileSubmitting,
  passwordForm,
  onPasswordField,
  onUpdatePassword,
  deletePassword,
  onDeletePassword,
  onDeleteAccount,
}: Props) {
  const initial = (userName || '?').charAt(0).toUpperCase();
  const [showPw, setShowPw] = useState<Record<string, boolean>>({});

  const toggle = (id: string) => setShowPw(s => ({ ...s, [id]: !s[id] }));

  return (
    <div className="mas-root">
      <style>{MAS_CSS}</style>

      {/* 1. Login & Account */}
      <section className="mas-card mas-account-card">
        <div className="mas-avatar">{initial}</div>
        <div className="mas-account-info">
          <div className="mas-account-row">
            <h2 className="mas-account-name">{userName}</h2>
            <span className="mas-role-badge">{userRole || 'Admin'}</span>
          </div>
          <p className="mas-account-email">{userEmail}</p>
        </div>
      </section>

      {/* 2. Personal Information */}
      <section className="mas-card">
        <div className="mas-card-head">
          <User size={18} className="mas-card-icon" aria-hidden />
          <h2 className="mas-card-title">Personal Information</h2>
        </div>
        <form className="mas-form" onSubmit={onSavePersonal}>
          <label className="mas-field">
            <span className="mas-label">FULL NAME</span>
            <input
              className="mas-input"
              value={profileForm.name}
              onChange={e => onProfileField('name', e.target.value)}
              placeholder="Full name"
            />
          </label>
          <label className="mas-field">
            <span className="mas-label">EMAIL</span>
            <input className="mas-input" type="email" value={userEmail} readOnly placeholder="Email" />
          </label>
          <label className="mas-field">
            <span className="mas-label">ROLE</span>
            <input className="mas-input mas-input-readonly" value={userRole} readOnly />
          </label>
          <button type="submit" className="mas-btn-primary" disabled={profileSubmitting}>
            {profileSubmitting ? 'Saving…' : 'Save'}
          </button>
        </form>
      </section>

      {/* 3. Contact Details */}
      <section className="mas-card">
        <div className="mas-card-head">
          <Phone size={18} className="mas-card-icon" aria-hidden />
          <h2 className="mas-card-title">Contact Details</h2>
        </div>
        <form className="mas-form" onSubmit={onSaveContact}>
          <label className="mas-field">
            <span className="mas-label">PHONE</span>
            <input
              className="mas-input"
              type="tel"
              value={profileForm.phone}
              onChange={e => onProfileField('phone', e.target.value)}
              placeholder="+91 98765 43210"
            />
          </label>
          <label className="mas-field">
            <span className="mas-label">ADDRESS</span>
            <textarea
              className="mas-input mas-textarea"
              rows={2}
              value={profileForm.address}
              onChange={e => onProfileField('address', e.target.value)}
              placeholder="Street, City, State"
            />
          </label>
          <button type="submit" className="mas-btn-primary" disabled={profileSubmitting}>
            {profileSubmitting ? 'Saving…' : 'Save'}
          </button>
        </form>
      </section>

      {/* 4. Change Password */}
      <section className="mas-card">
        <div className="mas-card-head">
          <Shield size={18} className="mas-card-icon" aria-hidden />
          <h2 className="mas-card-title">Change Password</h2>
        </div>
        <form className="mas-form" onSubmit={onUpdatePassword}>
          {(
            [
              { id: 'currentPassword', label: 'CURRENT PASSWORD', placeholder: 'Enter current password' },
              { id: 'newPassword', label: 'NEW PASSWORD', placeholder: 'Enter new password' },
              { id: 'confirmNewPassword', label: 'CONFIRM NEW PASSWORD', placeholder: 'Confirm new password' },
            ] as const
          ).map(f => (
            <label key={f.id} className="mas-field">
              <span className="mas-label">{f.label}</span>
              <div className="mas-input-wrap">
                <input
                  className="mas-input mas-input-pw"
                  type={showPw[f.id] ? 'text' : 'password'}
                  value={(passwordForm as Record<string, string>)[f.id] || ''}
                  onChange={e => onPasswordField(f.id, e.target.value)}
                  placeholder={f.placeholder}
                />
                <button type="button" className="mas-eye" onClick={() => toggle(f.id)} aria-label="Toggle visibility">
                  {showPw[f.id] ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>
          ))}
          <button type="submit" className="mas-btn-primary">
            Update Password
          </button>
        </form>
      </section>

      {/* 5. Delete Account */}
      <section className="mas-card mas-card-danger">
        <div className="mas-card-head">
          <Trash2 size={18} className="mas-card-icon-danger" aria-hidden />
          <h2 className="mas-card-title-danger">Delete Account</h2>
        </div>
        <p className="mas-danger-text">
          Permanently anonymizes your name, email, phone, and address. Sales history kept for business records is not
          tied to your login after this.
        </p>
        <form className="mas-form" onSubmit={onDeleteAccount}>
          <label className="mas-field">
            <span className="mas-label mas-label-danger">CONFIRM WITH PASSWORD</span>
            <div className="mas-input-wrap">
              <input
                className="mas-input mas-input-danger"
                type={showPw.deletePw ? 'text' : 'password'}
                value={deletePassword}
                onChange={e => onDeletePassword(e.target.value)}
                placeholder="Enter your password"
              />
              <button
                type="button"
                className="mas-eye"
                onClick={() => toggle('deletePw')}
                aria-label="Toggle visibility"
              >
                {showPw.deletePw ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </label>
          <button type="submit" className="mas-btn-danger">
            Delete Account
          </button>
        </form>
      </section>
    </div>
  );
}

const MAS_CSS = `
.mas-root {
  --mas-bg: #faf9fa;
  --mas-surface: #ffffff;
  --mas-surface-low: #f5f3f4;
  --mas-border: rgba(195,198,213,0.35);
  --mas-border-soft: rgba(195,198,213,0.18);
  --mas-text: #1b1c1d;
  --mas-text-variant: #434653;
  --mas-text-muted: #737784;
  --mas-primary: #3366cc;
  --mas-danger: #ba1a1a;
  --mas-danger-bg: #ffdad6;
  --mas-danger-border: rgba(186,26,26,0.25);
  --mas-input-bg: #f5f3f4;
  --mas-input-border: rgba(195,198,213,0.30);
  display: flex;
  flex-direction: column;
  gap: 16px;
}
html.dark .mas-root {
  --mas-bg: #121316;
  --mas-surface: #1b1d22;
  --mas-surface-low: #23262d;
  --mas-border: rgba(255,255,255,0.10);
  --mas-border-soft: rgba(255,255,255,0.08);
  --mas-text: #f2f0f1;
  --mas-text-variant: #a1a6b3;
  --mas-text-muted: #7a7f8e;
  --mas-primary: #8ab4ff;
  --mas-danger: #ffb4ab;
  --mas-danger-bg: #3a0a0a;
  --mas-danger-border: rgba(255,180,171,0.20);
  --mas-input-bg: #23262d;
  --mas-input-border: rgba(255,255,255,0.10);
}
.mas-card {
  background: var(--mas-surface);
  border: 1px solid var(--mas-border-soft);
  border-radius: 16px;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  box-shadow: 0 1px 6px rgba(0,0,0,0.04);
}
.mas-card-danger { border-color: var(--mas-danger-border); background: var(--mas-surface); }
.mas-account-card { flex-direction: row; align-items: center; gap: 14px; }
.mas-avatar {
  width: 52px; height: 52px;
  border-radius: 999px;
  background: linear-gradient(135deg, var(--mas-primary) 0%, #5a8de8 100%);
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: "Noto Serif", serif;
  font-size: 22px;
  font-weight: 700;
  flex-shrink: 0;
}
.mas-account-info { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 4px; }
.mas-account-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.mas-account-name { font-family: "Noto Serif", serif; font-size: 17px; font-weight: 700; color: var(--mas-text); }
.mas-role-badge {
  display: inline-flex;
  padding: 2px 8px;
  border-radius: 999px;
  background: #f9e37a;
  color: #211b00;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.03em;
}
html.dark .mas-role-badge { background: #534600; color: #f9e37a; }
.mas-account-email { font-size: 12px; color: var(--mas-text-variant); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mas-card-head { display: flex; align-items: center; gap: 10px; }
.mas-card-icon { color: var(--mas-primary); }
.mas-card-icon-danger { color: var(--mas-danger); }
.mas-card-title { font-family: "Noto Serif", serif; font-size: 15px; font-weight: 700; color: var(--mas-text); }
.mas-card-title-danger { color: var(--mas-danger); }
.mas-form { display: flex; flex-direction: column; gap: 14px; }
.mas-field { display: flex; flex-direction: column; gap: 6px; }
.mas-label { font-size: 10px; font-weight: 600; letter-spacing: 0.06em; color: var(--mas-text-variant); }
.mas-label-danger { color: var(--mas-danger); }
.mas-input, .mas-textarea {
  width: 100%;
  padding: 11px 14px;
  border-radius: 10px;
  background: var(--mas-input-bg);
  border: 1px solid var(--mas-input-border);
  font-size: 13px;
  color: var(--mas-text);
  outline: none;
}
.mas-textarea { resize: vertical; min-height: 60px; }
.mas-input:focus, .mas-textarea:focus { border-color: var(--mas-primary); box-shadow: 0 0 0 2px rgba(51,102,204,0.10); }
.mas-input-readonly { background: var(--mas-surface); color: var(--mas-text-variant); cursor: not-allowed; opacity: 0.7; }
.mas-input-pw { padding-right: 40px; }
.mas-input-danger { border-color: var(--mas-danger-border); }
.mas-input-danger:focus { border-color: var(--mas-danger); box-shadow: 0 0 0 2px rgba(186,26,26,0.10); }
.mas-input-wrap { position: relative; display: flex; align-items: center; }
.mas-eye {
  position: absolute;
  right: 10px;
  width: 28px; height: 28px;
  border-radius: 999px;
  background: transparent;
  border: 0;
  color: var(--mas-text-variant);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.mas-btn-primary {
  padding: 11px;
  border-radius: 10px;
  background: linear-gradient(135deg, var(--mas-primary) 0%, #5a8de8 100%);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  border: 0;
  cursor: pointer;
}
.mas-btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
.mas-btn-danger {
  padding: 11px;
  border-radius: 10px;
  background: var(--mas-danger);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  border: 0;
  cursor: pointer;
}
.mas-danger-text { font-size: 12px; color: var(--mas-text-variant); line-height: 1.5; }
`;
