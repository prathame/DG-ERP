import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BooksOutstandingPanel } from '../../../src/features/books/BooksOutstandingPanel';
import { DailyStatusPanel } from '../../../src/features/books/DailyStatusPanel';
import { TradeRegisterPanel } from '../../../src/features/books/TradeRegisterPanel';
import { BooksNotesPanel } from '../../../src/features/books/BooksNotesPanel';
import { ToastProvider } from '../../../src/components/ui/Toast';
import '../../../src/index.css';
import '../../../packages/design/workspace.css';

function Fixture() {
  const [action, setAction] = useState('');
  const panel = new URLSearchParams(location.search).get('panel');
  return (
    <ToastProvider>
      <main className="app-shell" style={{ padding: 16 }}>
        {panel === 'daily' ? (
          <DailyStatusPanel onNavigate={setAction} />
        ) : panel === 'trade' ? (
          <TradeRegisterPanel kind="purchase" onOpenVoucher={setAction} />
        ) : panel === 'notes' ? (
          <BooksNotesPanel onOpenVoucher={setAction} />
        ) : (
          <BooksOutstandingPanel />
        )}
        <output aria-label="Last action">{action}</output>
      </main>
    </ToastProvider>
  );
}
createRoot(document.getElementById('root')!).render(<Fixture />);
