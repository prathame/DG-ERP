import React from 'react';
import '@capacitor/core';
import { createRoot } from 'react-dom/client';
import { EmailSettingsPanel } from '../../../src/features/settings/EmailSettingsPanel';
import { WhatsAppWebPanel } from '../../../src/features/settings/WhatsAppWebPanel';
import '../../../src/index.css';
import '../../../packages/design/workspace.css';
const params = new URLSearchParams(location.search);
if (params.has('mobile')) {
  const shell = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
  shell.Capacitor = { ...shell.Capacitor, isNativePlatform: () => true };
}
if (params.has('desktop')) Object.assign(window, { electronAPI: { isElectron: true } });
if (params.has('dark')) document.documentElement.classList.add('dark');
createRoot(document.getElementById('root')!).render(
  <main className="app-shell" style={{ padding: 16 }}>
    {params.has('whatsapp') ? <WhatsAppWebPanel /> : <EmailSettingsPanel />}
  </main>,
);
