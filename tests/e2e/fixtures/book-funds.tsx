import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { FundBookPanel } from '../../../src/features/books/FundBookPanel';
import { QuickFundEntryModal } from '../../../src/features/books/QuickFundEntryModal';
import { BankReconPanel } from '../../../src/features/books/BankReconPanel';
import '../../../src/index.css';
import '../../../packages/design/workspace.css';

function Fixture() {
  const [kind, setKind] = useState<'cash' | 'bank'>('cash');
  const [action, setAction] = useState('');
  const refreshes = useRef(0);
  const params = new URLSearchParams(location.search);
  return (
    <main className="app-shell" style={{ padding: 16 }}>
      {params.has('quick') ? (
        <QuickFundEntryModal
          kind="cash"
          fundLedgerId="cash"
          fundLedgerName="Test cash"
          onClose={() => setAction('closed')}
          onSaved={async () => {
            if (++refreshes.current === 1) throw new Error('Synthetic refresh failure');
          }}
        />
      ) : params.has('fund') ? (
        <>
          <button type="button" onClick={() => setKind('bank')}>
            Switch to bank
          </button>
          <FundBookPanel kind={kind} onOpenVoucher={setAction} />
        </>
      ) : (
        <BankReconPanel onOpenVoucher={setAction} />
      )}
      <output aria-label="Last action">{action}</output>
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<Fixture />);
