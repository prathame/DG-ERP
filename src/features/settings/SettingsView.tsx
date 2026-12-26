import { WebSettingsNavigation } from '../../../apps/web/features/settings/WebSettingsNavigation';
import type { SettingsTab, SettingsTabId } from '../../../packages/design/settings';
import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  LogIn,
  UserPlus,
  User,
  Phone,
  MapPin,
  Building2,
  UserCog,
  Shield,
  Download,
  HardDrive,
  Bug,
  MessageCircle,
  FileText,
  Settings,
  Upload,
  Palette,
  Eye,
  FileCheck,
  ChevronDown,
  Trash2,
  Bell,
  Type,
  BookOpen,
  Mail,
} from 'lucide-react';
import { cn, openPrintWindow, printBillInWindow, PRINT_POPUP_BLOCKED } from '../../lib/utils';
import { api, fetchApi } from '../../api';
import { PasswordInput } from '../../components/ui/PasswordInput';
import type { Vendor, BillSettings } from '../../types';
import { BILL_UNIT_PRESETS, DEFAULT_BILL_UNITS, normalizeBillUnits } from '../../../shared/billUnits';
import { useTranslation, LANGUAGES } from '../../i18n';
import { useToast, LoadingSpinner, PercentProgressBar } from '../../components/ui';
import { session } from '../../lib/session';
import { patchSessionEinvoiceFlags } from '../../lib/gstEinvoiceEnabled';
import { normalizeEinvoiceMode } from '../../../shared/gstEinvoiceMode';
import { generateSalesInvoiceHtml } from '../../lib/billTemplates';
import { useConfirm } from '../../hooks/useConfirm';
import { isServiceMobileMode } from '../../platforms/service-mobile/mode';
import { isServicePhoneUx, isServiceProductUx } from '../../platforms/service-cloud/mode';
import { isGstBillingEnabled, isServicePhoneBillUx } from '../../lib/billSettingsFlags';
import { bugReportFeedbackMessage, shareBugReport } from '../../lib/bugReport';
import { reportActionBlocked, reportActionFailed } from '../../lib/reportActionFailure';
import { isNativeCapacitor, saveDhandhoFile } from '../../lib/dhandhoFiles';
import { isMobileAppShell, isElectronAppShell, offersBugReportShare } from '../../lib/mobileAppShell';
import {
  canChangeDesktopMode,
  desktopModeLabel,
  requestChangeDesktopMode,
} from '../../platforms/desktop/changeDesktopMode';
import {
  exportLocalBackupNow,
  restoreFromLocalBackupFile,
  restoreProgress,
  type RestoreProgress,
} from '../../platforms/service-mobile';
import { getTabVisiblePref, setTabVisiblePref } from '../../lib/tabVisibilityPrefs';
import { NAV_POSITIONS, getNavPositionPref, setNavPositionPref } from '../../lib/navPositionPref';
import { UserGuidePanel } from './UserGuidePanel';
import { IndianVoiceSelect } from './IndianVoiceSelect';
import { WhatsAppWebPanel } from './WhatsAppWebPanel';
import { EmailSettingsPanel } from './EmailSettingsPanel';
import { useEscapeKey } from '../../lib/useEscapeKey';
import { fillMissingTabPresetKeys, getToggleableNavTabs, isPermissionModuleRelevant } from '../../../shared/tabPresets';
import { getBusinessConfig } from '../../lib/businessTypeConfig';
import { isDesktopGlassUi } from '../../lib/desktopGlass';
import {
  DESKTOP_FONT_DENSITIES,
  DESKTOP_FONT_FAMILIES,
  getDesktopFontDensity,
  getDesktopFontFamily,
  setDesktopFontDensity,
  setDesktopFontFamily,
  type DesktopFontDensityId,
  type DesktopFontFamilyId,
} from '../../lib/desktopFontPrefs';
import {
  DEFAULT_REMINDER_SETTINGS,
  cadenceSelectValue,
  resolveCadenceDays,
  type CompanyReminderSettings,
} from '../../lib/paymentReminders';
import { DesktopSettingsTabNav } from '../../../apps/desktop/src/features/settings/DesktopSettingsPanel';
import {
  MobileSettingsHub,
  MobileSettingsSheetChrome,
  moduleBlurb,
} from '../../../apps/mobile/src/features/settings/MobileSettingsHub';
import { GstApiGuidePanel } from './GstApiGuidePanel';
import { GstComplianceRulesPanel } from '../../components/gst/GstComplianceRulesPanel';
import { BarcodeLabelTemplatesSection } from './barcodeLabels/BarcodeLabelTemplatesSection';

function backupApiHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    Authorization: `Bearer ${session.getToken()}`,
    'X-Tenant-ID': session.getTenantId() || '',
    'x-dg-client': 'web',
    ...extra,
  };
}

async function backupApiErrorMessage(r: Response, fallback: string): Promise<string> {
  try {
    const j = (await r.json()) as { error?: string };
    return j.error?.trim() || fallback;
  } catch {
    return fallback;
  }
}

const ADMIN_ROLES = ['Admin', 'Super Admin'];
const serviceMobile = isServiceMobileMode();
const mobileApp = isMobileAppShell();
// Service phone (offline + online Cap) stays on the Emergent flat shell — never glass.
const servicePhoneSettingsUx = isServicePhoneUx(getBusinessConfig().type);
const serviceProductSettingsUx = isServiceProductUx(getBusinessConfig().type);
const showBugReport = offersBugReportShare();
const showDesktopModeSwitch = canChangeDesktopMode();

/** Soft-deleted (anonymized) rows — hide from Settings Users even if API lags. */
function isSoftDeletedUser(u: { email?: string | null; name?: string | null }): boolean {
  const email = (u.email || '').toLowerCase();
  return email.startsWith('deleted-') && email.endsWith('@invalid.local');
}

function settingsGlass(): boolean {
  return isDesktopGlassUi(getBusinessConfig().type);
}

function settingsPanel(extra = ''): string {
  return cn(
    settingsGlass()
      ? // Inside the desktop tab sheet — flat blocks, not nested glass cards
        'rounded-xl overflow-hidden border border-[var(--dg-card-border)]'
      : mobileApp && !servicePhoneSettingsUx
        ? 'dg-m-glass-card rounded-2xl overflow-hidden'
        : 'bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden',
    extra,
  );
}

function settingsPanelHead(extra = '', compact = false): string {
  const pad = compact ? 'px-4 py-3 sm:px-6 sm:py-4' : 'px-6 py-4';
  return cn(
    pad,
    settingsGlass()
      ? 'bg-[var(--dg-input)]/60 border-b border-[var(--dg-card-border)]'
      : mobileApp && !servicePhoneSettingsUx
        ? 'bg-[var(--dg-input)] border-b border-[var(--dg-card-border)]'
        : 'bg-gray-50 border-b border-gray-100',
    extra,
  );
}

function settingsPrimaryBtn(extra = ''): string {
  return cn(
    settingsGlass()
      ? 'px-6 py-2.5 dg-bg-primary rounded-xl font-bold hover:opacity-90 disabled:opacity-60 transition-colors'
      : 'px-6 py-2.5 bg-brand hover:bg-brand-dark text-white rounded-xl font-bold transition-colors disabled:opacity-60',
    extra,
  );
}

function billDefaults(): BillSettings {
  const phoneBill = isServicePhoneBillUx();
  return {
    logoBase64: null,
    backgroundBase64: null,
    primaryColor: '#F27D26',
    tagline: null,
    invoicePrefix: null,
    challanPrefix: null,
    bankAccountName: null,
    bankAccountNumber: null,
    bankName: null,
    bankBranch: null,
    bankIfsc: null,
    bankUpiId: null,
    termsAndConditions: null,
    signatoryName: null,
    signatoryDesignation: null,
    signatureBase64: null,
    showRewards: true,
    showBarcode: true,
    showWarranty: true,
    /** Service phone UX: GST off by default; manufacturer cloud keeps historical on. */
    showGst: !phoneBill,
    showHsnSac: !phoneBill,
    footerText: 'Powered by Dhandho Management',
    invoiceTemplateStyle: 'modern',
    hospChargeGst: false,
    hospPricesIncludeGst: true,
    fssaiLicense: null,
    billUnits: [...DEFAULT_BILL_UNITS],
  };
}

function normalizeInvoiceTemplateStyle(v: unknown): BillSettings['invoiceTemplateStyle'] {
  return v === 'classic' || v === 'minimal' || v === 'modern' ? v : 'modern';
}

