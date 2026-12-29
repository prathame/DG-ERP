import React, { useCallback, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BooksFinancialYearsPanel } from '../../../src/features/books/BooksFinancialYearsPanel';
import { BooksPeriodLockPanel } from '../../../src/features/books/BooksPeriodLockPanel';
import { ToastProvider } from '../../../src/components/ui/Toast';
import { ReportLayoutContext } from '../../../packages/design/reports';
import { session } from '../../../src/lib/session';
import '../../../src/index.css';
import '../../../packages/design/workspace.css';

const params = new URLSearchParams(location.search);
session.setUser({ role: params.has('readonly') ? 'Staff' : 'Admin' });
function Fixture() {
  const [lockDate, setLockDate] = useState<string | null>('2025-03-31');
  const refreshes = useRef(0);
  const refresh = useCallback(async () => {
    if (++refreshes.current === 1 && params.has('failrefresh')) throw new Error('Synthetic summary failure');
    setLockDate('2026-03-31');
  }, []);
  return (
    <ToastProvider>
      <ReportLayoutContext.Provider value={params.has('mobile') ? 'mobile' : 'web'}>
        <main className="app-shell report-body" style={{ padding: 16 }}>
          <BooksPeriodLockPanel lockDate={lockDate} onChanged={setLockDate} />
          <BooksFinancialYearsPanel onChanged={refresh} />
        </main>
      </ReportLayoutContext.Provider>
    </ToastProvider>
  );
}
createRoot(document.getElementById('root')!).render(<Fixture />);
