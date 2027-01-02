/**
 * Mobile Settings Hub — Stitch UI redesign (settings_minimal light + dark).
 * Mobile-only: scoped CSS via html.dark, web/desktop untouched.
 */
import React from 'react';
import {
  ChevronRight,
  Building2,
  User,
  BadgeCheck,
  HardDrive,
  SlidersHorizontal,
  Users,
  HelpCircle,
  FileText,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from '../../../../../src/i18n';
import type { SettingsTabId } from '../../../../../packages/design/settings';

// Map SettingsTabId → icon for Stitch design
const TAB_ICONS: Record<string, LucideIcon> = {
  branches: Building2,
  personal: User,
  company: BadgeCheck,
  gst: FileText,
  bill: FileText,
  whatsapp: HelpCircle,
  data: HardDrive,
  preferences: SlidersHorizontal,
  guide: HelpCircle,
  users: Users,
};

export type MobileSettingsModule = {
  id: SettingsTabId;
  label: string;
  blurb: string;
  icon: LucideIcon;
  hidden?: boolean;
};

type Props = {
  userName?: string;
  userEmail?: string;
  userRole?: string;
  modules: MobileSettingsModule[];
  onOpen: (id: SettingsTabId) => void;
};

const BLURB_KEYS: Partial<Record<SettingsTabId, string>> = {
  personal: 'settings.blurbPersonal',
  company: 'settings.blurbCompany',
  gst: 'settings.blurbGst',
  bill: 'settings.blurbBill',
  data: 'settings.blurbData',
  preferences: 'settings.blurbPreferences',
  guide: 'settings.blurbGuide',
  users: 'settings.blurbUsers',
};

export function moduleBlurb(id: SettingsTabId, t: (key: string) => string, fallback = ''): string {
  const key = BLURB_KEYS[id];
  return key ? t(key) : fallback;
}

export function MobileSettingsHub({ userName, userEmail, userRole, modules, onOpen }: Props) {
  const { t } = useTranslation();
  const visible = modules.filter(m => !m.hidden);
  const initial = (userName || '?').charAt(0).toUpperCase();
  const roleLabel = (userRole || '').toUpperCase() || 'ADMIN';

  return (
    <div className="msh-root">
      <style>{MSH_CSS}</style>

      {/* Page header */}
      <section className="msh-page-head">
        <h1 className="msh-page-title">{t('settings.globalTitle') || 'Global Settings'}</h1>
        <p className="msh-page-sub">
          {t('settings.globalSubtitleMobile') ||
            t('settings.globalSubtitle') ||
            'Configure workspace identity and workflows.'}
        </p>
      </section>

      {/* Profile summary card */}
      {userName && (
        <section className="msh-profile-card">
          <div className="msh-avatar">{initial}</div>
          <div className="msh-profile-info">
            <div className="msh-profile-row">
              <h2 className="msh-profile-name">{userName}</h2>
              <span className="msh-role-badge">{roleLabel}</span>
            </div>
            <p className="msh-profile-email">{userEmail || '—'}</p>
          </div>
        </section>
      )}

      {/* Configuration modules */}
      <section className="msh-modules">
        <h3 className="msh-modules-label">{t('settings.configurationModules') || 'CONFIGURATION MODULES'}</h3>
        <div className="msh-modules-list">
          {visible.map(m => {
            const Icon = TAB_ICONS[m.id] || m.icon || ShieldCheck;
            return (
              <button key={m.id} type="button" onClick={() => onOpen(m.id)} className="msh-module-row">
                <div className="msh-module-icon">
                  <Icon size={18} aria-hidden />
                </div>
                <div className="msh-module-text">
                  <p className="msh-module-label">{m.label}</p>
                  <p className="msh-module-blurb">{m.blurb || moduleBlurb(m.id, t)}</p>
                </div>
                <ChevronRight size={18} className="msh-module-chevron" aria-hidden />
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

type SheetChromeProps = {
  title: string;
  subtitle?: string;
  onClose: () => void;
};

/** Sticky sheet header — matches Stitch branch/user detail headers */
export function MobileSettingsSheetChrome({ title, subtitle, onClose }: SheetChromeProps) {
  const { t } = useTranslation();
  return (
    <div className="msh-sheet-chrome">
      <style>{MSH_CSS}</style>
      <div className="msh-sheet-chrome-inner">
        <div className="msh-sheet-chrome-text">
          <h3 className="msh-sheet-chrome-title">{title}</h3>
          {subtitle ? <p className="msh-sheet-chrome-sub">{subtitle}</p> : null}
        </div>
        <button type="button" onClick={onClose} className="msh-sheet-chrome-close">
          {t('common.close') || 'Close'}
        </button>
      </div>
    </div>
  );
}

const MSH_CSS = `
.msh-root {
  --msh-bg: #faf9fa;
  --msh-surface: #ffffff;
  --msh-surface-low: #f5f3f4;
  --msh-surface-container: #efedee;
  --msh-border: rgba(195,198,213,0.45);
  --msh-border-light: rgba(195,198,213,0.18);
  --msh-text: #1b1c1d;
  --msh-text-variant: #434653;
  --msh-text-muted: #737784;
  --msh-outline: #9aa0b5;
  --msh-primary: #3366cc;
  --msh-primary-container: #d9e2ff;
  --msh-on-primary: #ffffff;
  --msh-tertiary-fixed: #f9e37a;
  --msh-on-tertiary-fixed: #211b00;
  --msh-font: Inter, ui-sans-serif, system-ui, sans-serif;
  display: flex;
  flex-direction: column;
  gap: 24px;
  padding: 20px 16px calc(var(--app-bottom-nav, 56px) + var(--safe-bottom, 0px) + 24px);
  background: var(--msh-bg);
  min-height: 100%;
  font-family: var(--msh-font);
}
html.dark .msh-root {
  --msh-bg: #121316;
  --msh-surface: #1b1d22;
  --msh-surface-low: #23262d;
  --msh-surface-container: #22252b;
  --msh-border: rgba(255,255,255,0.10);
  --msh-border-light: rgba(255,255,255,0.08);
  --msh-text: #f2f0f1;
  --msh-text-variant: #a1a6b3;
  --msh-text-muted: #7a7f8e;
  --msh-outline: #5a6070;
  --msh-primary: #8ab4ff;
  --msh-primary-container: #d9e2ff;
  --msh-on-primary: #001946;
  --msh-tertiary-fixed: #534600;
  --msh-on-tertiary-fixed: #f9e37a;
}

/* Page header */
.msh-page-head { display: flex; flex-direction: column; gap: 6px; }
.msh-page-title {
  font-family: "Noto Serif", serif;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--msh-text);
  line-height: 1.2;
}
.msh-page-sub {
  font-size: 13px;
  color: var(--msh-text-variant);
  line-height: 1.5;
}

/* Profile card */
.msh-profile-card {
  display: flex;
  align-items: center;
  gap: 16px;
  background: var(--msh-surface);
  border: 1px solid var(--msh-border-light);
  border-radius: 16px;
  padding: 16px;
  box-shadow: 0 4px 24px rgba(27,28,29,0.04);
}
html.dark .msh-profile-card { box-shadow: 0 4px 24px rgba(0,0,0,0.25); }
.msh-avatar {
  width: 52px; height: 52px;
  border-radius: 999px;
  background: linear-gradient(135deg, var(--msh-primary) 0%, #5a8de8 100%);
  color: var(--msh-on-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: "Noto Serif", serif;
  font-size: 22px;
  font-weight: 700;
  flex-shrink: 0;
}
.msh-profile-info { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 4px; }
.msh-profile-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.msh-profile-name {
  font-family: "Noto Serif", serif;
  font-size: 16px;
  font-weight: 700;
  color: var(--msh-text);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.msh-role-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--msh-tertiary-fixed);
  color: var(--msh-on-tertiary-fixed);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
}
.msh-profile-email {
  font-size: 13px;
  color: var(--msh-text-variant);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}

/* Modules */
.msh-modules { display: flex; flex-direction: column; gap: 10px; }
.msh-modules-label {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--msh-text-variant);
  padding: 0 4px;
}
.msh-modules-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.msh-module-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 14px;
  background: var(--msh-surface);
  border: 1px solid var(--msh-border-light);
  border-radius: 16px;
  padding: 14px 16px;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s, transform 0.1s;
}
.msh-module-row:hover { background: var(--msh-surface-low); }
.msh-module-row:active { transform: scale(0.99); }
.msh-module-icon {
  width: 38px; height: 38px;
  border-radius: 12px;
  background: var(--msh-surface-low);
  color: var(--msh-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.msh-module-text { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 2px; }
.msh-module-label { font-size: 14px; font-weight: 600; color: var(--msh-text); line-height: 1.3; }
.msh-module-blurb { font-size: 12px; color: var(--msh-text-variant); line-height: 1.4; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.msh-module-chevron { color: var(--msh-outline); flex-shrink: 0; transition: transform 0.15s, color 0.15s; }
.msh-module-row:hover .msh-module-chevron { color: var(--msh-primary); transform: translateX(2px); }

/* Sheet chrome — sticky header for detail panels */
.msh-sheet-chrome {
  --msh-bg: #faf9fa;
  --msh-surface: #ffffff;
  --msh-border: rgba(195,198,213,0.45);
  --msh-text: #1b1c1d;
  --msh-text-variant: #434653;
  position: fixed;
  inset: 0 0 auto 0;
  z-index: 45;
  background: rgba(255,255,255,0.92);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--msh-border);
  padding: max(12px, env(safe-area-inset-top)) 12px 8px;
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
}
html.dark .msh-sheet-chrome {
  --msh-bg: #121316;
  --msh-surface: #1b1d22;
  --msh-border: rgba(255,255,255,0.10);
  --msh-text: #f2f0f1;
  --msh-text-variant: #a1a6b3;
  background: rgba(27,29,34,0.92);
}
.msh-sheet-chrome-inner { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.msh-sheet-chrome-text { min-width: 0; }
.msh-sheet-chrome-title { font-size: 16px; font-weight: 700; color: var(--msh-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.msh-sheet-chrome-sub { font-size: 11px; color: var(--msh-text-variant); margin-top: 2px; }
.msh-sheet-chrome-close {
  flex-shrink: 0;
  height: 32px;
  padding: 0 14px;
  border-radius: 999px;
  background: var(--msh-surface-low, #f5f3f4);
  color: var(--msh-text);
  font-size: 12px;
  font-weight: 600;
  border: 1px solid var(--msh-border);
  cursor: pointer;
}
html.dark .msh-sheet-chrome-close { background: rgba(255,255,255,0.08); }
`;
