import React from 'react';
import '@capacitor/core';
import { createRoot } from 'react-dom/client';
import { WarrantyView } from '../../../src/features/warranty/WarrantyView';
import { ReplacementsView } from '../../../src/features/replacements/ReplacementsView';
import { ToastProvider } from '../../../src/components/ui/Toast';
import '../../../src/index.css';
import '../../../packages/design/workspace.css';
const params = new URLSearchParams(location.search);
if (params.has('mobile')) {
  const shell = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
  shell.Capacitor = { ...shell.Capacitor, isNativePlatform: () => true };
}
const user = params.has('vendor')
  ? { id: 'user', role: 'Vendor', vendorId: 'vendor-1' }
  : { id: 'user', role: 'Admin' };
createRoot(document.getElementById('root')!).render(
  <ToastProvider>
    <main className="app-shell" style={{ padding: 16 }}>
      {params.has('replacement') ? <ReplacementsView user={user} /> : <WarrantyView user={user} />}
    </main>
  </ToastProvider>,
);
