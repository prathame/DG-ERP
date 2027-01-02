import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AppModal } from '../../../src/components/ui/AppModal';
import { NativeMobileTabBar } from '../../../src/components/layout/NativeMobileTabBar';
import '../../../src/index.css';
import '../../../packages/design/workspace.css';
const items = [{ id: 'menu', label: 'Menu', icon: 'doc.text' }];
function Fixture() {
  const [open, setOpen] = useState(false);
  const [nested, setNested] = useState(false);
  const [long, setLong] = useState(false);
  return (
    <main className="app-shell" data-platform="mobile">
      <NativeMobileTabBar items={items} selectedId="menu" onSelect={() => {}} enabled />
      <nav className="app-bottom-nav fixed bottom-0 inset-x-0 safe-bottom" aria-label="Primary">
        <div>
          <button>Menu</button>
        </div>
      </nav>
      <div style={{ transform: 'translateZ(0)', height: 250, overflow: 'hidden' }}>
        <button
          onClick={() => {
            setLong(false);
            setOpen(true);
          }}
        >
          Add category
        </button>
        <button
          onClick={() => {
            setLong(true);
            setOpen(true);
          }}
        >
          Open long form
        </button>
        {open && (
          <AppModal
            title="Category form"
            size={long ? 'lg' : 'sm'}
            onClose={() => setOpen(false)}
            footer={<button onClick={() => setOpen(false)}>Save category</button>}
          >
            <label>
              Name
              <input aria-label="Name" />
            </label>
            <button onClick={() => setNested(true)}>Open confirmation</button>
            {long &&
              Array.from({ length: 24 }, (_, i) => (
                <label key={i}>
                  Field {i}
                  <input aria-label={`Field ${i}`} />
                </label>
              ))}
          </AppModal>
        )}
        {nested && (
          <AppModal title="Confirmation" size="sm" zIndex={100} onClose={() => setNested(false)}>
            <button onClick={() => setNested(false)}>Return to form</button>
          </AppModal>
        )}
      </div>
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<Fixture />);
