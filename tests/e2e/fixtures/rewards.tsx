import React from 'react';
import { createRoot } from 'react-dom/client';
import { RewardsView } from '../../../src/features/rewards/RewardsView';
import { ToastProvider } from '../../../src/components/ui/Toast';
import '../../../src/index.css';
import '../../../packages/design/workspace.css';
const vendor = new URLSearchParams(location.search).has('vendor');
createRoot(document.getElementById('root')!).render(
  <ToastProvider>
    <main className="app-shell" style={{ padding: 16 }}>
      <RewardsView user={vendor ? { role: 'Vendor', vendorId: 'vendor-1' } : { role: 'Admin' }} />
    </main>
  </ToastProvider>,
);
