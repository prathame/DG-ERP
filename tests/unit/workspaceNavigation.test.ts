import { describe, expect, it } from 'vitest';
import { workspaceHomeTab, mobilePrimaryTabIds } from '../../src/lib/workspaceNavigation';
import { resolveTabAccess } from '../../src/lib/tabAccess';
import { getTabPreset, isPermissionModuleRelevant, isTabVisibleForUser } from '../../shared/tabPresets';

describe('Cash Book navigation', () => {
  it('starts Cash Book tenants in their ledger and offers it as a mobile destination', () => {
    expect(workspaceHomeTab('cashbook')).toBe('cashbook_home');
    expect(mobilePrimaryTabIds('cashbook', 'Admin', false)).toEqual(['cashbook_home', 'cashbook']);
    expect(mobilePrimaryTabIds('cashbook', 'Staff', true)).toEqual(['cashbook_home', 'cashbook']);
    expect(workspaceHomeTab('service')).toBe('analytics');
  });
  it('keeps accounts permissions editable for Cash Book while preserving explicit denials', () => {
    const preset = getTabPreset('cashbook');
    expect(isPermissionModuleRelevant('accounts', preset)).toBe(true);
    expect(isTabVisibleForUser('cashbook', preset, true)).toBe(true);
    expect(resolveTabAccess('cashbook', { role: 'Admin', permissions: { accounts: 'full' } })).toBe('full');
    expect(resolveTabAccess('cashbook', { role: 'Admin', permissions: { accounts: 'hidden' } })).toBe('hidden');
    expect(resolveTabAccess('cashbook_home', { role: 'Admin', permissions: { accounts: 'hidden' } })).toBe('hidden');
    expect(resolveTabAccess('cashbook_home', { role: 'Admin', permissions: { accounts: 'view' } })).toBe('view');
    expect(isTabVisibleForUser('cashbook', { ...preset, cashbook: { label: 'Cash Book', visible: false } }, true)).toBe(
      false,
    );
  });
});
