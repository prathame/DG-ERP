import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BooksPdcPanel } from '../../../src/features/books/BooksPdcPanel';
import { MiracleImportPanel } from '../../../src/features/books/MiracleImportPanel';
import { ToastProvider } from '../../../src/components/ui/Toast';
import { LanguageProvider } from '../../../src/i18n';
import '../../../src/index.css';
import '../../../packages/design/workspace.css';

function Fixture() {
  const [action, setAction] = useState('');
  const refreshes = useRef(0);
  return (
    <LanguageProvider>
      <ToastProvider>
        <main className="app-shell" style={{ padding: 16 }}>
          {new URLSearchParams(location.search).has('upload') ? (
            <MiracleImportPanel
              onComplete={async () => {
                if (++refreshes.current === 1) throw new Error('Synthetic refresh failure');
                setAction('refreshed');
              }}
            />
          ) : (
            <BooksPdcPanel onOpenVoucher={setAction} />
          )}
          <output aria-label="Last action">{action}</output>
        </main>
      </ToastProvider>
    </LanguageProvider>
  );
}
createRoot(document.getElementById('root')!).render(<Fixture />);
