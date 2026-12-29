import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BooksView } from '../../../src/features/books/BooksView';
import { VoucherDeskForm } from '../../../src/features/books/VoucherDeskForm';
import { CreateVoucherModal } from '../../../src/features/books/CreateVoucherModal';
import { VoucherDetailModal } from '../../../src/features/books/VoucherDetailModal';
import '../../../src/index.css';
import '../../../packages/design/workspace.css';

function Fixture() {
  const [open, setOpen] = useState(true);
  const refreshes = useRef(0);
  const refresh = async () => {
    if (++refreshes.current === 1) throw new Error('Synthetic refresh failure');
  };
  if (new URLSearchParams(location.search).has('workspace'))
    return (
      <main className="app-shell">
        <BooksView initialPanel="vouchers" />
      </main>
    );
  if (new URLSearchParams(location.search).has('desk'))
    return (
      <main className="app-shell">
        <VoucherDeskForm onSaved={refresh} />
      </main>
    );
  return (
    <main className="app-shell">
      {open ? (
        new URLSearchParams(location.search).has('detail') ? (
          <VoucherDetailModal voucherId="test-voucher" onClose={() => setOpen(false)} onChanged={refresh} />
        ) : (
          <CreateVoucherModal onClose={() => setOpen(false)} onCreated={refresh} />
        )
      ) : (
        <p>Fixture closed</p>
      )}
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<Fixture />);
