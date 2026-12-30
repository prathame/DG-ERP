import React from 'react';
import '@capacitor/core';
import { createRoot } from 'react-dom/client';
import { UserAccessPanel } from '../../../src/features/settings/UserAccessPanel';
import { LanguageProvider } from '../../../src/i18n';
import '../../../src/index.css';
import '../../../packages/design/workspace.css';
const params = new URLSearchParams(location.search);
if (params.has('mobile')) {
  const shell = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
  shell.Capacitor = { ...shell.Capacitor, isNativePlatform: () => true };
}
createRoot(document.getElementById('root')!).render(
  <LanguageProvider>
    <main className="app-shell" style={{ padding: 16 }}>
      <UserAccessPanel
        user={{ id: 'admin', role: params.has('staff') ? 'Staff' : 'Admin' }}
        tabConfig={{ warranty: { visible: false } }}
      />
    </main>
  </LanguageProvider>,
);
