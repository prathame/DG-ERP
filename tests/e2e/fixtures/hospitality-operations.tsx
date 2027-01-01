import React, { useState } from 'react';
import '@capacitor/core';
import { createRoot } from 'react-dom/client';
import { HospitalityAnalyticsView } from '../../../src/features/hospitality/HospitalityAnalyticsView';
import { HospitalityAccountsView } from '../../../src/features/hospitality/HospitalityAccountsView';
import { session } from '../../../src/lib/session';
import { ToastContext } from '../../../src/components/ui/Toast';
import '../../../src/index.css';
import '../../../packages/design/workspace.css';
const params = new URLSearchParams(location.search);
session.setUser({ id: 'demo', role: params.has('waiter') ? 'Waiter' : 'Admin' });
if (params.has('mobile')) {
  const shell = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
  shell.Capacitor = { ...shell.Capacitor, isNativePlatform: () => true };
}
if (params.has('desktop')) Object.assign(window, { electronAPI: { isElectron: true } });
if (params.has('dark')) document.documentElement.classList.add('dark');
function Fixture() {
  const [notice, setNotice] = useState('');
  return (
    <ToastContext.Provider value={{ toast: setNotice }}>
      <main className="app-shell" style={{ padding: 16 }}>
        {params.has('accounts') ? <HospitalityAccountsView /> : <HospitalityAnalyticsView />}
        <output aria-label="Notice">{notice}</output>
      </main>
    </ToastContext.Provider>
  );
}
createRoot(document.getElementById('root')!).render(<Fixture />);
