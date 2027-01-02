import React, { useState } from 'react';
import { BranchSettingsPanel } from '../../../src/features/settings/BranchSettingsPanel';
import { createRoot } from 'react-dom/client';
import { BillCustomizationSection } from '../../../src/features/settings/SettingsView';
import { BackupPreferences, type BackupSettings } from '../../../src/features/settings/BackupPreferences';
import { LanguageProvider } from '../../../src/i18n';
import { ToastContext } from '../../../src/components/ui/Toast';
import '../../../src/index.css';
import '../../../packages/design/workspace.css';
function Fixture() {
  const [saved, setSaved] = useState<BackupSettings | null>(null);
  const [notice, setNotice] = useState('');
  const params = new URLSearchParams(location.search);
  return (
    <LanguageProvider>
      <ToastContext.Provider value={{ toast: setNotice }}>
        <main className="app-shell" style={{ padding: 16 }}>
          {params.has('branches') ? (
            <BranchSettingsPanel />
          ) : params.has('backup') ? (
            <BackupPreferences offline={params.has('offline')} onSaved={setSaved} />
          ) : (
            <BillCustomizationSection />
          )}
          <output aria-label="Last notification">{notice}</output>
          <output aria-label="Saved backup frequency">{saved?.frequency}</output>
        </main>
      </ToastContext.Provider>
    </LanguageProvider>
  );
}
createRoot(document.getElementById('root')!).render(<Fixture />);
