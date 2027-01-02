import React from 'react';
import '@capacitor/core';
import { createRoot } from 'react-dom/client';
import App from '../../../src/App';
import { LanguageProvider } from '../../../src/i18n';
import { session } from '../../../src/lib/session';
import '../../../src/index.css';
import '../../../packages/design/workspace.css';
const params = new URLSearchParams(location.search);
if (params.has('mobile')) {
  const shell = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
  shell.Capacitor = { ...shell.Capacitor, isNativePlatform: () => true };
  localStorage.setItem('dhandho.phoneMode', 'online');
}
if (params.has('desktop')) Object.assign(window, { electronAPI: { isElectron: true } });
session.setUser({
  id: 'fixture-user',
  name: 'Test Admin',
  email: 'test@example.invalid',
  role: params.has('staff') ? 'Staff' : 'Admin',
  businessType: 'cashbook',
  companyName: 'Cash Book fixture',
  permissions: { accounts: 'full', settings: 'full' },
  mobileFeatures: { analytics: false, accounts: false, ...(params.has('deny-home') ? { cashbook_home: false } : {}) },
  subscriptionEndsAt: new Date(Date.now() + 13 * 86400000).toISOString(),
});
session.setTenantId('fixture-tenant');
session.setToken('mock-session-only');
createRoot(document.getElementById('root')!).render(
  <LanguageProvider>
    <App />
  </LanguageProvider>,
);
