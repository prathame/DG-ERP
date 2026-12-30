import { isPermissionModuleRelevant } from '../../../shared/tabPresets';
const ADMIN_ROLES = ['Admin', 'Super Admin'];

/** Soft-deleted (anonymized) rows — hide from Settings Users even if API lags. */
export function isSoftDeletedUser(u: { email?: string | null; name?: string | null }): boolean {
  const email = (u.email || '').toLowerCase();
  return email.startsWith('deleted-') && email.endsWith('@invalid.local');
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

export const ROLE_PRESETS: Record<string, Record<string, string>> = {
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
export const PERMISSION_UI_LEVELS = [
  { id: 'hidden' as const, label: 'Hidden' },
  { id: 'view' as const, label: 'Read' },
  { id: 'full' as const, label: 'Write' },
];

export function permissionUiSelected(stored: string | undefined, uiLevel: 'hidden' | 'view' | 'full'): boolean {
  const cur = stored || 'hidden';
  if (uiLevel === 'view') return cur === 'view' || cur === 'print';
  return cur === uiLevel;
}

/**
 * Permission modules relevant to this tenant: hides checkboxes for modules the business-type
 * preset doesn't use or that Super Admin turned off via tab_config (e.g. service tenants don't
 * offer Warranty / Rewards — those tabs don't exist for them either).
 */
export function visiblePermissionModules(
  tabConfig: Record<string, { visible?: boolean }>,
): { id: string; label: string }[] {
  return PERMISSION_LABELS.filter(p => isPermissionModuleRelevant(p.id, tabConfig));
}

/** Full Settings access (company/GST/bill/data/users) is Admin-only — see `isAdmin` gating below. */
export function settingsLevelDisabled(moduleId: string, level: string, role: string): boolean {
  return moduleId === 'settings' && level === 'full' && !ADMIN_ROLES.includes(role);
}