// ── GST API Settings — E-Invoice (IRN) + E-Way Bill ──────────────────────────
function GstApiSection() {
  const { toast } = useToast();
  const [form, setForm] = useState({
    mode: 'mock',
    gstin: '',
    username: '',
    password: '',
    clientId: '',
    clientSecret: '',
    sellerPin: '',
    einvoiceEnabled: false,
    einvoiceMode: 'portal' as 'portal' | 'api',
    ewbWithEinvoice: false,
  });
  const [eligibility, setEligibility] = useState<{
    enabled: boolean;
    status: string;
    message: string;
  } | null>(null);
  const [checkingEligibility, setCheckingEligibility] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showSecrets, setShowSecrets] = useState(false);

  useEffect(() => {
    api.gst
      .getSettings()
      .then(s =>
        setForm(f => ({
          ...f,
          mode: s.mode || 'mock',
          gstin: s.gstin || '',
          username: s.username || '',
          clientId: s.clientId || '',
          sellerPin: s.sellerPin || '',
          einvoiceEnabled: !!s.einvoiceEnabled,
          einvoiceMode: normalizeEinvoiceMode(s.einvoiceMode),
          ewbWithEinvoice: !!s.ewbWithEinvoice,
        })),
      )
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleCheckEligibility = async () => {
    setCheckingEligibility(true);
    try {
      let gstin = form.gstin.trim();
      if (!gstin) {
        const saved = await api.gst.getSettings();
        gstin = (saved.gstin || '').trim();
      }
      if (!gstin) {
        toast('Enter Seller GSTIN above (or set company GSTIN under Tax Compliance), then Save.', 'error');
        return;
      }
      const r = await api.gst.checkEligibility(gstin);
      setEligibility({ enabled: r.enabled, status: r.status, message: r.message });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Eligibility check failed', 'error');
    } finally {
      setCheckingEligibility(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.gst.saveSettings({ ...form, einvoiceMode: normalizeEinvoiceMode(form.einvoiceMode) });
      patchSessionEinvoiceFlags({ ...form, einvoiceMode: normalizeEinvoiceMode(form.einvoiceMode) });
      toast('GST API settings saved', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const MODE_OPTIONS = [
    { value: 'mock', label: 'Mock (Dev)', desc: 'Instant fake IRNs — no credentials needed. Use during development.' },
    {
      value: 'sandbox',
      label: 'Sandbox (NIC)',
      desc: 'NIC sandbox. Use test credentials from einv-apisandbox.nic.in.',
    },
    {
      value: 'production',
      label: 'Production (Live)',
      desc: 'Real IRNs filed with government. Use your actual NIC portal credentials.',
    },
  ];

  const modeColor =
    form.mode === 'production'
      ? 'text-red-600 bg-red-50 border-red-200'
      : form.mode === 'sandbox'
        ? 'text-amber-600 bg-amber-50 border-amber-200'
        : 'text-gray-600 bg-gray-50 border-gray-200';

  if (loading) return null;

  return (
    <div className={settingsPanel()}>
      <div className={settingsPanelHead('flex items-center justify-between')}>
        <h3 className="font-bold text-lg flex items-center gap-2">
          <FileCheck size={20} /> GST API — E-Invoice &amp; E-Way Bill
        </h3>
        <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${modeColor}`}>
          {MODE_OPTIONS.find(m => m.value === form.mode)?.label}
        </span>
      </div>
      <div className="p-6 space-y-5">
        <GstApiGuidePanel />
        <GstComplianceRulesPanel />

        {/* Master toggle — enable / disable E-Invoice & EWB for this tenant */}
        <div className="rounded-xl border border-gray-200 p-4 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold text-sm">Enable E-Invoice &amp; E-Way Bill</p>
              <p className="text-xs text-gray-400 mt-0.5">
                Shows IRN and EWB buttons on invoices and distribution. Required for businesses with turnover &gt; ₹5
                Cr.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.einvoiceEnabled}
              onClick={() => setForm(f => ({ ...f, einvoiceEnabled: !f.einvoiceEnabled }))}
              className={cn(
                'dg-compact relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors',
                form.einvoiceEnabled ? 'bg-brand' : 'bg-gray-300',
              )}
            >
              <span
                aria-hidden
                className={cn(
                  'pointer-events-none block h-6 w-6 rounded-full shadow-md transition-transform',
                  form.einvoiceEnabled ? 'translate-x-5' : 'translate-x-0',
                )}
                style={{ backgroundColor: '#FFFFFF' }}
              />
            </button>
          </div>
          {form.einvoiceEnabled && (
            <div className="space-y-3">
              <div>
                <p className="text-xs font-bold text-gray-400 uppercase mb-2">Generation Mode</p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      [
                        'portal',
                        'Manual (Portal)',
                        'Download JSON → upload on government portal → import IRN/EWB back',
                      ],
                      [
                        'api',
                        'Automatic (API)',
                        'Generate via NIC API — button per bill or auto IRN when invoice is Sent',
                      ],
                    ] as const
                  ).map(([v, label, desc]) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setForm(f => ({ ...f, einvoiceMode: v }))}
                      className={cn(
                        'text-left p-3 rounded-xl border text-sm transition-colors',
                        form.einvoiceMode === v
                          ? 'border-brand bg-orange-50 text-brand font-semibold'
                          : 'border-gray-200 text-gray-600 hover:border-gray-300',
                      )}
                    >
                      <p className="font-semibold">{label}</p>
                      <p className="text-xs mt-0.5 font-normal text-gray-500">{desc}</p>
                    </button>
                  ))}
                </div>
              </div>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.ewbWithEinvoice}
                  onChange={e => setForm(f => ({ ...f, ewbWithEinvoice: e.target.checked }))}
                  className="mt-1"
                />
                <span>
                  <span className="text-sm font-semibold text-gray-800">Generate E-Way Bill with E-Invoice</span>
                  <span className="block text-xs text-gray-500 mt-0.5">
                    Shows a combined action when goods move with the invoice (Miracle-style E-Inv + EWB).
                  </span>
                </span>
              </label>
            </div>
          )}
        </div>

        <p className="text-sm text-gray-500">
          Connect to NIC's IRP portal to generate E-Invoice IRNs and E-Way Bills directly from distribution challans. No
          credentials needed in <strong>Mock</strong> mode — switch to <strong>Sandbox</strong> once you receive NIC
          test credentials.
        </p>

        {/* Mode dropdown */}
        <div>
          <label className="text-xs font-bold text-gray-400 uppercase block mb-1">API Mode</label>
          <div className="relative">
            <select
              value={form.mode}
              onChange={e => setForm({ ...form, mode: e.target.value })}
              className="w-full px-4 py-2.5 border border-gray-200 rounded-xl appearance-none focus:ring-2 focus:ring-brand bg-white pr-10"
            >
              {MODE_OPTIONS.map(o => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <ChevronDown
              size={16}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
            />
          </div>
          <p className="text-xs text-gray-400 mt-1">{MODE_OPTIONS.find(m => m.value === form.mode)?.desc}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Seller GSTIN</label>
            <div className="flex gap-2">
              <input
                value={form.gstin}
                onChange={e => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                className="flex-1 px-4 py-2.5 border border-gray-200 rounded-xl font-mono focus:ring-2 focus:ring-brand"
                placeholder="24AAAPZ9999G1ZI"
                maxLength={15}
              />
              <button
                type="button"
                onClick={() => void handleCheckEligibility()}
                disabled={checkingEligibility}
                className="shrink-0 px-3 py-2 text-xs font-bold border border-gray-200 rounded-xl hover:bg-gray-50 disabled:opacity-50"
              >
                {checkingEligibility ? 'Checking…' : 'Check e-invoice'}
              </button>
            </div>
          </div>
          <div>
            <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Dispatch PIN (seller)</label>
            <input
              value={form.sellerPin}
              onChange={e => setForm({ ...form, sellerPin: e.target.value.replace(/\D/g, '').slice(0, 6) })}
              className="w-full px-4 py-2.5 border border-gray-200 rounded-xl font-mono focus:ring-2 focus:ring-brand"
              placeholder="380001"
              maxLength={6}
            />
            <p className="text-[11px] text-gray-400 mt-1">
              Used for E-Way distance and NIC payloads when address has no pincode.
            </p>
          </div>
        </div>

        {/* NIC credentials — dimmed in mock mode */}
        <div
          className={`space-y-4 transition-opacity ${form.mode === 'mock' ? 'opacity-40 pointer-events-none' : 'opacity-100'}`}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-gray-400 uppercase block mb-1">NIC Username</label>
              <input
                value={form.username}
                onChange={e => setForm({ ...form, username: e.target.value })}
                className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand"
                placeholder="From NIC portal"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Client ID</label>
              <input
                value={form.clientId}
                onChange={e => setForm({ ...form, clientId: e.target.value })}
                className="w-full px-4 py-2.5 border border-gray-200 rounded-xl font-mono focus:ring-2 focus:ring-brand"
                placeholder="l7xx..."
              />
            </div>
            <div>
              <label className="text-xs font-bold text-gray-400 uppercase block mb-1">
                Password{' '}
                <button
                  type="button"
                  onClick={() => setShowSecrets(!showSecrets)}
                  className="text-brand hover:underline normal-case font-normal"
                >
                  {showSecrets ? 'hide' : 'show'}
                </button>
              </label>
              <input
                type={showSecrets ? 'text' : 'password'}
                value={form.password}
                onChange={e => setForm({ ...form, password: e.target.value })}
                className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand"
                placeholder="Leave blank to keep existing"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Client Secret</label>
              <input
                type={showSecrets ? 'text' : 'password'}
                value={form.clientSecret}
                onChange={e => setForm({ ...form, clientSecret: e.target.value })}
                className="w-full px-4 py-2.5 border border-gray-200 rounded-xl font-mono focus:ring-2 focus:ring-brand"
                placeholder="Leave blank to keep existing"
              />
            </div>
          </div>

          {form.mode === 'sandbox' && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
              <strong>Sandbox setup:</strong> Register at{' '}
              <a
                href="https://einv-apisandbox.nic.in"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-medium"
              >
                einv-apisandbox.nic.in
              </a>{' '}
              with your PAN → get Client ID + Secret → enter above. Approval takes ~7 days. Default sandbox OTP:{' '}
              <code className="font-mono bg-amber-100 px-1 rounded">575757</code>
            </div>
          )}
          {form.mode === 'production' && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-800">
              <strong>Production mode:</strong> IRNs generated here are filed with the government. Ensure credentials
              are correct before saving.
            </div>
          )}
        </div>

        {eligibility ? (
          <div
            className={cn(
              'rounded-xl border px-4 py-3 text-sm',
              eligibility.enabled
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-amber-200 bg-amber-50 text-amber-900',
            )}
          >
            <p className="font-semibold">{eligibility.enabled ? 'E-Invoice enabled' : 'Eligibility check'}</p>
            <p className="text-xs mt-1">{eligibility.message}</p>
          </div>
        ) : null}

        <button type="button" onClick={handleSave} disabled={saving} className={settingsPrimaryBtn()}>
          {saving ? 'Saving…' : 'Save GST API Settings'}
        </button>
      </div>
    </div>
  );
}

// ── AI Settings — Gemini API key for bill scanning ───────────────────────────
function AiSettingsSection() {
  const { toast } = useToast();
  const [key, setKey] = useState('');
  const [masked, setMasked] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; error?: string } | null>(null);

  useEffect(() => {
    fetchApi<{ geminiApiKey: string | null }>('/settings/ai')
      .then(d => {
        setMasked(d.geminiApiKey);
      })
      .catch(() => {});
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      await fetchApi('/settings/ai', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ geminiApiKey: key }),
      });
      setMasked(key ? '••••' + key.slice(-4) : null);
      setKey('');
      setTestResult(null);
      toast('AI settings saved', 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const testConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetchApi<{ ok: boolean; error?: string }>('/settings/ai/test', { method: 'POST' });
      setTestResult(res);
      toast(res.ok ? 'Connected to Gemini AI' : res.error || 'Connection failed', res.ok ? 'success' : 'error');
    } catch (err) {
      setTestResult({ ok: false, error: (err as Error).message });
      toast((err as Error).message, 'error');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className={settingsPanel()}>
      <div className={settingsPanelHead()}>
        <h3 className="font-bold text-lg">AI — Bill Scanning &amp; Product Recognition</h3>
      </div>
      <div className="p-4 sm:p-6 space-y-4">
        <p className="text-sm text-gray-600">
          Scan supplier bills and product photos with AI. Without a key, offline OCR (Tesseract) is used as fallback for
          bill scanning.
        </p>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Gemini API Key</label>
          <input
            type="password"
            value={key}
            onChange={e => {
              setKey(e.target.value);
              setTestResult(null);
            }}
            placeholder={masked || 'Paste your Gemini API key'}
            className="w-full max-w-md rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
          />
          <p className="text-xs text-gray-500 mt-1">
            Free key from Google AI Studio. Enables bill scanning + product photo auto-fill.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={save}
            disabled={saving || !key.trim()}
            className="px-4 py-2 bg-brand text-white rounded-lg text-sm font-medium disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
          {masked && (
            <button
              type="button"
              onClick={testConnection}
              disabled={testing}
              className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
            >
              {testing ? 'Testing…' : 'Test Connection'}
            </button>
          )}
          {testResult && (
            <span className={`text-sm font-medium ${testResult.ok ? 'text-green-600' : 'text-red-500'}`}>
              {testResult.ok ? 'Connected' : testResult.error}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function BillCustomizationSection() {
  const { toast } = useToast();
  const { t: st } = useTranslation();
  const phoneBillUx = isServicePhoneBillUx();
  const isHospitality = getBusinessConfig().features.hospitality;
  const [form, setForm] = useState<BillSettings>(() => billDefaults());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banks, setBanks] = useState<
    { id: string; name: string; accountNumber?: string; bankName?: string; branch?: string; ifscCode?: string }[]
  >([]);
  const [unitDraft, setUnitDraft] = useState('');

  useEffect(() => {
    api.settings
      .getBillSettings()
      .then(s => {
        // Migrate legacy Invoices toolbar localStorage key into bill settings.
        const legacy = localStorage.getItem('dg_inv_style');
        const style = normalizeInvoiceTemplateStyle(s?.invoiceTemplateStyle ?? legacy);
        const gstOn = isGstBillingEnabled(s);
        setForm({
          ...billDefaults(),
          ...s,
          showGst: gstOn,
          showHsnSac: gstOn,
          invoiceTemplateStyle: style,
          hospPricesIncludeGst: s?.hospPricesIncludeGst !== false,
          hospChargeGst: s?.hospChargeGst === true,
          fssaiLicense: s?.fssaiLicense ?? null,
          billUnits: normalizeBillUnits(s?.billUnits),
        });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    api.banks
      .list()
      .then(setBanks)
      .catch(() => {});
  }, []);

  const handleFile = (field: 'logoBase64' | 'signatureBase64') => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 500 * 1024) {
      toast('Image must be under 500KB', 'error');
      return;
    }
    if (!file.type.startsWith('image/')) {
      toast('Please select an image file', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setForm(p => ({ ...p, [field]: reader.result as string }));
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    if (form.primaryColor && !/^#[0-9a-fA-F]{6}$/.test(form.primaryColor)) {
      reportActionBlocked('bill.save', 'Invalid color format');
      toast('Invalid color format', 'error');
      return;
    }
    setSaving(true);
    try {
      const gstOn = !!form.showGst;
      const payload = {
        ...form,
        showGst: gstOn,
        showHsnSac: gstOn,
        invoiceTemplateStyle: normalizeInvoiceTemplateStyle(form.invoiceTemplateStyle),
        billUnits: normalizeBillUnits(form.billUnits),
      };
      const saved = await api.settings.updateBillSettings(payload);
      const style = normalizeInvoiceTemplateStyle(saved?.invoiceTemplateStyle ?? payload.invoiceTemplateStyle);
      setForm({
        ...billDefaults(),
        ...saved,
        invoiceTemplateStyle: style,
        billUnits: normalizeBillUnits(saved?.billUnits ?? payload.billUnits),
      });
      localStorage.setItem('dg_inv_style', style);
      toast('Bill settings saved', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save', 'error');
      void reportActionFailed('bill.save', err);
    } finally {
      setSaving(false);
    }
  };

  const handlePreview = () => {
    const sampleBill = {
      id: 'SAMPLE-001',
      barcode: 'ABC12345',
      productName: 'Sample Product',
      productDescription: 'Product description',
      hsnCode: '8413',
      warrantyMonths: 12,
      salePrice: 10000,
      gstRate: 18,
      customerName: 'John Doe',
      customerPhone: '9876543210',
      customerEmail: 'john@example.com',
      purchaseDate: new Date().toISOString().split('T')[0],
      rewardPointsEarned: 50,
      company: {
        name: (() => {
          try {
            return (session.getUser() || {}).companyName || 'Your Company';
          } catch {
            return 'Your Company';
          }
        })(),
        phone: '9999999999',
        address: '123 Main St, City',
        gstNumber: '27AABCU9603R1ZM',
      },
      vendor: { name: 'Sample Vendor', phone: '8888888888', address: '456 Vendor St' },
      warranty: { status: 'Active', activationDate: new Date().toISOString().split('T')[0], expiryDate: '2027-06-25' },
      billSettings: form,
    };
    const html = generateSalesInvoiceHtml(sampleBill as never);
    const win = openPrintWindow('Preparing preview…');
    if (!win) {
      toast(PRINT_POPUP_BLOCKED, 'error');
      return;
    }
    printBillInWindow(win, html, 'Bill Preview', { autoPrint: false });
  };

  const toggleField = (field: 'showRewards' | 'showBarcode' | 'showWarranty' | 'showGst') => (
    <button
      type="button"
      onClick={() =>
        setForm(p => {
          const next = !p[field];
          // GST toggle also drives legacy showHsnSac (HSN clubbed into GST)
          if (field === 'showGst') return { ...p, showGst: next, showHsnSac: next };
          return { ...p, [field]: next };
        })
      }
      className={cn(
        'relative inline-flex h-7 w-12 shrink-0 rounded-full border-2 border-transparent transition-colors',
        form[field] ? 'bg-green-500' : 'bg-gray-300',
      )}
    >
      <span
        className={cn(
          'pointer-events-none inline-block h-6 w-6 rounded-full bg-white shadow-md transform transition-transform',
          form[field] ? 'translate-x-5' : 'translate-x-0',
        )}
      />
    </button>
  );

  if (loading)
    return (
      <div className={cn(settingsPanel(), 'p-8 text-center')}>
        <LoadingSpinner />
      </div>
    );

  return (
    <div className={settingsPanel()}>
      <div className={settingsPanelHead('flex items-center justify-between')}>
        <h3 className="font-bold text-lg flex items-center gap-2">
          <FileText size={20} /> {st('settings.billCustomization')}
        </h3>
        <button
          type="button"
          onClick={handlePreview}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-brand border border-brand rounded-lg hover:bg-brand/5"
        >
          <Eye size={14} /> {st('settings.preview')}
        </button>
      </div>
      <div className="p-6 space-y-6">
        {/* Branding */}
        <div>
          <p className="text-xs font-bold text-gray-400 uppercase mb-3">{st('settings.brandingSection')}</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-bold text-gray-500 block mb-1">{st('settings.companyLogo')}</label>
              <div className="flex items-center gap-3">
                {form.logoBase64 ? (
                  <img
                    src={form.logoBase64}
                    alt="Logo"
                    className="w-14 h-14 rounded-lg object-contain border border-gray-200"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-lg bg-gray-100 flex items-center justify-center text-gray-400">
                    <Upload size={20} />
                  </div>
                )}
                <div className="flex flex-col gap-1">
                  <label className="px-3 py-1.5 text-xs font-bold bg-gray-100 rounded-lg cursor-pointer hover:bg-gray-200 text-center">
                    Choose File
                    <input
                      id="settings-field-1"
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleFile('logoBase64')}
                    />
                  </label>
                  {form.logoBase64 && (
                    <button
                      type="button"
                      onClick={() => setForm(p => ({ ...p, logoBase64: null }))}
                      className="text-xs text-rose-500 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
              <p className="text-[10px] text-gray-400 mt-1">PNG/JPG, max 500KB</p>
            </div>
            <div>
              <label className="text-xs font-bold text-gray-500 block mb-1">{st('settings.billColor')}</label>
              <div className="flex items-center gap-2">
                <input
                  id="settings-field-2"
                  type="color"
                  value={form.primaryColor}
                  onChange={e => setForm(p => ({ ...p, primaryColor: e.target.value }))}
                  className="w-10 h-10 rounded-lg cursor-pointer border-0 p-0"
                />
                <input
                  id="settings-field-3"
                  value={form.primaryColor}
                  onChange={e => setForm(p => ({ ...p, primaryColor: e.target.value }))}
                  className="flex-1 px-3 py-2 border border-gray-200 rounded-xl text-sm font-mono focus:ring-2 focus:ring-brand"
                  maxLength={7}
                />
              </div>
            </div>
            <div>
              <label htmlFor="settings-field-4" className="text-xs font-bold text-gray-500 block mb-1">
                {st('settings.tagline')}
              </label>
              <input
                id="settings-field-4"
                value={form.tagline || ''}
                onChange={e => setForm(p => ({ ...p, tagline: e.target.value || null }))}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-brand"
                placeholder="e.g. Manufacturers of Premium Pumps"
              />
            </div>
          </div>
        </div>

        {/* Invoice Numbering + template */}
        <div>
          <p className="text-xs font-bold text-gray-400 uppercase mb-3">{st('settings.invoiceNumbering')}</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="settings-field-5" className="text-xs font-bold text-gray-500 block mb-1">
                {st('settings.invoicePrefix')}
              </label>
              <input
                id="settings-field-5"
                value={form.invoicePrefix || ''}
                onChange={e => setForm(p => ({ ...p, invoicePrefix: e.target.value || null }))}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-brand"
                placeholder="e.g. SPL-INV-"
                maxLength={20}
              />
            </div>
            {!phoneBillUx && (
              <div>
                <label htmlFor="settings-field-6" className="text-xs font-bold text-gray-500 block mb-1">
                  Challan Prefix
                </label>
                <input
                  id="settings-field-6"
                  value={form.challanPrefix || ''}
                  onChange={e => setForm(p => ({ ...p, challanPrefix: e.target.value || null }))}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-brand"
                  placeholder="e.g. SPL-CH-"
                  maxLength={20}
                />
              </div>
            )}
            <div>
              <label htmlFor="settings-invoice-template" className="text-xs font-bold text-gray-500 block mb-1">
                Invoice template
              </label>
              <select
                id="settings-invoice-template"
                value={normalizeInvoiceTemplateStyle(form.invoiceTemplateStyle)}
                onChange={e =>
                  setForm(p => ({
                    ...p,
                    invoiceTemplateStyle: normalizeInvoiceTemplateStyle(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white focus:ring-2 focus:ring-brand"
              >
                <option value="modern">Modern</option>
                <option value="classic">Classic (Tally)</option>
                <option value="minimal">Minimal</option>
              </select>
              <p className="text-[10px] text-gray-400 mt-1">Layout used when downloading or printing invoices</p>
            </div>
          </div>
        </div>

        {/* Bank Details */}
        <div>
          <p className="text-xs font-bold text-gray-400 uppercase mb-3">{st('settings.bankDetails')}</p>
          {banks.length > 0 ? (
            <div className="space-y-3">
              <select
                value={form.bankAccountNumber || ''}
                onChange={e => {
                  const b = banks.find(x => x.accountNumber === e.target.value);
                  if (b)
                    setForm(p => ({
                      ...p,
                      bankAccountName: b.name,
                      bankAccountNumber: b.accountNumber || null,
                      bankName: b.bankName || null,
                      bankBranch: b.branch || null,
                      bankIfsc: b.ifscCode || null,
                    }));
                  else
                    setForm(p => ({
                      ...p,
                      bankAccountName: null,
                      bankAccountNumber: null,
                      bankName: null,
                      bankBranch: null,
                      bankIfsc: null,
                    }));
                }}
                className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-brand bg-white"
              >
                <option value="">Select bank account for bill</option>
                {banks.map(b => (
                  <option key={b.id} value={b.accountNumber || b.id}>
                    {b.name} — {b.bankName || 'N/A'} {b.accountNumber ? `(${b.accountNumber})` : ''}
                  </option>
                ))}
              </select>
              {form.bankAccountName && (
                <div className="bg-gray-50 rounded-xl p-3 text-sm space-y-1">
                  <p>
                    <span className="text-gray-500">Account:</span> <strong>{form.bankAccountName}</strong>
                  </p>
                  {form.bankAccountNumber && (
                    <p>
                      <span className="text-gray-500">A/C No:</span>{' '}
                      <span className="font-mono">{form.bankAccountNumber}</span>
                    </p>
                  )}
                  {form.bankName && (
                    <p>
                      <span className="text-gray-500">Bank:</span> {form.bankName}
                      {form.bankBranch ? `, ${form.bankBranch}` : ''}
                    </p>
                  )}
                  {form.bankIfsc && (
                    <p>
                      <span className="text-gray-500">IFSC:</span> <span className="font-mono">{form.bankIfsc}</span>
                    </p>
                  )}
                </div>
              )}
              <div>
                <label className="text-xs font-bold text-gray-500 block mb-1">{st('settings.upiId')}</label>
                <input
                  value={form.bankUpiId || ''}
                  onChange={e => setForm(p => ({ ...p, bankUpiId: e.target.value || null }))}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-brand"
                  placeholder="company@upi"
                />
              </div>
            </div>
          ) : (
            <p className="text-sm text-gray-400">
              {isHospitality
                ? 'No banks added yet. Enable Masters in Super Admin to add bank accounts (hotel Masters shows Banks + Staff only).'
                : 'No banks added yet. Go to Dashboard → Banks to add bank accounts first.'}
            </p>
          )}
        </div>

        {/* Terms & Conditions */}
        <div>
          <p className="text-xs font-bold text-gray-400 uppercase mb-3">{st('settings.termsConditions')}</p>
          <textarea
            value={form.termsAndConditions || ''}
            onChange={e => setForm(p => ({ ...p, termsAndConditions: e.target.value || null }))}
            rows={3}
            maxLength={2000}
            className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-brand"
            placeholder="Enter terms & conditions to appear on bills..."
          />
          <p className="text-[10px] text-gray-400 mt-1">{(form.termsAndConditions || '').length}/2000</p>
        </div>

        {/* Authorized Signatory */}
        <div>
          <p className="text-xs font-bold text-gray-400 uppercase mb-3">{st('settings.authorizedSignatory')}</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="settings-field-13" className="text-xs font-bold text-gray-500 block mb-1">
                Name
              </label>
              <input
                id="settings-field-13"
                value={form.signatoryName || ''}
                onChange={e => setForm(p => ({ ...p, signatoryName: e.target.value || null }))}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-brand"
                placeholder="Mr. Rajesh Kumar"
              />
            </div>
            <div>
              <label htmlFor="settings-field-14" className="text-xs font-bold text-gray-500 block mb-1">
                {st('settings.designation')}
              </label>
              <input
                id="settings-field-14"
                value={form.signatoryDesignation || ''}
                onChange={e => setForm(p => ({ ...p, signatoryDesignation: e.target.value || null }))}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-brand"
                placeholder="Managing Director"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-gray-500 block mb-1">{st('settings.signatureImage')}</label>
              <div className="flex items-center gap-2">
                {form.signatureBase64 ? (
                  <img src={form.signatureBase64} alt="Signature" className="h-10 rounded border border-gray-200" />
                ) : (
                  <div className="h-10 w-20 rounded bg-gray-100 flex items-center justify-center text-gray-400 text-xs">
                    No image
                  </div>
                )}
                <label className="px-2 py-1 text-xs font-bold bg-gray-100 rounded cursor-pointer hover:bg-gray-200">
                  Upload{' '}
                  <input
                    id="settings-field-15"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleFile('signatureBase64')}
                  />
                </label>
                {form.signatureBase64 && (
                  <button
                    type="button"
                    onClick={() => setForm(p => ({ ...p, signatureBase64: null }))}
                    className="text-xs text-rose-500"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Sale units — Settings only; first unit is used on every bill line */}
        <div>
          <p className="text-xs font-bold text-gray-400 uppercase mb-3">{st('settings.billUnits')}</p>
          <p className="text-xs text-gray-500 mb-3">{st('settings.billUnitsDesc')}</p>
          <div className="flex flex-wrap gap-2 mb-3">
            {normalizeBillUnits(form.billUnits).map((unit, unitIdx) => (
              <span
                key={unit}
                className={cn(
                  'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-sm font-medium',
                  unitIdx === 0 ? 'bg-brand/10 text-brand ring-1 ring-brand/30' : 'bg-gray-100 text-gray-800',
                )}
              >
                <button
                  type="button"
                  onClick={() =>
                    setForm(p => {
                      const list = normalizeBillUnits(p.billUnits);
                      if (list[0] === unit) return p;
                      return { ...p, billUnits: [unit, ...list.filter(u => u !== unit)] };
                    })
                  }
                  className="inline-flex items-center gap-1.5"
                  title={st('settings.billUnitsDesc')}
                >
                  {unit}
                  {unitIdx === 0 ? (
                    <span className="text-[10px] font-bold uppercase tracking-wide opacity-80">
                      {st('settings.billUnitsOnBills')}
                    </span>
                  ) : null}
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${unit}`}
                  onClick={() =>
                    setForm(p => {
                      const next = normalizeBillUnits(p.billUnits).filter(u => u !== unit);
                      return { ...p, billUnits: next.length ? next : [...DEFAULT_BILL_UNITS] };
                    })
                  }
                  className="text-gray-400 hover:text-rose-500 text-xs font-bold leading-none"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 mb-2">
            {BILL_UNIT_PRESETS.filter(
              u => !normalizeBillUnits(form.billUnits).some(x => x.toLowerCase() === u.toLowerCase()),
            ).map(preset => (
              <button
                key={preset}
                type="button"
                onClick={() =>
                  setForm(p => ({
                    ...p,
                    billUnits: normalizeBillUnits([...(p.billUnits || []), preset]),
                  }))
                }
                className="px-2 py-1 text-xs font-bold border border-dashed border-gray-300 rounded-lg text-gray-600 hover:border-brand hover:text-brand"
              >
                + {preset}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              value={unitDraft}
              onChange={e => setUnitDraft(e.target.value)}
              onKeyDown={e => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                const label = unitDraft.trim();
                if (!label) return;
                setForm(p => ({
                  ...p,
                  billUnits: normalizeBillUnits([...(p.billUnits || []), label]),
                }));
                setUnitDraft('');
              }}
              className="flex-1 px-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-brand"
              placeholder={st('settings.billUnitsPlaceholder')}
              maxLength={24}
            />
            <button
              type="button"
              onClick={() => {
                const label = unitDraft.trim();
                if (!label) return;
                setForm(p => ({
                  ...p,
                  billUnits: normalizeBillUnits([...(p.billUnits || []), label]),
                }));
                setUnitDraft('');
              }}
              className="px-3 py-2 text-sm font-bold bg-gray-100 rounded-xl hover:bg-gray-200"
            >
              {st('settings.addUnit')}
            </button>
          </div>
        </div>

        {/* Bill Section Toggles — GST (includes HSN) for all; barcode/warranty/rewards cloud only */}
        <div>
          <p className="text-xs font-bold text-gray-400 uppercase mb-3">{st('settings.billSections')}</p>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-sm">GST</p>
                <p className="text-xs text-gray-500">
                  GST on new invoices and quotations (tax %, HSN/SAC, Tax Invoice). Each document keeps its own
                  GST/non-GST mode when printed — changing this later does not rewrite old bills.
                </p>
              </div>
              {toggleField('showGst')}
            </div>
            {isHospitality && (
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-sm">Charge GST on restaurant bills</p>
                    <p className="text-xs text-gray-500">
                      Off by default for simple guest bills (no CGST/SGST). Turn on to print tax on thermal receipts.
                      Separate from invoice GST above.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={form.hospChargeGst === true}
                    onClick={() => setForm(p => ({ ...p, hospChargeGst: !p.hospChargeGst }))}
                    className={cn(
                      'relative inline-flex h-7 w-12 shrink-0 rounded-full border-2 border-transparent transition-colors',
                      form.hospChargeGst === true ? 'bg-green-500' : 'bg-gray-300',
                    )}
                  >
                    <span
                      className={cn(
                        'pointer-events-none inline-block h-6 w-6 rounded-full bg-white shadow-md transform transition-transform',
                        form.hospChargeGst === true ? 'translate-x-5' : 'translate-x-0',
                      )}
                    />
                  </button>
                </div>
                {form.hospChargeGst === true && (
                  <div>
                    <p className="font-medium text-sm mb-1">Restaurant menu prices</p>
                    <p className="text-xs text-gray-500 mb-2">
                      Tax-inclusive (common in India): menu rates already include GST — the guest bill breaks out
                      taxable value + CGST/SGST without adding tax again. Tax-exclusive: GST is added on the subtotal.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setForm(p => ({ ...p, hospPricesIncludeGst: true }))}
                        className={cn(
                          'px-3 py-2 rounded-lg text-sm font-bold border transition-colors',
                          form.hospPricesIncludeGst !== false
                            ? 'bg-brand text-white border-brand'
                            : 'bg-white border-gray-200 text-gray-600 hover:border-brand',
                        )}
                      >
                        Tax-inclusive
                      </button>
                      <button
                        type="button"
                        onClick={() => setForm(p => ({ ...p, hospPricesIncludeGst: false }))}
                        className={cn(
                          'px-3 py-2 rounded-lg text-sm font-bold border transition-colors',
                          form.hospPricesIncludeGst === false
                            ? 'bg-brand text-white border-brand'
                            : 'bg-white border-gray-200 text-gray-600 hover:border-brand',
                        )}
                      >
                        Tax-exclusive
                      </button>
                    </div>
                  </div>
                )}
                <div>
                  <label className="font-medium text-sm block mb-1">FSSAI license (guest bill)</label>
                  <p className="text-xs text-gray-500 mb-2">
                    Printed on thermal guest bills when set. Leave blank to hide.
                  </p>
                  <input
                    value={form.fssaiLicense ?? ''}
                    onChange={e => setForm(p => ({ ...p, fssaiLicense: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm font-mono focus:ring-2 focus:ring-brand"
                    placeholder="e.g. 12345678901234"
                    maxLength={64}
                  />
                </div>
              </>
            )}
            {!phoneBillUx && (
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-sm">{st('settings.showBarcode')}</p>
                    <p className="text-xs text-gray-500">Display barcode column on bills</p>
                  </div>
                  {toggleField('showBarcode')}
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-sm">{st('settings.showWarranty')}</p>
                    <p className="text-xs text-gray-500">Display warranty info on sales invoice</p>
                  </div>
                  {toggleField('showWarranty')}
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-sm">{st('settings.showRewards')}</p>
                    <p className="text-xs text-gray-500">Display reward points earned on invoice</p>
                  </div>
                  {toggleField('showRewards')}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Footer */}
        <div>
          <p className="text-xs font-bold text-gray-400 uppercase mb-3">{st('settings.footerText')}</p>
          <input
            id="settings-field-16"
            value={form.footerText}
            onChange={e => setForm(p => ({ ...p, footerText: e.target.value }))}
            className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-brand"
            placeholder="Powered by Dhandho Management"
          />
        </div>

        <button type="button" onClick={handleSave} disabled={saving} className={settingsPrimaryBtn()}>
          {saving ? st('settings.saving') : st('settings.saveBillSettings')}
        </button>
      </div>
    </div>
  );
}

const PERMISSION_LABELS: { id: string; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'sales', label: 'Sales Entry' },
  { id: 'distribution', label: 'Distribution' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'purchases', label: 'Purchases' },
  { id: 'quotations', label: 'Quotes & Orders' },
  { id: 'finance', label: 'Finance' },
  { id: 'accounts', label: 'Accounts' },
  { id: 'warranty', label: 'Warranty' },
  { id: 'replacements', label: 'Replacements' },
  { id: 'rewards', label: 'Rewards' },
  { id: 'books', label: 'Ledgers & vouchers' },
  { id: 'settings', label: 'Settings' },
];

/** Hotel floor: UI modules hidden; hospitality unlocked for API (nav allowlisted in tabAccess). */
const HOTEL_FLOOR_UI_PRESET: Record<string, string> = {
  ...Object.fromEntries(PERMISSION_LABELS.map(p => [p.id, 'hidden'])),
  hospitality: 'full',
};

const ROLE_PRESETS: Record<string, Record<string, string>> = {
  Admin: Object.fromEntries([...PERMISSION_LABELS.map(p => [p.id, 'full'] as const), ['hospitality', 'full'] as const]),
  Manager: Object.fromEntries([
    ...PERMISSION_LABELS.map(p => [p.id, p.id === 'settings' ? 'view' : 'full'] as const),
    ['hospitality', 'full'] as const,
  ]),
  Staff: Object.fromEntries([...PERMISSION_LABELS.map(p => [p.id, 'view'] as const), ['hospitality', 'full'] as const]),
  Waiter: { ...HOTEL_FLOOR_UI_PRESET },
  Host: { ...HOTEL_FLOOR_UI_PRESET },
  Kitchen: { ...HOTEL_FLOOR_UI_PRESET },
  Warehouse: {
    dashboard: 'view',
    sales: 'hidden',
    distribution: 'print',
    inventory: 'view',
    purchases: 'hidden',
    quotations: 'hidden',
    finance: 'hidden',
    accounts: 'hidden',
    warranty: 'hidden',
    replacements: 'hidden',
    rewards: 'hidden',
    settings: 'hidden',
  },
  Vendor: {
    dashboard: 'view',
    sales: 'hidden',
    distribution: 'view',
    inventory: 'hidden',
    purchases: 'hidden',
    quotations: 'hidden',
    finance: 'view',
    accounts: 'hidden',
    warranty: 'hidden',
    replacements: 'hidden',
    rewards: 'hidden',
    settings: 'hidden',
  },
  Accountant: {
    dashboard: 'view',
    sales: 'view',
    distribution: 'view',
    inventory: 'view',
    purchases: 'full',
    quotations: 'hidden',
    finance: 'full',
    accounts: 'full',
    warranty: 'hidden',
    replacements: 'hidden',
    rewards: 'hidden',
    books: 'full',
    settings: 'hidden',
    hospitality: 'hidden',
  },
};

/** Settings UI: Hidden / Read (view+print) / Write. Legacy stored `print` shows as Read. */
const PERMISSION_UI_LEVELS = [
  { id: 'hidden' as const, label: 'Hidden' },
  { id: 'view' as const, label: 'Read' },
  { id: 'full' as const, label: 'Write' },
];

function permissionUiSelected(stored: string | undefined, uiLevel: 'hidden' | 'view' | 'full'): boolean {
  const cur = stored || 'hidden';
  if (uiLevel === 'view') return cur === 'view' || cur === 'print';
  return cur === uiLevel;
}

/**
 * Permission modules relevant to this tenant: hides checkboxes for modules the business-type
 * preset doesn't use or that Super Admin turned off via tab_config (e.g. service tenants don't
 * offer Warranty / Rewards — those tabs don't exist for them either).
 */
function visiblePermissionModules(tabConfig: Record<string, { visible?: boolean }>): { id: string; label: string }[] {
  return PERMISSION_LABELS.filter(p => isPermissionModuleRelevant(p.id, tabConfig));
}

/** Full Settings access (company/GST/bill/data/users) is Admin-only — see `isAdmin` gating below. */
function settingsLevelDisabled(moduleId: string, level: string, role: string): boolean {
  return moduleId === 'settings' && level === 'full' && !ADMIN_ROLES.includes(role);
}

export function SettingsView({
  user,
  onUserChange,
}: {
  user: {
    id: string;
    email: string;
    name: string;
    phone?: string;
    address?: string;
    role?: string;
    companyName?: string;
    autoWhatsapp?: boolean;
    waAutoSettings?: { sale: boolean; salary: boolean; payment: boolean };
    businessType?: string;
    tabConfig?: Record<string, { label?: string; visible?: boolean }> | null;
  } | null;
  onUserChange: (u: typeof user) => void;
}) {
  const { toast } = useToast();
  const { confirm, ConfirmRenderer } = useConfirm();
  const { t: st, lang, setLang } = useTranslation();
  const [isDarkMode, setIsDarkMode] = useState(() => document.documentElement.classList.contains('dark'));
  const [desktopFontFamily, setDesktopFontFamilyState] = useState<DesktopFontFamilyId>(() => getDesktopFontFamily());
  const [desktopFontDensity, setDesktopFontDensityState] = useState<DesktopFontDensityId>(() =>
    getDesktopFontDensity(),
  );
  const [notifSoundOn, setNotifSoundOn] = useState(() => {
    try {
      const scope = `${session.getTenantId() || 't'}:${session.getUser()?.id || 'u'}`;
      return localStorage.getItem(`dg_notif_mute:${scope}`) !== '1';
    } catch {
      return true;
    }
  });
  // Super Admin tab_config (filled with business-type preset defaults for any missing keys) —
  // the source of truth for which nav tabs are eligible for a per-device show/hide toggle.
  const filledTabConfig: Record<string, { label: string; visible: boolean }> = useMemo(
    () => fillMissingTabPresetKeys(user?.tabConfig, user?.businessType),
    [user?.tabConfig, user?.businessType],
  );
  const toggleableNavTabs = useMemo(() => getToggleableNavTabs(filledTabConfig), [filledTabConfig]);
  // Bumped on every toggle click so the switches below re-read localStorage immediately.
  const [, setTabPrefsTick] = useState(0);
  const [, setNavPosTick] = useState(0);
  const [desktopTab, setDesktopTab] = useState<SettingsTabId>('personal');
  /** Cap phone module sheet (incl. service) — null = hub */
  const [mobileSheet, setMobileSheet] = useState<SettingsTabId | null>(null);
  useEffect(() => {
    if (!user) setMobileSheet(null);
  }, [user]);
  // Cap/PWA: hardware back from Account Settings (etc.) → Settings hub, not app exit.
  useEscapeKey(
    () => {
      if (!mobileSheet) return false;
      setMobileSheet(null);
      return true;
    },
    !!(mobileApp && !settingsGlass() && mobileSheet),
  );
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authForm, setAuthForm] = useState({ email: '', password: '', name: '', confirmPassword: '' });
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: '',
    phone: '',
    address: '',
    role: 'Admin',
    companyName: '',
    gstNumber: '',
    defaultGstRate: 18,
  });
  const [profileSubmitting, setProfileSubmitting] = useState(false);
  const [users, setUsers] = useState<
    { id: string; email: string; name: string; phone?: string; role?: string; permissions?: string[] | null }[]
  >([]);
  const [planMaxUsers, setPlanMaxUsers] = useState(-1);
  const [usersLoading, setUsersLoading] = useState(false);
  const [addUserOpen, setAddUserOpen] = useState(false);
  const [editUserTarget, setEditUserTarget] = useState<{
    id: string;
    email: string;
    name: string;
    role?: string;
    permissions?: string[] | null;
    vendorId?: string | null;
    branchId?: string | null;
  } | null>(null);
  const [addUserForm, setAddUserForm] = useState({
    email: '',
    password: '',
    name: '',
    role: 'Staff',
    permissions: { ...ROLE_PRESETS.Staff } as Record<string, string>,
    vendorId: '',
    branchId: '',
  });
  const [vendors, setVendors] = useState<Vendor[]>([]);
  // Cash Book vertical: branches a user can be assigned to (empty for other business types)
  const [branchesList, setBranchesList] = useState<{ id: string; name: string }[]>([]);
  const [editUserForm, setEditUserForm] = useState({
    role: '',
    permissions: {} as Record<string, string>,
    vendorId: '',
    branchId: '',
  });
  const [userSubmitting, setUserSubmitting] = useState(false);
  const [backupSettings, setBackupSettings] = useState<{
    enabled: boolean;
    frequency: string;
    intervalDays: number;
    lastBackupAt: string | null;
    email: string | null;
  } | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restorePct, setRestorePct] = useState<RestoreProgress | null>(null);
  const showVendorReminders = getBusinessConfig().features.vendorFinance;
  const [reminderSettings, setReminderSettings] = useState<CompanyReminderSettings | null>(null);
  const [reminderCadenceSelect, setReminderCadenceSelect] = useState('15');
  const [reminderCustomDays, setReminderCustomDays] = useState(15);
  const [reminderSaving, setReminderSaving] = useState(false);
  useEffect(() => {
    api.backup
      .settings()
      .then(setBackupSettings)
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!showVendorReminders) return;
    api.reminderSettings
      .get()
      .then(r => {
        const next = {
          enabled: r.enabled,
          minDueAmount: Number(r.minDueAmount) || 0,
          cadenceDays: Math.max(1, Number(r.cadenceDays) || 15),
        };
        setReminderSettings(next);
        setReminderCadenceSelect(cadenceSelectValue(next.cadenceDays));
        setReminderCustomDays(next.cadenceDays);
      })
      .catch(() => setReminderSettings({ ...DEFAULT_REMINDER_SETTINGS }));
  }, [showVendorReminders]);

  const saveReminderSettings = async (patch: Partial<CompanyReminderSettings>) => {
    if (!reminderSettings) return;
    const next = { ...reminderSettings, ...patch };
    setReminderSaving(true);
    try {
      const r = await api.reminderSettings.update({
        enabled: next.enabled,
        cadenceDays: next.cadenceDays,
        minDueAmount: next.minDueAmount,
      });
      const saved = {
        enabled: r.enabled,
        cadenceDays: r.cadenceDays,
        minDueAmount: r.minDueAmount,
      };
      setReminderSettings(saved);
      setReminderCadenceSelect(cadenceSelectValue(saved.cadenceDays));
      setReminderCustomDays(saved.cadenceDays);
      toast('Payment reminder settings saved', 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setReminderSaving(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    // Load phone/address/gst from API — not kept in localStorage after privacy harden
    api.settings
      .getProfile(user.id)
      .then(fresh => {
        setProfileForm({
          name: fresh.name || user.name || '',
          phone: fresh.phone ?? '',
          address: fresh.address ?? '',
          role: fresh.role ?? 'Admin',
          companyName: fresh.companyName ?? '',
          gstNumber: fresh.gstNumber ?? '',
          defaultGstRate: Number(fresh.defaultGstRate) || 18,
        });
        // Never let null API fields wipe session identity (crashes avatar .charAt).
        const merged = {
          ...user,
          ...fresh,
          name: fresh.name || user.name || 'User',
          email: fresh.email || user.email || '',
        };
        session.setUser(merged);
        onUserChange(merged);
      })
      .catch(() => {
        const ux = user as Record<string, unknown>;
        setProfileForm({
          name: user.name,
          phone: user.phone ?? '',
          address: user.address ?? '',
          role: user.role ?? 'Admin',
          companyName: user.companyName ?? '',
          gstNumber: (ux.gstNumber as string) ?? '',
          defaultGstRate: Number(ux.defaultGstRate) || 18,
        });
      });
  }, [user?.id]);

  const isAdmin = user && ADMIN_ROLES.includes(user.role ?? '');
  const loadUsers = () => {
    if (!user) return Promise.resolve();
    return api.admin
      .listUsers(user.id)
      .then(payload => {
        setPlanMaxUsers(Number(payload?.planMaxUsers ?? -1));
        const rows = Array.isArray(payload?.users) ? payload.users : [];
        setUsers(rows.filter(u => !isSoftDeletedUser(u)));
      })
      .catch(() => {
        setUsers([]);
        setPlanMaxUsers(-1);
      });
  };
  useEffect(() => {
    if (isAdmin && user && !serviceMobile) {
      setUsersLoading(true);
      loadUsers().finally(() => setUsersLoading(false));
      api.branches
        .list()
        .then(setBranchesList)
        .catch(() => []);
    }
  }, [isAdmin, user?.id]);
  useEffect(() => {
    if (addUserOpen) {
      api.vendors
        .list()
        .then(setVendors)
        .catch(() => []);
      // Branches may have been created after this page loaded (Cash Book tab) —
      // re-fetch so the Branch dropdown reflects them without a full reload.
      api.branches
        .list()
        .then(setBranchesList)
        .catch(() => []);
    }
  }, [addUserOpen]);
  useEffect(() => {
    if (editUserTarget) {
      api.vendors
        .list()
        .then(setVendors)
        .catch(() => []);
      api.branches
        .list()
        .then(setBranchesList)
        .catch(() => []);
    }
  }, [editUserTarget]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const r = await api.auth.login(authForm.email, authForm.password);
      session.setToken(r.token);
      if (r.tenantId) session.setTenantId(r.tenantId);
      if (r.tenantSlug) session.setSlug(r.tenantSlug);
      const extra = r as Record<string, unknown>;
      const tabConfig =
        extra.tabConfig && typeof extra.tabConfig === 'object'
          ? (extra.tabConfig as Record<string, { label?: string; visible?: boolean }>)
          : undefined;
      const u = {
        id: r.id,
        email: r.email,
        name: r.name,
        role: r.role,
        companyName: r.companyName,
        vendorId: r.vendorId,
        autoWhatsapp: r.autoWhatsapp,
        waAutoSettings: (r as { waAutoSettings?: { sale: boolean; salary: boolean; payment: boolean } })
          .waAutoSettings ?? { sale: !!r.autoWhatsapp, salary: false, payment: false },
        barcodeSystemEnabled: extra.barcodeSystemEnabled,
        multiLanguageEnabled: extra.multiLanguageEnabled,
        vendorPortalEnabled: extra.vendorPortalEnabled,
        tabConfig,
      };
      session.setUser(u);
      onUserChange(u);
      // Hydrate PII fields from profile endpoint (not returned on login)
      api.settings
        .getProfile(r.id)
        .then(fresh => {
          const merged = { ...u, ...fresh };
          session.setUser(merged);
          onUserChange(merged);
        })
        .catch(() => {});
      setAuthForm({ email: '', password: '', name: '', confirmPassword: '' });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (authForm.password !== authForm.confirmPassword) {
      setAuthError('Passwords do not match');
      return;
    }
    setAuthSubmitting(true);
    try {
      const result = await api.auth.signup({ email: authForm.email, password: authForm.password, name: authForm.name });
      session.setToken(result.token);
      if (result.tenantId) session.setTenantId(result.tenantId);
      const existing = session.getUser() || {};
      const merged = { ...existing, ...result.user };
      session.setUser(merged);
      onUserChange(merged);
      setAuthForm({ email: '', password: '', name: '', confirmPassword: '' });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Signup failed');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setProfileSubmitting(true);
    try {
      const u = await api.settings.updateProfile(user.id, profileForm);
      const existing = session.getUser() || {};
      const merged = { ...existing, ...u };
      session.setUser(merged);
      onUserChange(merged);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Update failed', 'error');
    } finally {
      setProfileSubmitting(false);
    }
  };

  const activeUserCount = users.filter(u => u && !isSoftDeletedUser(u)).length;
  const atUserCap = planMaxUsers !== -1 && activeUserCount >= planMaxUsers;

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (atUserCap) {
      toast(`Plan limit reached: your plan allows ${planMaxUsers} users. Upgrade to add more.`, 'error');
      return;
    }
    if (addUserForm.role === 'Vendor' && !addUserForm.vendorId) {
      toast('Select vendor for Vendor role', 'error');
      return;
    }
    setUserSubmitting(true);
    try {
      await api.admin.createUser(user.id, {
        ...addUserForm,
        permissions: addUserForm.permissions,
        vendorId: addUserForm.role === 'Vendor' ? addUserForm.vendorId : undefined,
        branchId: branchesList.length ? addUserForm.branchId || undefined : undefined,
      });
      setAddUserOpen(false);
      setAddUserForm({
        email: '',
        password: '',
        name: '',
        role: 'Staff',
        permissions: { ...ROLE_PRESETS.Staff },
        vendorId: '',
        branchId: '',
      });
      await loadUsers();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to create user', 'error');
    } finally {
      setUserSubmitting(false);
    }
  };

  const handleEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !editUserTarget) return;
    if (editUserForm.role === 'Vendor' && !editUserForm.vendorId) {
      toast('Select vendor for Vendor role', 'error');
      return;
    }
    setUserSubmitting(true);
    try {
      await api.admin.updateUser(user.id, editUserTarget.id, {
        role: editUserForm.role,
        permissions: editUserForm.permissions,
        vendorId: editUserForm.role === 'Vendor' ? editUserForm.vendorId : undefined,
        ...(branchesList.length ? { branchId: editUserForm.branchId || '' } : {}),
      });
      setEditUserTarget(null);
      await loadUsers();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update user', 'error');
    } finally {
      setUserSubmitting(false);
    }
  };

  const desktopGlass = settingsGlass();
  const capMobileSettings = mobileApp && !desktopGlass;
  // Cap / phone service: GSTIN + rates live under Business Identity (company card).
  // Desktop service: keep the GST Settings tab (same as manufacturer) so GSTIN is editable.
  const hideGstModule = serviceProductSettingsUx && !desktopGlass;
  // Cash Book tenants: trim Settings to what a cash-flow vertical uses —
  // no GST/bill/WhatsApp/guide. Keep personal, company (identity + appearance),
  // data, preferences, and users (branch logins).
  const cashbookSettings = getBusinessConfig().type === 'cashbook';

  const showTab = (id: SettingsTabId | SettingsTabId[]) => {
    const ids = Array.isArray(id) ? id : [id];
    if (desktopGlass) return ids.includes(desktopTab);
    if (capMobileSettings) return mobileSheet != null && ids.includes(mobileSheet);
    return true;
  };

  const desktopTabs: SettingsTab[] = [
    { id: 'personal', label: st('settings.personalInfoShort'), icon: User },
    // Company Details also hosts Appearance (dark mode / language / nav toggles) for everyone —
    // stays reachable for non-admins, but the company identity form inside is Admin-only (below).
    { id: 'company', label: st('settings.companyDetails'), icon: Building2, hidden: !user },
    // GST tab has no non-admin content (identity form + WhatsApp GST API are both Admin-only).
    {
      id: 'gst',
      label: st('settings.gstSettings'),
      icon: FileCheck,
      hidden: !user || !isAdmin || hideGstModule || cashbookSettings,
    },
    {
      id: 'bill',
      label: st('settings.billCustomization'),
      icon: FileText,
      hidden: !user || !isAdmin || cashbookSettings,
    },
    { id: 'whatsapp', label: 'Communication', icon: MessageCircle, hidden: !user || !isAdmin || cashbookSettings },
    { id: 'data', label: st('settings.dataManagement'), icon: HardDrive, hidden: !user || !isAdmin },
    { id: 'preferences', label: st('settings.preferences'), icon: Bell, hidden: !user },
    { id: 'guide', label: st('settings.howToGuide'), icon: BookOpen, hidden: !user || cashbookSettings },
    { id: 'users', label: st('settings.users'), icon: UserCog, hidden: !user || !isAdmin || serviceMobile },
  ];

  const mobileModules = desktopTabs.map(tab => ({
    id: tab.id,
    label:
      tab.id === 'personal'
        ? st('settings.accountSettings')
        : tab.id === 'company'
          ? st('settings.businessIdentity')
          : tab.id === 'gst'
            ? st('settings.gstAndTax')
            : tab.id === 'bill'
              ? st('settings.invoiceStyling')
              : tab.id === 'data'
                ? st('settings.dataResilience')
                : tab.id === 'guide'
                  ? st('settings.howToGuide')
                  : tab.label,
    blurb: moduleBlurb(tab.id, st),
    icon: tab.icon,
    hidden: tab.hidden,
  }));

  useEffect(() => {
    if (!desktopGlass) return;
    const visible = desktopTabs.filter(t => !t.hidden);
    if (!visible.some(t => t.id === desktopTab)) {
      setDesktopTab(visible[0]?.id ?? 'personal');
    }
  }, [desktopGlass, desktopTab, user, isAdmin]);

  const sheetMeta = mobileSheet ? mobileModules.find(m => m.id === mobileSheet) : null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className={cn(
        !desktopGlass && !capMobileSettings && 'space-y-8',
        desktopGlass && 'w-full max-w-none',
        capMobileSettings && 'min-h-0',
      )}
    >
      {desktopGlass ? (
        <div className="mb-8">
          <h2 className="text-3xl font-bold dg-ink tracking-tight">{st('settings.globalTitle')}</h2>
          <p className="text-sm dg-muted mt-1.5 max-w-xl leading-relaxed">{st('settings.globalSubtitle')}</p>
        </div>
      ) : capMobileSettings ? (
        !mobileSheet ? (
          <MobileSettingsHub
            userName={user?.name}
            userEmail={user?.email}
            userRole={user?.role ?? undefined}
            modules={mobileModules}
            onOpen={setMobileSheet}
          />
        ) : null
      ) : (
        <div>
          <h2 className="text-xl font-bold">{st('settings.title')}</h2>
          <p className="text-sm text-gray-500">{st('settings.manageAccount')}</p>
        </div>
      )}

      {capMobileSettings && mobileSheet && sheetMeta ? (
        <>
          <div
            className={cn('fixed inset-0 z-40', servicePhoneSettingsUx ? 'bg-[#F8F9FA]' : 'bg-[var(--dg-bg,#f7f9fb)]')}
            aria-hidden
          />
          <MobileSettingsSheetChrome
            title={sheetMeta.label}
            subtitle={sheetMeta.blurb}
            onClose={() => setMobileSheet(null)}
          />
        </>
      ) : null}

      <div
        className={cn(
          desktopGlass ? (isElectronAppShell() ? 'flex gap-8 items-start' : 'web-settings-layout') : 'contents',
        )}
      >
        {desktopGlass &&
          (isElectronAppShell() ? (
            <DesktopSettingsTabNav tabs={desktopTabs} activeTab={desktopTab} onTabChange={setDesktopTab} />
          ) : (
            <WebSettingsNavigation tabs={desktopTabs} activeTab={desktopTab} onTabChange={setDesktopTab} />
          ))}
        <div
          className={cn(
            desktopGlass && 'flex-1 min-w-0 min-h-[560px] dg-glass-card rounded-2xl p-6 sm:p-8 space-y-6',
            // Cap open sheet: omit `contents` so fixed/z-50 apply (else panels sit under backdrop).
            !desktopGlass && !(capMobileSettings && mobileSheet) && 'contents',
            capMobileSettings && !mobileSheet && 'hidden',
            capMobileSettings &&
              mobileSheet &&
              cn(
                'fixed z-50 inset-x-0 top-[calc(env(safe-area-inset-top)+3.75rem)] bottom-0 overflow-y-auto px-3 pb-6 space-y-4',
                servicePhoneSettingsUx ? 'bg-[#F8F9FA]' : 'dg-mobile-glass',
              ),
          )}
        >
          {/* Auth Section */}
          <div className={cn(settingsPanel(), !showTab('personal') && 'hidden')}>
            <div className={settingsPanelHead()}>
              <h3 className="font-bold text-lg flex items-center gap-2">
                <LogIn size={20} /> Login & Account
              </h3>
            </div>
            <div className="p-6">
              {user ? (
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-full bg-gradient-to-tr from-brand to-[#FFB347] flex items-center justify-center text-white font-bold text-xl">
                    {(user.name || user.email || '?').charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="font-bold text-lg">{user.name || 'User'}</p>
                    <p className="text-sm text-gray-500">{user.email || '—'}</p>
                    <p className="text-xs text-amber-600 font-medium">{user.role ?? 'Admin'}</p>
                  </div>
                </div>
              ) : (
                <div className="max-w-md space-y-4">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('login');
                        setAuthError('');
                      }}
                      className={cn(
                        'flex-1 py-2 rounded-lg font-medium transition-colors',
                        authMode === 'login' ? 'bg-brand text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200',
                      )}
                    >
                      Login
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('signup');
                        setAuthError('');
                      }}
                      className={cn(
                        'flex-1 py-2 rounded-lg font-medium transition-colors',
                        authMode === 'signup' ? 'bg-brand text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200',
                      )}
                    >
                      Sign Up
                    </button>
                  </div>
                  <form onSubmit={authMode === 'login' ? handleLogin : handleSignup} className="space-y-4">
                    {authMode === 'signup' && (
                      <div>
                        <label
                          htmlFor="settings-field-17"
                          className="text-xs font-bold text-gray-400 uppercase block mb-1"
                        >
                          Name
                        </label>
                        <input
                          id="settings-field-17"
                          required
                          value={authForm.name}
                          onChange={e => setAuthForm({ ...authForm, name: e.target.value })}
                          className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                          placeholder="Full name"
                        />
                      </div>
                    )}
                    <div>
                      <label
                        htmlFor="settings-field-18"
                        className="text-xs font-bold text-gray-400 uppercase block mb-1"
                      >
                        Email
                      </label>
                      <input
                        id="settings-field-18"
                        type="email"
                        required
                        value={authForm.email}
                        onChange={e => setAuthForm({ ...authForm, email: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                        placeholder="you@example.com"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="settings-field-19"
                        className="text-xs font-bold text-gray-400 uppercase block mb-1"
                      >
                        Password
                      </label>
                      <input
                        id="settings-field-19"
                        type="password"
                        required
                        value={authForm.password}
                        onChange={e => setAuthForm({ ...authForm, password: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                        placeholder="••••••••"
                      />
                    </div>
                    {authMode === 'signup' && (
                      <div>
                        <label
                          htmlFor="settings-field-20"
                          className="text-xs font-bold text-gray-400 uppercase block mb-1"
                        >
                          Confirm Password
                        </label>
                        <input
                          id="settings-field-20"
                          type="password"
                          required
                          value={authForm.confirmPassword}
                          onChange={e => setAuthForm({ ...authForm, confirmPassword: e.target.value })}
                          className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                          placeholder="••••••••"
                        />
                      </div>
                    )}
                    {authError && <p className="text-sm text-rose-600">{authError}</p>}
                    <button
                      type="submit"
                      disabled={authSubmitting}
                      className="w-full py-3 bg-brand text-white rounded-xl font-bold"
                    >
                      {authSubmitting ? 'Please wait...' : authMode === 'login' ? 'Login' : 'Sign Up'}
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>

          {/* Personal Info & Contact - only when logged in */}
          {user && (
            <>
              <div className={cn(settingsPanel(), !showTab('personal') && 'hidden')}>
                <div className={settingsPanelHead()}>
                  <h3 className="font-bold text-lg flex items-center gap-2">
                    <UserPlus size={20} /> {st('settings.personalInfo')}
                  </h3>
                </div>
                <form onSubmit={handleProfileSave} className="p-6 space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="settings-field-21"
                        className="text-xs font-bold text-gray-400 uppercase block mb-1"
                      >
                        {st('settings.fullName')}
                      </label>
                      <input
                        id="settings-field-21"
                        value={profileForm.name}
                        onChange={e => setProfileForm({ ...profileForm, name: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="settings-field-22"
                        className="text-xs font-bold text-gray-400 uppercase block mb-1"
                      >
                        {st('common.email')}
                      </label>
                      <input
                        id="settings-field-22"
                        type="email"
                        value={user.email}
                        disabled
                        className="w-full px-4 py-2 border border-gray-200 rounded-lg bg-gray-50 text-gray-500"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="settings-field-23"
                        className="text-xs font-bold text-gray-400 uppercase block mb-1"
                      >
                        {st('settings.role')}
                      </label>
                      <input
                        id="settings-field-23"
                        type="text"
                        value={profileForm.role}
                        disabled
                        className="w-full px-4 py-2 border border-gray-200 rounded-lg bg-gray-50 text-gray-600"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={profileSubmitting}
                    className="px-6 py-2 bg-brand text-white rounded-xl font-bold"
                  >
                    {profileSubmitting ? st('settings.saving') : st('common.save')}
                  </button>
                </form>
              </div>

              <div className={cn(settingsPanel(), !showTab('personal') && 'hidden')}>
                <div className={settingsPanelHead()}>
                  <h3 className="font-bold text-lg flex items-center gap-2">
                    <Phone size={20} /> {st('settings.contactDetails')}
                  </h3>
                </div>
                <form onSubmit={handleProfileSave} className="p-6 space-y-4">
                  <div className={cn('grid grid-cols-1 gap-4', !desktopGlass && 'md:grid-cols-2')}>
                    <div>
                      <label className="text-xs font-bold text-gray-400 uppercase block mb-1 flex items-center gap-1">
                        <Phone size={12} /> {st('common.phone')}
                      </label>
                      <input
                        id="settings-field-24"
                        type="tel"
                        value={profileForm.phone}
                        onChange={e => setProfileForm({ ...profileForm, phone: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                        placeholder="+91 98765 43210"
                      />
                    </div>
                    {/* Cap: address here. Desktop glass: address lives under Company Details. */}
                    {!desktopGlass && (
                      <div>
                        <label className="text-xs font-bold text-gray-400 uppercase block mb-1 flex items-center gap-1">
                          <MapPin size={12} /> {st('common.address')}
                        </label>
                        <input
                          id="settings-field-25"
                          value={profileForm.address}
                          onChange={e => setProfileForm({ ...profileForm, address: e.target.value })}
                          className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                          placeholder="Street, City, State"
                        />
                      </div>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={profileSubmitting}
                    className={cn(
                      'px-6 py-2 rounded-xl font-bold text-white',
                      desktopGlass ? 'dg-bg-primary' : 'bg-brand',
                    )}
                  >
                    {profileSubmitting ? st('settings.saving') : st('common.save')}
                  </button>
                </form>
              </div>

              {/* Company identity — Admin-only (legal name/address/GSTIN/rate). Non-admins keep
                  the Appearance card further down under the same 'company' tab. */}
              {isAdmin && (
                <div className={cn(settingsPanel(), !showTab('company') && 'hidden')}>
                  <div className={settingsPanelHead()}>
                    <h3 className="font-bold text-lg flex items-center gap-2">
                      <Building2 size={20} />{' '}
                      {desktopGlass ? st('settings.companyIdentity') : st('settings.companyInfo')}
                    </h3>
                  </div>
                  <form onSubmit={handleProfileSave} className="p-6 space-y-4">
                    <div>
                      <label
                        htmlFor="settings-field-26"
                        className="text-xs font-bold text-gray-400 uppercase block mb-1"
                      >
                        {st('settings.companyName')}
                      </label>
                      <input
                        id="settings-field-26"
                        value={profileForm.companyName}
                        onChange={e => setProfileForm({ ...profileForm, companyName: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                        placeholder="Your Company Name"
                      />
                    </div>
                    {desktopGlass && (
                      <div>
                        <label
                          htmlFor="settings-field-25-desktop"
                          className="text-xs font-bold text-gray-400 uppercase block mb-1 flex items-center gap-1"
                        >
                          <MapPin size={12} /> {st('settings.registeredAddress')}
                        </label>
                        <textarea
                          id="settings-field-25-desktop"
                          rows={3}
                          value={profileForm.address}
                          onChange={e => setProfileForm({ ...profileForm, address: e.target.value })}
                          className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                          placeholder="Street, City, State"
                        />
                      </div>
                    )}
                    {/* Cap / phone: GSTIN + rates stay on this card. Desktop: GST tab. */}
                    {!desktopGlass && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label
                            htmlFor="settings-field-27"
                            className="text-xs font-bold text-gray-400 uppercase block mb-1"
                          >
                            {st('settings.gstNumber')}
                          </label>
                          <input
                            id="settings-field-27"
                            value={profileForm.gstNumber ?? ''}
                            onChange={e => setProfileForm({ ...profileForm, gstNumber: e.target.value })}
                            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand font-mono"
                            placeholder="e.g. 27AABCU9603R1ZM"
                            maxLength={15}
                          />
                        </div>
                        <div>
                          <label className="text-xs font-bold text-gray-400 uppercase block mb-1">
                            {st('settings.defaultGstRatePct')}
                          </label>
                          <div className="flex flex-wrap gap-2 mt-1">
                            {[0, 5, 18, 40].map(rate => (
                              <button
                                key={rate}
                                type="button"
                                onClick={() => setProfileForm({ ...profileForm, defaultGstRate: rate })}
                                className={cn(
                                  'px-3 py-2 rounded-lg text-sm font-bold border transition-colors',
                                  profileForm.defaultGstRate === rate
                                    ? 'bg-brand text-white border-brand'
                                    : 'bg-white border-gray-200 text-gray-600 hover:border-brand',
                                )}
                              >
                                {rate}%
                              </button>
                            ))}
                            {[12, 28].map(rate => (
                              <button
                                key={rate}
                                type="button"
                                onClick={() => setProfileForm({ ...profileForm, defaultGstRate: rate })}
                                className={cn(
                                  'px-2.5 py-2 rounded-lg text-xs font-semibold border transition-colors',
                                  profileForm.defaultGstRate === rate
                                    ? 'bg-brand text-white border-brand'
                                    : 'bg-gray-50 border-gray-200 text-gray-500 hover:border-brand',
                                )}
                                title="Legacy slab (still selectable)"
                              >
                                {rate}%
                              </button>
                            ))}
                            <input
                              id="settings-field-28"
                              type="number"
                              min={0}
                              max={100}
                              value={profileForm.defaultGstRate || ''}
                              onChange={e =>
                                setProfileForm({
                                  ...profileForm,
                                  defaultGstRate: e.target.value === '' ? 0 : Number(e.target.value),
                                })
                              }
                              className="w-16 px-2 py-2 border border-gray-200 rounded-lg text-sm text-center focus:ring-2 focus:ring-brand"
                              aria-label="Custom GST rate"
                            />
                          </div>
                          <p className="text-xs text-gray-500 mt-1">{st('settings.gstSplitHint')}</p>
                        </div>
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={profileSubmitting}
                      className={cn(
                        'px-6 py-2 rounded-xl font-bold text-white',
                        desktopGlass ? 'dg-bg-primary' : 'bg-brand',
                      )}
                    >
                      {profileSubmitting ? st('settings.saving') : st('common.save')}
                    </button>
                  </form>
                </div>
              )}

              {/* Desktop GST sheet — GSTIN + rates (same profile save). Admin-only, like the identity form above. */}
              {desktopGlass && isAdmin && (
                <div className={cn(settingsPanel(), !showTab('gst') && 'hidden')}>
                  <div className={settingsPanelHead()}>
                    <h3 className="font-bold text-lg flex items-center gap-2">
                      <FileCheck size={20} /> {st('settings.taxCompliance')}
                    </h3>
                  </div>
                  <form onSubmit={handleProfileSave} className="p-6 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="settings-field-27-desktop"
                          className="text-xs font-bold text-gray-400 uppercase block mb-1"
                        >
                          {st('settings.gstNumber')}
                        </label>
                        <input
                          id="settings-field-27-desktop"
                          value={profileForm.gstNumber ?? ''}
                          onChange={e => setProfileForm({ ...profileForm, gstNumber: e.target.value })}
                          className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand font-mono"
                          placeholder="e.g. 27AABCU9603R1ZM"
                          maxLength={15}
                        />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-gray-400 uppercase block mb-1">
                          {st('settings.defaultGstRatePct')}
                        </label>
                        <div className="flex flex-wrap gap-2 mt-1">
                          {[0, 5, 18, 40].map(rate => (
                            <button
                              key={rate}
                              type="button"
                              onClick={() => setProfileForm({ ...profileForm, defaultGstRate: rate })}
                              className={cn(
                                'px-3 py-2 rounded-lg text-sm font-bold border transition-colors',
                                profileForm.defaultGstRate === rate
                                  ? 'dg-bg-primary border-transparent'
                                  : 'bg-white border-gray-200 text-gray-600 hover:border-[var(--dg-primary)]',
                              )}
                            >
                              {rate}%
                            </button>
                          ))}
                          {[12, 28].map(rate => (
                            <button
                              key={rate}
                              type="button"
                              onClick={() => setProfileForm({ ...profileForm, defaultGstRate: rate })}
                              className={cn(
                                'px-2.5 py-2 rounded-lg text-xs font-semibold border transition-colors',
                                profileForm.defaultGstRate === rate
                                  ? 'dg-bg-primary border-transparent'
                                  : 'bg-gray-50 border-gray-200 text-gray-500 hover:border-[var(--dg-primary)]',
                              )}
                              title="Legacy slab (still selectable)"
                            >
                              {rate}%
                            </button>
                          ))}
                          <input
                            id="settings-field-28-desktop"
                            type="number"
                            min={0}
                            max={100}
                            value={profileForm.defaultGstRate || ''}
                            onChange={e =>
                              setProfileForm({
                                ...profileForm,
                                defaultGstRate: e.target.value === '' ? 0 : Number(e.target.value),
                              })
                            }
                            className="w-16 px-2 py-2 border border-gray-200 rounded-lg text-sm text-center focus:ring-2 focus:ring-brand"
                            aria-label="Custom GST rate"
                          />
                        </div>
                        <p className="text-xs text-gray-500 mt-1">{st('settings.gstSplitHint')}</p>
                      </div>
                    </div>
                    <button type="submit" disabled={profileSubmitting} className={settingsPrimaryBtn()}>
                      {profileSubmitting ? st('settings.saving') : st('common.save')}
                    </button>
                  </form>
                </div>
              )}

              {/* Appearance — Cap: own card. Desktop: Company Details tab (language). */}
              <div className={cn(settingsPanel(), !showTab('company') && 'hidden')}>
                <div className={settingsPanelHead('', true)}>
                  <h3 className="font-bold text-base sm:text-lg flex items-center gap-1.5">
                    <Settings size={16} className="shrink-0 text-gray-500" strokeWidth={2} />
                    {st('settings.appearance')}
                  </h3>
                </div>
                <div className="p-4 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-semibold text-sm">{st('settings.darkMode')}</p>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isDarkMode}
                      aria-label={st('settings.darkMode')}
                      onClick={() => {
                        const html = document.documentElement;
                        const nowDark = html.classList.toggle('dark');
                        localStorage.setItem('dhandho_theme', nowDark ? 'dark' : 'light');
                        setIsDarkMode(nowDark);
                      }}
                      className={cn(
                        'dg-compact relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors',
                        isDarkMode ? 'bg-brand' : 'bg-gray-300',
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          'pointer-events-none block h-6 w-6 rounded-full shadow-md transition-transform',
                          isDarkMode ? 'translate-x-5' : 'translate-x-0',
                        )}
                        style={{ backgroundColor: '#FFFFFF' }}
                      />
                    </button>
                  </div>
                  <div className="space-y-2">
                    <p className="font-semibold text-sm">{st('settings.language')}</p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 rounded-xl bg-gray-100 p-1">
                      {LANGUAGES.map(l => (
                        <button
                          key={l.code}
                          type="button"
                          onClick={() => setLang(l.code)}
                          className={cn(
                            'dg-compact box-border h-8 min-h-8 max-h-8 px-2 inline-flex items-center justify-center',
                            'rounded-lg text-[11px] font-bold leading-none transition-colors',
                            lang === l.code
                              ? 'bg-brand text-white shadow-sm'
                              : 'bg-transparent text-gray-600 hover:text-gray-900',
                          )}
                        >
                          {l.nativeLabel}
                        </button>
                      ))}
                    </div>
                  </div>
                  <IndianVoiceSelect />
                  <div className="space-y-2">
                    <p className="font-semibold text-sm">{st('settings.navPosition')}</p>
                    <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{st('settings.navPositionDesc')}</p>
                    <div className="grid grid-cols-4 gap-1 rounded-xl bg-gray-100 p-1">
                      {NAV_POSITIONS.map(pos => (
                        <button
                          key={pos}
                          type="button"
                          onClick={() => {
                            setNavPositionPref(pos);
                            setNavPosTick(n => n + 1);
                          }}
                          className={cn(
                            'dg-compact box-border h-8 min-h-8 max-h-8 px-1 inline-flex items-center justify-center',
                            'rounded-lg text-[11px] font-bold leading-none transition-colors',
                            getNavPositionPref() === pos
                              ? 'bg-brand text-white shadow-sm'
                              : 'bg-transparent text-gray-600 hover:text-gray-900',
                          )}
                        >
                          {st(`settings.navPosition${pos.charAt(0).toUpperCase()}${pos.slice(1)}`)}
                        </button>
                      ))}
                    </div>
                  </div>
                  {toggleableNavTabs.length > 0 && (
                    <div className="space-y-3 pt-1 border-t border-gray-100">
                      <div>
                        <p className="font-semibold text-sm">{st('settings.navTabVisibility')}</p>
                        <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">
                          {st('settings.navTabVisibilityDesc')}
                        </p>
                      </div>
                      {toggleableNavTabs.map(tab => {
                        const visible = getTabVisiblePref(tab.id);
                        return (
                          <div key={tab.id} className="flex items-center justify-between gap-3">
                            <p className="min-w-0 flex-1 text-sm truncate">{tab.label}</p>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={visible}
                              aria-label={tab.label}
                              onClick={() => {
                                const next = !visible;
                                setTabVisiblePref(tab.id, next);
                                setTabPrefsTick(n => n + 1);
                                toast(next ? `${tab.label} tab shown` : `${tab.label} tab hidden`, 'success');
                              }}
                              className={cn(
                                'dg-compact relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors',
                                visible ? 'bg-brand' : 'bg-gray-300',
                              )}
                            >
                              <span
                                aria-hidden
                                className={cn(
                                  'pointer-events-none block h-6 w-6 rounded-full shadow-md transition-transform',
                                  visible ? 'translate-x-5' : 'translate-x-0',
                                )}
                                style={{ backgroundColor: '#FFFFFF' }}
                              />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Change Password */}
              <div className={cn(settingsPanel(), !showTab('personal') && 'hidden')}>
                <div className={settingsPanelHead()}>
                  <h3 className="font-bold text-lg flex items-center gap-2">
                    <Shield size={20} /> {st('settings.changePassword')}
                  </h3>
                </div>
                <form
                  onSubmit={async e => {
                    e.preventDefault();
                    const form = e.target as HTMLFormElement;
                    const current = (form.elements.namedItem('currentPassword') as HTMLInputElement).value;
                    const newPw = (form.elements.namedItem('newPassword') as HTMLInputElement).value;
                    const confirm = (form.elements.namedItem('confirmPassword') as HTMLInputElement).value;
                    if (newPw !== confirm) {
                      toast(st('auth.passwordsDoNotMatch'), 'error');
                      return;
                    }
                    if (newPw.length < 8) {
                      toast('Password must be at least 8 characters', 'error');
                      return;
                    }
                    try {
                      await api.settings.changePassword(user!.id, current, newPw);
                      toast('Password changed successfully', 'success');
                      form.reset();
                    } catch (err) {
                      toast(err instanceof Error ? err.message : 'Failed', 'error');
                    }
                  }}
                  className="p-6 space-y-4"
                >
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label
                        htmlFor="settings-field-29"
                        className="text-xs font-bold text-gray-400 uppercase block mb-1"
                      >
                        {st('settings.currentPassword')}
                      </label>
                      <PasswordInput
                        id="settings-field-29"
                        name="currentPassword"
                        required
                        className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="settings-field-30"
                        className="text-xs font-bold text-gray-400 uppercase block mb-1"
                      >
                        {st('settings.newPassword')}
                      </label>
                      <PasswordInput
                        id="settings-field-30"
                        name="newPassword"
                        required
                        minLength={8}
                        className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="settings-field-31"
                        className="text-xs font-bold text-gray-400 uppercase block mb-1"
                      >
                        {st('settings.confirmPassword')}
                      </label>
                      <PasswordInput
                        id="settings-field-31"
                        name="confirmPassword"
                        required
                        minLength={8}
                        className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand"
                      />
                    </div>
                  </div>
                  <button type="submit" className="px-6 py-2 bg-brand text-white rounded-xl font-bold">
                    {st('settings.updatePassword')}
                  </button>
                </form>
              </div>

              {/* Delete my account — cloud only (offline uses SA device unbind) */}
              {!serviceMobile && (
                <div
                  className={cn(
                    settingsPanel(),
                    !settingsGlass() && 'border-rose-100',
                    !showTab('personal') && 'hidden',
                  )}
                >
                  <div className="px-6 py-4 bg-rose-50 border-b border-rose-100">
                    <h3 className="font-bold text-lg flex items-center gap-2 text-rose-800">
                      <Trash2 size={20} /> Delete Account
                    </h3>
                  </div>
                  <form
                    onSubmit={async e => {
                      e.preventDefault();
                      if (!user) return;
                      const form = e.target as HTMLFormElement;
                      const password = (form.elements.namedItem('deletePassword') as HTMLInputElement).value;
                      if (
                        !(await confirm({
                          title: 'Delete your account?',
                          message: 'Your personal data will be anonymized. This cannot be undone.',
                          confirmLabel: 'Delete account',
                          variant: 'danger',
                        }))
                      )
                        return;
                      try {
                        await api.settings.deleteAccount(password);
                        session.clearAll();
                        onUserChange(null);
                        toast('Account deleted', 'success');
                      } catch (err) {
                        toast(err instanceof Error ? err.message : 'Failed to delete account', 'error');
                      }
                    }}
                    className="p-6 space-y-4"
                  >
                    <p className="text-sm text-gray-600">
                      Permanently anonymizes your name, email, phone, and address. Sales history kept for business
                      records is not tied to your login after this.
                    </p>
                    <div className="max-w-sm">
                      <label
                        htmlFor="settings-delete-pw"
                        className="text-xs font-bold text-gray-400 uppercase block mb-1"
                      >
                        Confirm with password
                      </label>
                      <PasswordInput
                        id="settings-delete-pw"
                        name="deletePassword"
                        required
                        className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-400"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-6 py-2 bg-rose-600 text-white rounded-xl font-bold hover:bg-rose-700"
                    >
                      Delete my account
                    </button>
                  </form>
                </div>
              )}

              {/* GST API — cloud only (desktop: GST Settings tab) */}
              {isAdmin && !serviceMobile && (
                <div className={cn(!showTab('gst') && 'hidden', 'space-y-8')}>
                  <GstApiSection />
                  <AiSettingsSection />
                </div>
              )}

              {/* Bill Customization */}
              {isAdmin && (
                <div className={cn(!showTab('bill') && 'hidden', 'space-y-8')}>
                  <BillCustomizationSection />
                  <div className={cn(settingsPanel())}>
                    <div className={settingsPanelHead()}>
                      <h3 className="font-bold text-lg">Barcode &amp; Label Templates</h3>
                    </div>
                    <div className="p-4 sm:p-6">
                      <BarcodeLabelTemplatesSection />
                    </div>
                  </div>
                </div>
              )}

              {/* Desktop glass typography — Cap / phone never see this block */}
              {desktopGlass && (
                <div className={cn(settingsPanel('mb-4'), !showTab('preferences') && 'hidden')}>
                  <div className={settingsPanelHead('', true)}>
                    <h3 className="font-bold text-base sm:text-lg flex items-center gap-1.5">
                      <Type size={16} className="shrink-0 text-gray-500" strokeWidth={2} />
                      Typography
                    </h3>
                  </div>
                  <div className="p-4 sm:p-6 space-y-5">
                    <div className="space-y-2">
                      <p className="font-semibold text-sm">Font family</p>
                      <p className="text-xs text-gray-500 leading-relaxed">
                        Sans faces with similar metrics so dense tables stay aligned.
                      </p>
                      <div className="grid grid-cols-3 gap-1 rounded-xl bg-gray-100 p-1">
                        {DESKTOP_FONT_FAMILIES.map(f => (
                          <button
                            key={f.id}
                            type="button"
                            title={f.why}
                            onClick={() => {
                              setDesktopFontFamily(f.id);
                              setDesktopFontFamilyState(f.id);
                            }}
                            className={cn(
                              'dg-compact box-border h-8 min-h-8 max-h-8 px-2 inline-flex items-center justify-center',
                              'rounded-lg text-[11px] font-bold leading-none transition-colors',
                              desktopFontFamily === f.id
                                ? 'bg-brand text-white shadow-sm'
                                : 'bg-transparent text-gray-600 hover:text-gray-900',
                            )}
                            style={{ fontFamily: f.stack }}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <p className="font-semibold text-sm">Font size</p>
                      <p className="text-xs text-gray-500 leading-relaxed">
                        Scales the whole desktop type system (0.9× / 1× / 1.1×). Hierarchy stays proportional.
                      </p>
                      <div className="grid grid-cols-3 gap-1 rounded-xl bg-gray-100 p-1">
                        {DESKTOP_FONT_DENSITIES.map(d => (
                          <button
                            key={d.id}
                            type="button"
                            title={d.hint}
                            onClick={() => {
                              setDesktopFontDensity(d.id);
                              setDesktopFontDensityState(d.id);
                            }}
                            className={cn(
                              'dg-compact box-border h-8 min-h-8 max-h-8 px-2 inline-flex items-center justify-center',
                              'rounded-lg text-[11px] font-bold leading-none transition-colors',
                              desktopFontDensity === d.id
                                ? 'bg-brand text-white shadow-sm'
                                : 'bg-transparent text-gray-600 hover:text-gray-900',
                            )}
                          >
                            {d.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div
                      className="rounded-xl border border-[var(--dg-card-border)] bg-[var(--dg-input)]/40 px-4 py-3"
                      aria-hidden
                    >
                      <p className="text-[10px] font-bold dg-faint uppercase tracking-wider mb-1">Preview</p>
                      <p className="text-lg font-bold dg-ink leading-tight">Heading · Vendor ledger</p>
                      <p className="text-sm dg-muted mt-0.5">Body copy stays readable in glass cards and sidebars.</p>
                      <p className="text-xs dg-faint mt-1 font-mono">INV-1042 · ₹12,480.00</p>
                    </div>
                  </div>
                </div>
              )}

              <div className={cn(settingsPanel('mb-4'), !showTab('preferences') && 'hidden')}>
                <div className={settingsPanelHead('', true)}>
                  <h3 className="font-bold text-base sm:text-lg">Notifications</h3>
                </div>
                <div className="p-4 sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-sm">Notification sound</p>
                      <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">
                        Soft chime for important alerts. You can also mute from the Bell menu.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={notifSoundOn}
                      aria-label="Notification sound"
                      onClick={() => {
                        const scope = `${session.getTenantId() || 't'}:${user?.id || 'u'}`;
                        const next = !notifSoundOn;
                        localStorage.setItem(`dg_notif_mute:${scope}`, next ? '0' : '1');
                        setNotifSoundOn(next);
                        toast(next ? 'Notification sound on' : 'Notification sound muted', 'success');
                      }}
                      className={cn(
                        'dg-compact relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors mt-0.5',
                        notifSoundOn ? 'bg-brand' : 'bg-gray-300',
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          'pointer-events-none block h-6 w-6 rounded-full shadow-md transition-transform',
                          notifSoundOn ? 'translate-x-5' : 'translate-x-0',
                        )}
                        style={{ backgroundColor: '#FFFFFF' }}
                      />
                    </button>
                  </div>
                </div>
              </div>

              <div className={cn(settingsPanel(), !showTab('whatsapp') && 'hidden')}>
                <div className={settingsPanelHead('', true)}>
                  <h3 className="font-bold text-base sm:text-lg flex items-center gap-1.5">
                    <MessageCircle size={16} className="shrink-0 text-gray-500" strokeWidth={2} />
                    {st('settings.whatsappAutoSend')}
                  </h3>
                </div>
                <div className="p-4 sm:p-6 space-y-4">
                  <p className="text-xs text-gray-500">
                    Automatically sends a WhatsApp message via your connected session after each event. Requires
                    WhatsApp to be connected (Connect tab).
                  </p>
                  {(
                    [
                      ['sale', 'After sale', 'Sends invoice PDF to the customer when a sale is recorded'],
                      ['salary', 'After salary payment', "Sends a salary slip message to the staff member's WhatsApp"],
                      [
                        'payment',
                        'After vendor payment',
                        'Sends a payment receipt to the vendor when a payment is recorded',
                      ],
                    ] as [keyof NonNullable<typeof user>['waAutoSettings'] & string, string, string][]
                  ).map(([key, label, description]) => {
                    const enabled =
                      user?.waAutoSettings?.[key as 'sale' | 'salary' | 'payment'] ??
                      (key === 'sale' ? !!user?.autoWhatsapp : false);
                    return (
                      <div key={key} className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-sm">{label}</p>
                          <p className="text-xs text-gray-400 mt-0.5">{description}</p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          aria-label={label}
                          onClick={() => {
                            if (!user) return;
                            const current = user.waAutoSettings ?? {
                              sale: !!user.autoWhatsapp,
                              salary: false,
                              payment: false,
                            };
                            const next = { ...current, [key]: !enabled };
                            const updated = {
                              ...user,
                              waAutoSettings: next,
                              ...(key === 'sale' ? { autoWhatsapp: !enabled } : {}),
                            };
                            api.settings
                              .updateProfile(user.id, {
                                waAutoSettings: next,
                                ...(key === 'sale' ? { autoWhatsapp: !enabled } : {}),
                              } as Record<string, unknown>)
                              .then(u => {
                                session.setUser({ ...updated, ...u });
                                onUserChange({ ...updated, ...u });
                                toast(`${label} auto-send ${!enabled ? 'enabled' : 'disabled'}`, 'success');
                              })
                              .catch(err => toast(err instanceof Error ? err.message : 'Failed', 'error'));
                          }}
                          className={cn(
                            'dg-compact relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors mt-0.5',
                            enabled ? 'bg-brand' : 'bg-gray-300',
                          )}
                        >
                          <span
                            aria-hidden
                            className={cn(
                              'pointer-events-none block h-6 w-6 rounded-full shadow-md transition-transform',
                              enabled ? 'translate-x-5' : 'translate-x-0',
                            )}
                            style={{ backgroundColor: '#FFFFFF' }}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {(showBugReport || showDesktopModeSwitch) && (
                <div className={cn(settingsPanel(), !showTab('preferences') && 'hidden')}>
                  <div className={settingsPanelHead('', true)}>
                    <h3 className="font-bold text-base sm:text-lg flex items-center gap-1.5">
                      <Bug size={16} className="shrink-0 text-gray-500" strokeWidth={2} />
                      Help
                    </h3>
                  </div>
                  <div className="p-4 sm:p-6 space-y-3">
                    {showBugReport && (
                      <>
                        <p className="text-xs sm:text-sm text-gray-500 leading-relaxed">
                          Share a bug report with support. Includes app version, device info, and recent errors — not
                          your password
                          {serviceMobile ? ' or full license key' : ''}.
                        </p>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const how = await shareBugReport();
                              toast(bugReportFeedbackMessage(how), 'success');
                            } catch (e) {
                              toast((e as Error).message || 'Could not create bug report', 'error');
                            }
                          }}
                          className="dg-compact w-full h-10 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl text-sm font-bold bg-gray-900 text-white hover:bg-gray-800"
                        >
                          <Bug size={15} className="shrink-0" />
                          Share bug report
                        </button>
                      </>
                    )}
                    {showDesktopModeSwitch && (
                      <div className={cn(showBugReport && 'pt-2 border-t border-gray-100')}>
                        <p className="text-xs sm:text-sm text-gray-500 leading-relaxed mb-3">
                          This computer is set to <strong className="text-gray-700">{desktopModeLabel()}</strong>.
                          Change to Online (cloud) or Offline (on this computer) — the app restarts and asks again.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            void requestChangeDesktopMode();
                          }}
                          className="dg-compact w-full h-10 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl text-sm font-bold border border-gray-200 text-gray-800 hover:bg-gray-50"
                        >
                          Change Online / Offline mode…
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Communication (WhatsApp + Email) - Admin only */}
              {isAdmin && (
                <>
                  <div className={cn(settingsPanel(), !showTab('whatsapp') && 'hidden')}>
                    <div className={settingsPanelHead('', true)}>
                      <h3 className="font-bold text-base sm:text-lg flex items-center gap-1.5">
                        <MessageCircle size={16} className="shrink-0 text-gray-500" />
                        WhatsApp
                      </h3>
                    </div>
                    <div className="p-4 sm:p-6">
                      <WhatsAppWebPanel />
                    </div>
                  </div>
                  <div className={cn(settingsPanel(), !showTab('whatsapp') && 'hidden')}>
                    <div className={settingsPanelHead('', true)}>
                      <h3 className="font-bold text-base sm:text-lg flex items-center gap-1.5">
                        <Mail size={16} className="shrink-0 text-gray-500" />
                        Email
                      </h3>
                    </div>
                    <div className="p-4 sm:p-6">
                      <EmailSettingsPanel />
                    </div>
                  </div>
                </>
              )}

              {/* Data Management - Admin only */}
              {isAdmin && (
                <div className={cn(settingsPanel(), !showTab('data') && 'hidden')}>
                  <div className={settingsPanelHead('', true)}>
                    <h3 className="font-bold text-base sm:text-lg flex items-center gap-1.5">
                      <HardDrive size={16} className="shrink-0 text-gray-500" strokeWidth={2} />
                      {st('settings.dataManagement')}
                    </h3>
                  </div>
                  <div className="p-4 sm:p-6 space-y-3">
                    {mobileApp && (
                      <p className="text-xs sm:text-sm text-gray-500 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2.5 leading-relaxed">
                        {serviceMobile ? (
                          <>
                            Backups stay on <strong className="text-gray-700">your phone</strong> (and your Gmail if you
                            send them). Dhandho does not store your business data in the cloud.{' '}
                          </>
                        ) : null}
                        Files are saved under <strong className="text-gray-700">Documents/Dhandho</strong> on this phone
                        (backups, invoices, bug reports).
                      </p>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={backupBusy || restoreBusy}
                        onClick={async () => {
                          if (backupBusy || restoreBusy) return;
                          setBackupBusy(true);
                          toast('Backup started…', 'info');
                          try {
                            if (serviceMobile) {
                              const { filename, path } = await exportLocalBackupNow({
                                openMail: Boolean(backupSettings?.email),
                              });
                              const where = path || `Documents/Dhandho/backups/${filename}`;
                              toast(`Backup done — saved to ${where}`, 'success');
                              setBackupSettings(prev =>
                                prev ? { ...prev, lastBackupAt: new Date().toISOString() } : prev,
                              );
                              return;
                            }
                            const r = await fetch('/api/backup', {
                              headers: backupApiHeaders(),
                            });
                            if (!r.ok) throw new Error(await backupApiErrorMessage(r, 'Backup failed'));
                            const blob = await r.blob();
                            const filename = `backup-${new Date().toISOString().slice(0, 10)}.json`;
                            if (isNativeCapacitor()) {
                              const saved = await saveDhandhoFile({
                                subdir: 'backups',
                                filename,
                                data: await blob.text(),
                                encoding: 'utf8',
                              });
                              toast(`Backup done — saved to ${saved.relativePath}`, 'success');
                            } else {
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement('a');
                              a.href = url;
                              a.download = filename;
                              a.click();
                              URL.revokeObjectURL(url);
                              toast('Backup downloaded', 'success');
                            }
                            setBackupSettings(prev =>
                              prev ? { ...prev, lastBackupAt: new Date().toISOString() } : prev,
                            );
                          } catch (e) {
                            toast((e as Error).message, 'error');
                            void reportActionFailed('backup.export', e);
                          } finally {
                            setBackupBusy(false);
                          }
                        }}
                        className="dg-compact w-full h-10 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl text-sm font-bold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
                      >
                        {backupBusy ? (
                          <span
                            className="w-4 h-4 shrink-0 border-2 border-white border-t-transparent rounded-full animate-spin"
                            aria-hidden
                          />
                        ) : (
                          <Download size={15} className="shrink-0" />
                        )}
                        {backupBusy
                          ? 'Backing up…'
                          : serviceMobile
                            ? st('settings.saveBackupFile')
                            : st('settings.downloadBackupNow')}
                      </button>
                      <label
                        className={cn(
                          'dg-compact w-full h-10 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl text-sm font-bold bg-amber-600 text-white hover:bg-amber-700 cursor-pointer',
                          (restoreBusy || backupBusy) && 'opacity-60 pointer-events-none',
                        )}
                      >
                        {restoreBusy ? (
                          <span
                            className="w-4 h-4 shrink-0 border-2 border-white border-t-transparent rounded-full animate-spin"
                            aria-hidden
                          />
                        ) : (
                          <Upload size={15} className="shrink-0" />
                        )}
                        {restoreBusy ? `Restoring… ${restorePct?.percent ?? 0}%` : st('settings.restoreBackup')}
                        <input
                          type="file"
                          accept=".json"
                          className="hidden"
                          disabled={restoreBusy || backupBusy}
                          onChange={async e => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            if (
                              !(await confirm({
                                title: 'Restore Backup',
                                message:
                                  'This will REPLACE all your current data with the backup. This cannot be undone.',
                                confirmLabel: 'Restore',
                                variant: 'danger',
                              }))
                            ) {
                              e.target.value = '';
                              return;
                            }
                            setRestoreBusy(true);
                            setRestorePct(restoreProgress('reading', 0));
                            toast('Restore started…', 'info');
                            const report = (p: RestoreProgress) => setRestorePct(p);
                            try {
                              if (serviceMobile) {
                                const r = await restoreFromLocalBackupFile(file, report);
                                if (!r.ok) throw new Error(r.error || 'Restore failed');
                                setRestorePct(restoreProgress('done', 100));
                                toast('Backup restored — reloading…', 'success');
                                setTimeout(() => window.location.reload(), 600);
                                return;
                              }
                              // Online / Cap Cloud: stage-mapped % (server has no stream)
                              report(restoreProgress('reading', 10));
                              const text = await file.text();
                              report(restoreProgress('validating', 25));
                              const data = JSON.parse(text);
                              if (!data?._meta) throw new Error('Invalid backup file — missing _meta header');
                              report(restoreProgress('uploading', 40));
                              const r = await fetch('/api/backup/restore', {
                                method: 'POST',
                                headers: backupApiHeaders({ 'Content-Type': 'application/json' }),
                                body: text,
                              });
                              const result = await r.json();
                              if (!r.ok) throw new Error(result.error || 'Restore failed');
                              report(restoreProgress('done', 100));
                              toast(
                                `Restored ${result.restored} records from ${data._meta?.companyName || 'backup'}`,
                                'success',
                              );
                              setTimeout(() => window.location.reload(), 600);
                            } catch (err) {
                              toast((err as Error).message, 'error');
                            } finally {
                              setRestoreBusy(false);
                              setRestorePct(null);
                              e.target.value = '';
                            }
                          }}
                        />
                      </label>
                    </div>
                    {restorePct && (
                      <PercentProgressBar
                        percent={restorePct.percent}
                        label={restorePct.label}
                        barClassName="bg-amber-500"
                      />
                    )}
                    {backupSettings?.lastBackupAt && (
                      <p className="text-[11px] text-gray-400">
                        Last backup: {new Date(backupSettings.lastBackupAt).toLocaleString('en-IN')}
                      </p>
                    )}
                    {/* Export to other formats */}
                    {!serviceMobile && (
                      <div className="pt-2 border-t border-gray-100">
                        <p className="text-xs text-gray-400 mb-2 font-medium uppercase tracking-wide">Export to</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {[
                            {
                              label: 'Miracle (ZIP)',
                              endpoint: '/api/backup/miracle',
                              ext: 'zip',
                              color: 'bg-purple-600 hover:bg-purple-700',
                            },
                            {
                              label: 'Tally (XML)',
                              endpoint: '/api/backup/tally',
                              ext: 'xml',
                              color: 'bg-emerald-700 hover:bg-emerald-800',
                            },
                          ].map(({ label, endpoint, ext, color }) => (
                            <button
                              key={endpoint}
                              type="button"
                              onClick={async () => {
                                try {
                                  const r = await fetch(endpoint, {
                                    headers: backupApiHeaders(),
                                  });
                                  if (!r.ok) throw new Error(await backupApiErrorMessage(r, 'Export failed'));
                                  const blob = await r.blob();
                                  const filename = `export-${ext === 'zip' ? 'miracle' : 'tally'}-${new Date().toISOString().slice(0, 10)}.${ext}`;
                                  const url = URL.createObjectURL(blob);
                                  const a = document.createElement('a');
                                  a.href = url;
                                  a.download = filename;
                                  a.click();
                                  URL.revokeObjectURL(url);
                                  toast(`${label} downloaded`, 'success');
                                } catch (e) {
                                  toast((e as Error).message, 'error');
                                }
                              }}
                              className={`dg-compact w-full h-10 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl text-sm font-bold text-white ${color}`}
                            >
                              <Download size={15} className="shrink-0" />
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="border-t border-gray-100 pt-3 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <span className="text-sm font-bold">Auto Backup</span>
                          {serviceMobile ? (
                            <p className="text-xs text-gray-400 mt-0.5 leading-relaxed">
                              Saves a file on this phone (daily / weekly / monthly). Optional Gmail opens your mail app
                              — we never upload your data.
                            </p>
                          ) : (
                            <p className="text-xs text-gray-400 mt-0.5 leading-relaxed">
                              Preference only for now — the cloud server does not run a scheduled backup job yet. Use{' '}
                              <strong className="font-semibold text-gray-500">Export now</strong> for a tenant JSON
                              copy; database backups come from your host (Render Postgres) when you upgrade off the free
                              plan.
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={backupSettings?.enabled ?? false}
                          aria-label="Auto Backup"
                          onClick={async () => {
                            const enabled = !(backupSettings?.enabled ?? false);
                            const freq = backupSettings?.frequency || (serviceMobile ? 'daily' : 'weekly');
                            try {
                              const r = await api.backup.updateSettings({
                                enabled,
                                frequency: freq,
                                intervalDays: backupSettings?.intervalDays,
                                email: backupSettings?.email || undefined,
                              });
                              setBackupSettings(prev => ({
                                enabled: r.enabled,
                                frequency: r.frequency,
                                intervalDays: r.intervalDays,
                                email: r.email,
                                lastBackupAt: prev?.lastBackupAt ?? null,
                              }));
                              toast(enabled ? 'Auto backup enabled' : 'Auto backup disabled', 'success');
                            } catch (err) {
                              toast((err as Error).message, 'error');
                            }
                          }}
                          className={cn(
                            'dg-compact relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors',
                            backupSettings?.enabled ? 'bg-brand' : 'bg-gray-300',
                          )}
                        >
                          <span
                            aria-hidden
                            className={cn(
                              'pointer-events-none block h-6 w-6 rounded-full shadow-md transition-transform',
                              backupSettings?.enabled ? 'translate-x-5' : 'translate-x-0',
                            )}
                            style={{ backgroundColor: '#FFFFFF' }}
                          />
                        </button>
                      </div>
                      {backupSettings?.enabled && (
                        <div className="space-y-3 rounded-xl bg-gray-50 p-3 sm:p-4">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="text-xs font-bold text-gray-400 uppercase tracking-wide block mb-1.5">
                                Frequency
                              </label>
                              <select
                                value={
                                  serviceMobile && !['daily', 'weekly', 'monthly'].includes(backupSettings.frequency)
                                    ? 'daily'
                                    : backupSettings.frequency
                                }
                                onChange={async e => {
                                  const freq = e.target.value;
                                  const days =
                                    freq === 'daily'
                                      ? 1
                                      : freq === 'weekly'
                                        ? 7
                                        : freq === 'monthly'
                                          ? 30
                                          : backupSettings.intervalDays;
                                  try {
                                    const r = await api.backup.updateSettings({
                                      enabled: true,
                                      frequency: freq,
                                      intervalDays: days,
                                      email: backupSettings.email || undefined,
                                    });
                                    setBackupSettings(prev => ({
                                      enabled: r.enabled,
                                      frequency: r.frequency,
                                      intervalDays: r.intervalDays,
                                      email: r.email,
                                      lastBackupAt: prev?.lastBackupAt ?? null,
                                    }));
                                    toast('Backup frequency updated', 'success');
                                  } catch (err) {
                                    toast((err as Error).message, 'error');
                                  }
                                }}
                                className="w-full h-10 px-3 border border-gray-200 rounded-xl text-sm font-medium bg-white"
                              >
                                <option value="daily">Daily</option>
                                <option value="weekly">Weekly</option>
                                <option value="monthly">Monthly</option>
                                {!serviceMobile && <option value="custom">Custom</option>}
                              </select>
                            </div>
                            {!serviceMobile && backupSettings.frequency === 'custom' && (
                              <div>
                                <label className="text-xs font-bold text-gray-400 uppercase tracking-wide block mb-1.5">
                                  Every N days
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  max={365}
                                  value={backupSettings.intervalDays}
                                  onBlur={async e => {
                                    const days = Math.max(1, parseInt(e.target.value) || 7);
                                    try {
                                      const r = await api.backup.updateSettings({
                                        enabled: true,
                                        frequency: 'custom',
                                        intervalDays: days,
                                        email: backupSettings.email || undefined,
                                      });
                                      setBackupSettings(prev => ({
                                        enabled: r.enabled,
                                        frequency: r.frequency,
                                        intervalDays: r.intervalDays,
                                        email: r.email,
                                        lastBackupAt: prev?.lastBackupAt ?? null,
                                      }));
                                    } catch {}
                                  }}
                                  onChange={e =>
                                    setBackupSettings(prev =>
                                      prev ? { ...prev, intervalDays: parseInt(e.target.value) || 7 } : prev,
                                    )
                                  }
                                  className="w-full h-10 px-3 border border-gray-200 rounded-xl text-sm font-medium bg-white"
                                />
                              </div>
                            )}
                          </div>
                          <div>
                            <label className="text-xs font-bold text-gray-400 uppercase tracking-wide block mb-1.5">
                              {serviceMobile ? 'Gmail (optional)' : 'Email backup to (optional)'}
                            </label>
                            <input
                              type="email"
                              value={backupSettings.email || ''}
                              placeholder="you@gmail.com"
                              onBlur={async e => {
                                try {
                                  const r = await api.backup.updateSettings({
                                    enabled: true,
                                    frequency: backupSettings.frequency,
                                    intervalDays: backupSettings.intervalDays,
                                    email: e.target.value || undefined,
                                  });
                                  setBackupSettings(prev => ({
                                    enabled: r.enabled,
                                    frequency: r.frequency,
                                    intervalDays: r.intervalDays,
                                    email: r.email,
                                    lastBackupAt: prev?.lastBackupAt ?? null,
                                  }));
                                } catch {}
                              }}
                              onChange={e =>
                                setBackupSettings(prev => (prev ? { ...prev, email: e.target.value } : prev))
                              }
                              className="w-full h-10 px-3 border border-gray-200 rounded-xl text-sm font-medium bg-white"
                            />
                            {serviceMobile && (
                              <p className="text-[11px] text-gray-400 mt-1">
                                Opens your mail app — we never upload data.
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Payment reminders — non-service Distribution / Vendor Finance only */}
              {isAdmin && showVendorReminders && reminderSettings && (
                <div className={cn(settingsPanel(), !showTab('whatsapp') && 'hidden')}>
                  <div className={settingsPanelHead('', true)}>
                    <h3 className="font-bold text-base sm:text-lg flex items-center gap-1.5">
                      <MessageCircle size={16} className="shrink-0 text-gray-500" strokeWidth={2} />
                      Payment Reminders
                    </h3>
                  </div>
                  <div className="p-4 sm:p-6 space-y-4">
                    <p className="text-xs sm:text-sm text-gray-500 leading-relaxed">
                      Controls WhatsApp “Remind payment” / “Remind all” on Distribution and Vendor Finance. Recommended
                      cadence for distributors:{' '}
                      <strong className="font-semibold text-gray-600">every 7 or 15 days</strong>. Auto-send needs a
                      server job later — for now the app skips vendors still inside the cadence window (uses last
                      reminded date).
                    </p>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span className="text-sm font-bold">Enable reminders</span>
                        <p className="text-xs text-gray-400 mt-0.5">Master switch for reminder buttons and due list</p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={reminderSettings.enabled}
                        aria-label="Enable payment reminders"
                        disabled={reminderSaving}
                        onClick={() => void saveReminderSettings({ enabled: !reminderSettings.enabled })}
                        className={cn(
                          'dg-compact relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors',
                          reminderSettings.enabled ? 'bg-brand' : 'bg-gray-300',
                        )}
                      >
                        <span
                          aria-hidden
                          className={cn(
                            'pointer-events-none block h-6 w-6 rounded-full shadow-md transition-transform',
                            reminderSettings.enabled ? 'translate-x-5' : 'translate-x-0',
                          )}
                          style={{ backgroundColor: '#FFFFFF' }}
                        />
                      </button>
                    </div>
                    {reminderSettings.enabled && (
                      <div className="space-y-3 rounded-xl bg-gray-50 p-3 sm:p-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="text-xs font-bold text-gray-400 uppercase tracking-wide block mb-1.5">
                              Remind only if due above (₹)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step={100}
                              value={reminderSettings.minDueAmount}
                              disabled={reminderSaving}
                              onChange={e =>
                                setReminderSettings(prev =>
                                  prev ? { ...prev, minDueAmount: Math.max(0, Number(e.target.value) || 0) } : prev,
                                )
                              }
                              onBlur={() => void saveReminderSettings({ minDueAmount: reminderSettings.minDueAmount })}
                              className="w-full h-10 px-3 border border-gray-200 rounded-xl text-sm font-medium bg-white"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-bold text-gray-400 uppercase tracking-wide block mb-1.5">
                              Reminder cadence
                            </label>
                            <select
                              value={reminderCadenceSelect}
                              disabled={reminderSaving}
                              onChange={e => {
                                const val = e.target.value;
                                setReminderCadenceSelect(val);
                                if (val !== 'custom') {
                                  void saveReminderSettings({
                                    cadenceDays: resolveCadenceDays(val, reminderCustomDays),
                                  });
                                }
                              }}
                              className="w-full h-10 px-3 border border-gray-200 rounded-xl text-sm font-medium bg-white"
                            >
                              <option value="7">Every 7 days (weekly)</option>
                              <option value="15">Every 15 days</option>
                              <option value="30">Every 30 days (monthly)</option>
                              <option value="custom">Custom days…</option>
                            </select>
                          </div>
                        </div>
                        {reminderCadenceSelect === 'custom' && (
                          <div className="max-w-xs">
                            <label className="text-xs font-bold text-gray-400 uppercase tracking-wide block mb-1.5">
                              Custom interval (days)
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={365}
                              value={reminderCustomDays}
                              disabled={reminderSaving}
                              onChange={e => setReminderCustomDays(Math.max(1, parseInt(e.target.value, 10) || 1))}
                              onBlur={() =>
                                void saveReminderSettings({
                                  cadenceDays: resolveCadenceDays('custom', reminderCustomDays),
                                })
                              }
                              className="w-full h-10 px-3 border border-gray-200 rounded-xl text-sm font-medium bg-white"
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {user && (
                <div className={cn(settingsPanel(), !showTab('guide') && 'hidden')}>
                  <div className={settingsPanelHead('', true)}>
                    <h3 className="font-bold text-base sm:text-lg flex items-center gap-1.5">
                      <BookOpen size={16} className="shrink-0 text-gray-500" strokeWidth={2} />
                      {st('settings.howToGuide')}
                    </h3>
                  </div>
                  <UserGuidePanel />
                </div>
              )}

              {/* User Management - Admin only (hidden on offline mobile) */}
              {isAdmin && !serviceMobile && (
                <div className={cn(settingsPanel(), !showTab('users') && 'hidden')}>
                  <div className={settingsPanelHead('flex items-center justify-between gap-3')}>
                    <div>
                      <h3 className="font-bold text-lg flex items-center gap-2">
                        <UserCog size={20} /> {st('settings.userManagement')}
                      </h3>
                      <p className="text-xs text-gray-400 mt-1">
                        {planMaxUsers === -1
                          ? `${activeUserCount} user${activeUserCount === 1 ? '' : 's'} · plan: unlimited`
                          : `${activeUserCount} of ${planMaxUsers} users on plan`}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={atUserCap}
                      title={atUserCap ? 'Plan user limit reached — contact Dhandho to upgrade' : undefined}
                      onClick={() => setAddUserOpen(true)}
                      className="flex items-center gap-2 px-4 py-2 bg-brand text-white rounded-xl text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <UserPlus size={16} /> {st('settings.addUser')}
                    </button>
                  </div>
                  {atUserCap && (
                    <p className="px-6 pt-3 text-xs text-amber-600">
                      Plan limit reached: your plan allows {planMaxUsers} users. Contact Dhandho to upgrade and add
                      more.
                    </p>
                  )}
                  <div className="p-6">
                    {usersLoading ? (
                      <div className="py-8">
                        <LoadingSpinner />
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left">
                          <thead>
                            <tr className="text-xs font-bold text-gray-400 uppercase border-b border-gray-50">
                              <th className="px-4 py-3">Name</th>
                              <th className="px-4 py-3">Email</th>
                              <th className="px-4 py-3">Role</th>
                              {branchesList.length > 0 && <th className="px-4 py-3">Branch</th>}
                              <th className="px-4 py-3">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {users
                              .filter(u => u && !isSoftDeletedUser(u))
                              .map(u => (
                                <tr key={u.id} className="hover:bg-gray-50">
                                  <td className="px-4 py-3 font-medium">{u.name || '—'}</td>
                                  <td className="px-4 py-3 text-sm text-gray-600">{u.email || '—'}</td>
                                  <td className="px-4 py-3">
                                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">
                                      {u.role ?? 'Staff'}
                                    </span>
                                  </td>
                                  {branchesList.length > 0 && (
                                    <td className="px-4 py-3 text-sm text-gray-600">
                                      {branchesList.find(b => b.id === (u as Record<string, unknown>).branchId)?.name ??
                                        'Head Office'}
                                    </td>
                                  )}
                                  <td className="px-4 py-3">
                                    {u.id === user?.id ? (
                                      <span className="text-xs text-gray-400">You</span>
                                    ) : (
                                      <div className="flex items-center gap-3">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditUserTarget(u);
                                            setEditUserForm({
                                              role: u.role ?? 'Staff',
                                              permissions: (u.permissions &&
                                              typeof u.permissions === 'object' &&
                                              !Array.isArray(u.permissions)
                                                ? u.permissions
                                                : ROLE_PRESETS[u.role ?? 'Staff'] || ROLE_PRESETS.Staff) as Record<
                                                string,
                                                string
                                              >,
                                              vendorId: ((u as Record<string, unknown>).vendorId as string) ?? '',
                                              branchId: ((u as Record<string, unknown>).branchId as string) ?? '',
                                            });
                                          }}
                                          className="text-sm font-bold text-brand hover:underline flex items-center gap-1"
                                        >
                                          <Shield size={14} /> Permissions
                                        </button>
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            if (
                                              !(await confirm({
                                                title: 'Delete user?',
                                                message: `${u.name || 'This user'} will be anonymized and cannot log in.`,
                                                confirmLabel: 'Delete',
                                                variant: 'danger',
                                              }))
                                            )
                                              return;
                                            try {
                                              await api.admin.deleteUser(u.id);
                                              setUsers(prev => prev.filter(x => x.id !== u.id));
                                              toast('User deleted', 'success');
                                            } catch (err) {
                                              toast(err instanceof Error ? err.message : 'Failed', 'error');
                                            }
                                          }}
                                          className="text-sm font-bold text-rose-600 hover:underline flex items-center gap-1"
                                        >
                                          <Trash2 size={14} /> Delete
                                        </button>
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              ))}
                          </tbody>{' '}
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Add User Modal */}
      <AnimatePresence>
        {addUserOpen && user && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/40" onClick={() => setAddUserOpen(false)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="relative bg-white w-full max-w-lg rounded-2xl shadow-xl overflow-hidden max-h-[90vh] overflow-y-auto"
            >
              <div className="p-6">
                <h3 className="text-xl font-bold mb-4">Create New User</h3>
                <form onSubmit={handleAddUser} className="space-y-4">
                  <div>
                    <label htmlFor="settings-field-32" className="text-xs font-bold text-gray-400 uppercase block mb-1">
                      Name
                    </label>
                    <input
                      id="settings-field-32"
                      required
                      value={addUserForm.name}
                      onChange={e => setAddUserForm({ ...addUserForm, name: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand"
                    />
                  </div>
                  <div>
                    <label htmlFor="settings-field-33" className="text-xs font-bold text-gray-400 uppercase block mb-1">
                      Email
                    </label>
                    <input
                      id="settings-field-33"
                      type="email"
                      required
                      value={addUserForm.email}
                      onChange={e => setAddUserForm({ ...addUserForm, email: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand"
                    />
                  </div>
                  <div>
                    <label htmlFor="settings-field-34" className="text-xs font-bold text-gray-400 uppercase block mb-1">
                      Password
                    </label>
                    <input
                      id="settings-field-34"
                      type="password"
                      required
                      minLength={8}
                      value={addUserForm.password}
                      onChange={e => setAddUserForm({ ...addUserForm, password: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand"
                      placeholder="Min 8 characters"
                    />
                    {addUserForm.password && addUserForm.password.length < 8 && (
                      <p className="text-[10px] text-rose-500 mt-0.5">Password must be at least 8 characters</p>
                    )}
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Role (preset)</label>
                    <select
                      value={addUserForm.role}
                      onChange={e => {
                        const r = e.target.value;
                        setAddUserForm({
                          ...addUserForm,
                          role: r,
                          permissions: { ...(ROLE_PRESETS[r] || ROLE_PRESETS.Staff) },
                        });
                      }}
                      className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand"
                    >
                      <option>Admin</option>
                      <option>Manager</option>
                      <option>Staff</option>
                      <option>Accountant</option>
                      {getBusinessConfig().features.hospitality && (
                        <>
                          <option value="Waiter">Waiter</option>
                          <option value="Host">Host (Queue)</option>
                          <option value="Kitchen">Kitchen</option>
                        </>
                      )}
                      <option>Warehouse</option>
                      <option>Vendor</option>
                    </select>
                  </div>
                  {addUserForm.role === 'Vendor' && (
                    <div>
                      <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Vendor (required)</label>
                      <select
                        required
                        value={addUserForm.vendorId}
                        onChange={e => setAddUserForm({ ...addUserForm, vendorId: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand"
                      >
                        <option value="">Select vendor</option>
                        {vendors.map(v => (
                          <option key={v.id} value={v.id}>
                            {v.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {branchesList.length > 0 && (
                    <div>
                      <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Branch</label>
                      <select
                        value={addUserForm.branchId}
                        onChange={e => setAddUserForm({ ...addUserForm, branchId: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand"
                      >
                        <option value="">Head Office (all branches)</option>
                        {branchesList.map(b => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="text-xs font-bold text-gray-400 uppercase block mb-2">Tab Permissions</label>
                    <div className="border border-gray-200 rounded-lg overflow-x-auto">
                      <table className="w-full text-sm min-w-[480px]">
                        <thead>
                          <tr className="bg-gray-50 text-[10px] font-bold text-gray-400 uppercase">
                            <th className="text-left px-3 py-2">Module</th>
                            <th className="text-center px-2 py-2">Hidden</th>
                            <th className="text-center px-2 py-2" title="See and print — no create/edit/delete">
                              Read
                            </th>
                            <th className="text-center px-2 py-2" title="Create, edit, delete, and print">
                              Write
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {visiblePermissionModules(filledTabConfig).map(p => (
                            <tr key={p.id} className="hover:bg-gray-50">
                              <td className="px-3 py-1.5 text-sm">{p.label}</td>
                              {PERMISSION_UI_LEVELS.map(({ id: level, label }) => {
                                const disabled = settingsLevelDisabled(p.id, level, addUserForm.role);
                                const selected = permissionUiSelected(addUserForm.permissions[p.id], level);
                                return (
                                  <td key={level} className="text-center px-2 py-1.5">
                                    <input
                                      type="radio"
                                      name={`perm-add-${p.id}`}
                                      aria-label={`${p.label} ${label}`}
                                      disabled={disabled}
                                      title={
                                        disabled
                                          ? 'Write access to Settings requires the Admin role'
                                          : level === 'view'
                                            ? 'Read: view and print only'
                                            : level === 'full'
                                              ? 'Write: create, edit, delete, print'
                                              : 'Hidden: not in menu'
                                      }
                                      checked={selected}
                                      onChange={() =>
                                        setAddUserForm({
                                          ...addUserForm,
                                          permissions: { ...addUserForm.permissions, [p.id]: level },
                                        })
                                      }
                                      onClick={() => {
                                        if (disabled) return;
                                        if (selected && level !== 'hidden') {
                                          setAddUserForm({
                                            ...addUserForm,
                                            permissions: { ...addUserForm.permissions, [p.id]: 'hidden' },
                                          });
                                        }
                                      }}
                                      className="text-brand disabled:opacity-40"
                                    />
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setAddUserOpen(false)}
                      className="flex-1 py-2 border rounded-lg font-medium"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={userSubmitting}
                      className="flex-1 py-2 bg-brand text-white rounded-lg font-bold"
                    >
                      {userSubmitting ? 'Creating...' : 'Create User'}
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </div>
        )}
        {editUserTarget && user && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/40" onClick={() => setEditUserTarget(null)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="relative bg-white w-full max-w-lg rounded-2xl shadow-xl overflow-hidden max-h-[90vh] overflow-y-auto"
            >
              <div className="p-6">
                <h3 className="text-xl font-bold mb-4">Edit Permissions: {editUserTarget.name}</h3>
                <form onSubmit={handleEditUser} className="space-y-4">
                  <div>
                    <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Role (preset)</label>
                    <select
                      value={editUserForm.role}
                      onChange={e => {
                        const r = e.target.value;
                        setEditUserForm({
                          ...editUserForm,
                          role: r,
                          permissions: { ...(ROLE_PRESETS[r] || ROLE_PRESETS.Staff) },
                        });
                      }}
                      className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand"
                    >
                      <option>Admin</option>
                      <option>Manager</option>
                      <option>Staff</option>
                      <option>Accountant</option>
                      {getBusinessConfig().features.hospitality && (
                        <>
                          <option value="Waiter">Waiter</option>
                          <option value="Host">Host (Queue)</option>
                          <option value="Kitchen">Kitchen</option>
                        </>
                      )}
                      <option>Warehouse</option>
                      <option>Vendor</option>
                    </select>
                  </div>
                  {editUserForm.role === 'Vendor' && (
                    <div>
                      <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Vendor (required)</label>
                      <select
                        required
                        value={editUserForm.vendorId}
                        onChange={e => setEditUserForm({ ...editUserForm, vendorId: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand"
                      >
                        <option value="">Select vendor</option>
                        {vendors.map(v => (
                          <option key={v.id} value={v.id}>
                            {v.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {branchesList.length > 0 && (
                    <div>
                      <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Branch</label>
                      <select
                        value={editUserForm.branchId}
                        onChange={e => setEditUserForm({ ...editUserForm, branchId: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-brand"
                      >
                        <option value="">Head Office (all branches)</option>
                        {branchesList.map(b => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="text-xs font-bold text-gray-400 uppercase block mb-2">Tab Permissions</label>
                    <div className="border border-gray-200 rounded-lg overflow-x-auto">
                      <table className="w-full text-sm min-w-[480px]">
                        <thead>
                          <tr className="bg-gray-50 text-[10px] font-bold text-gray-400 uppercase">
                            <th className="text-left px-3 py-2">Module</th>
                            <th className="text-center px-2 py-2">Hidden</th>
                            <th className="text-center px-2 py-2" title="See and print — no create/edit/delete">
                              Read
                            </th>
                            <th className="text-center px-2 py-2" title="Create, edit, delete, and print">
                              Write
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {visiblePermissionModules(filledTabConfig).map(p => (
                            <tr key={p.id} className="hover:bg-gray-50">
                              <td className="px-3 py-1.5 text-sm">{p.label}</td>
                              {PERMISSION_UI_LEVELS.map(({ id: level, label }) => {
                                const disabled = settingsLevelDisabled(p.id, level, editUserForm.role);
                                const selected = permissionUiSelected(editUserForm.permissions[p.id], level);
                                return (
                                  <td key={level} className="text-center px-2 py-1.5">
                                    <input
                                      type="radio"
                                      name={`perm-edit-${p.id}`}
                                      aria-label={`${p.label} ${label}`}
                                      disabled={disabled}
                                      title={
                                        disabled
                                          ? 'Write access to Settings requires the Admin role'
                                          : level === 'view'
                                            ? 'Read: view and print only'
                                            : level === 'full'
                                              ? 'Write: create, edit, delete, print'
                                              : 'Hidden: not in menu'
                                      }
                                      checked={selected}
                                      onChange={() =>
                                        setEditUserForm({
                                          ...editUserForm,
                                          permissions: { ...editUserForm.permissions, [p.id]: level },
                                        })
                                      }
                                      onClick={() => {
                                        if (disabled) return;
                                        if (selected && level !== 'hidden') {
                                          setEditUserForm({
                                            ...editUserForm,
                                            permissions: { ...editUserForm.permissions, [p.id]: 'hidden' },
                                          });
                                        }
                                      }}
                                      className="text-brand disabled:opacity-40"
                                    />
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditUserTarget(null)}
                      className="flex-1 py-2 border rounded-lg font-medium"
                    >
                      {st('common.cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={userSubmitting}
                      className="flex-1 py-2 bg-brand text-white rounded-lg font-bold"
                    >
                      {userSubmitting ? st('settings.saving') : st('common.save')}
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {!user && !desktopGlass && !capMobileSettings && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-center">
          <p className="text-amber-800 font-medium">
            Sign in to view and edit your personal information, contact details and company settings.
          </p>
        </div>
      )}
      {ConfirmRenderer}
    </motion.div>
  );
}
