import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ProductVerificationView } from '../../../src/features/verification/ProductVerificationView';
import { MobileSearchVerifyPanel } from '../../../apps/mobile/src/features/verification/MobileSearchVerifyPanel';
import { ToastProvider } from '../../../src/components/ui/Toast';
import { LanguageProvider } from '../../../src/i18n';
import type { VerificationResult } from '../../../packages/design/verification';
import '../../../src/index.css';
import '../../../packages/design/workspace.css';

const result: VerificationResult = {
  found: true,
  barcode: 'TEST-1',
  currentStatus: 'Sold',
  features: { warranty: true, replacement: true, rewards: true, vendorPortal: false, barcodeSystem: true },
  product: { name: 'Fixture product', price: 0, gstRate: 0, warrantyApplicable: true, warrantyMonths: 12 },
  timeline: { addedToInventory: '2026-01-01' },
  sale: {
    date: '2026-02-01',
    salePrice: 0,
    customerName: 'Hidden customer',
    customerPhone: 'Hidden phone',
    rewardPointsEarned: 10,
  },
  warranty: { status: 'Active', activationDate: '2026-02-01', expiryDate: '2027-02-01' },
  replacements: [
    {
      oldBarcode: 'OLD-1',
      newBarcode: 'TEST-1',
      reason: 'Fixture replacement',
      status: 'Completed',
      date: '2026-02-02',
    },
  ],
};
function Fixture() {
  const [detail, setDetail] = useState(true);
  const [action, setAction] = useState('');
  return (
    <LanguageProvider>
      <ToastProvider>
        <main className="app-shell" style={{ padding: 16 }}>
          {new URLSearchParams(location.search).has('mobile') ? (
            <MobileSearchVerifyPanel
              partyPlural="Vendors"
              partySingular="Vendor"
              distributionLabel="Distribution"
              query="TEST-1"
              onQueryChange={() => setDetail(false)}
              loading={false}
              showScan={true}
              onScan={() => setAction('scan')}
              searchResults={{ products: [], customers: [], vendors: [], barcodes: [] }}
              result={detail ? result : null}
              notFound={false}
              partyDetail={null}
              staffDetail={null}
              onVerifyBarcode={() => setDetail(true)}
              onSelectVendor={() => {}}
              onSelectStaff={() => {}}
              onClearParty={() => {}}
              onClearStaff={() => {}}
              onPrintParty={() => {}}
            />
          ) : (
            <ProductVerificationView />
          )}
          <output aria-label="Last action">{action}</output>
        </main>
      </ToastProvider>
    </LanguageProvider>
  );
}
createRoot(document.getElementById('root')!).render(<Fixture />);
