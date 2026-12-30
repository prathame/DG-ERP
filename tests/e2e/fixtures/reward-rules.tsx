import React, { useState } from 'react';
import '@capacitor/core';
import { createRoot } from 'react-dom/client';
import { RewardRulesView } from '../../../src/features/masters/RewardRulesView';
import '../../../src/index.css';
import '../../../packages/design/workspace.css';
const params = new URLSearchParams(location.search);
if (params.has('mobile')) {
  const shell = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
  shell.Capacitor = { ...shell.Capacitor, isNativePlatform: () => true };
}
function Fixture() {
  const [action, setAction] = useState('');
  return (
    <main className="app-shell" style={{ padding: 16 }}>
      <RewardRulesView onBack={() => setAction('back')} accessLevel={params.has('readonly') ? 'view' : 'full'} />
      <output aria-label="Last action">{action}</output>
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<Fixture />);
