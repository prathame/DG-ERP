import type { BooksPanel } from '../../../packages/design/books';
import { ReportLayoutContext, ReportLedger, ReportMetrics, ReportChip } from '../../../packages/design/reports';
import { WebBooksWorkspace } from '../../../apps/web/features/books/WebBooksWorkspace';
import { DesktopBooksWorkspace } from '../../../apps/desktop/src/features/books/DesktopBooksWorkspace';
import { MobileBooksWorkspace } from '../../../apps/mobile/src/features/books/MobileBooksWorkspace';
import { isMobileAppShell, isElectronAppShell } from '../../lib/mobileAppShell';
import React, { useCallback, useEffect, useState } from 'react';
import { fetchApi } from '../../api';
import { LoadingSpinner } from '../../components/ui';
import { BookOpen, CalendarDays, FileUp, IndianRupee, Landmark, Package, Plus, Receipt, Scale } from 'lucide-react';
import { MiracleImportPanel, summaryCount } from './MiracleImportPanel';
import { CreateVoucherModal } from './CreateVoucherModal';
import { DayBookPanel } from './DayBookPanel';
import { LedgerStatementPanel } from './LedgerStatementPanel';
import { ProductLedgerPanel } from './ProductLedgerPanel';
import { VoucherDetailModal } from './VoucherDetailModal';
import { BooksReportsPanel } from './BooksReportsPanel';
import { VoucherDeskForm } from './VoucherDeskForm';
import { BooksOutstandingPanel } from './BooksOutstandingPanel';
import { BooksPeriodLockPanel } from './BooksPeriodLockPanel';
import { BooksFinancialYearsPanel } from './BooksFinancialYearsPanel';
import { BooksLedgerMasterPanel } from './BooksLedgerMasterPanel';

interface BooksSummary {
  ledgers: number;
  products: number;
  vouchers: number;
  lockDate?: string | null;
  recentImports: Array<{
    id: string;
    status: string;
    companyName?: string;
    miracleVersion?: string;
    summary?: Record<string, number | string>;
    errorMessage?: string;
    createdAt?: string;
  }>;
}

interface ProductRow {
  id: string;
  name: string;
  unit?: string;
  saleRate: number;
  hsnCode?: string;
}

interface VoucherRow {
  id: string;
  voucherType: string;
  voucherDate: string;
  voucherNumber?: string;
  partyName?: string;
  contraName?: string;
  amount: number;
  narration?: string;
  miracleType?: string;
}

function money(n: number) {
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

export function BooksView({
  initialPanel = 'overview',
  /** Hide Books chrome when mounted inside Accounts (single nav surface). */
  embedded = false,
}: {
  initialPanel?: BooksPanel;
  embedded?: boolean;
}) {
  const [panel, setPanel] = useState<BooksPanel>(initialPanel);
  const [summary, setSummary] = useState<BooksSummary | null>(null);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [vouchers, setVouchers] = useState<VoucherRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [showCreateVoucher, setShowCreateVoucher] = useState(false);
  const [vouchersTick, setVouchersTick] = useState(0);
  const [selectedLedger, setSelectedLedger] = useState<{ id: string; name: string } | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<{ id: string; name: string } | null>(null);
  const [stockByProduct, setStockByProduct] = useState<Record<string, number>>({});
  const [voucherDetailId, setVoucherDetailId] = useState<string | null>(null);

  useEffect(() => {
    setPanel(initialPanel);
    setSelectedLedger(null);
    setSelectedProduct(null);
  }, [initialPanel]);

  const loadSummary = useCallback(async () => {
    const data = await fetchApi<BooksSummary>('/books/summary');
    setSummary(data);
  }, []);

  useEffect(() => {
    if (
      panel === 'import' ||
      panel === 'daybook' ||
      panel === 'reports' ||
      panel === 'outstanding' ||
      panel === 'ledgers' ||
      selectedLedger ||
      selectedProduct
    ) {
      setLoading(false);
      setError(null);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        await loadSummary();
        if (panel === 'products') {
          const [rows, stock] = await Promise.all([
            fetchApi<ProductRow[]>('/books/products'),
            fetchApi<{ rows: Array<{ productId: string; qty: number }> }>('/books/stock-summary'),
          ]);
          if (!cancelled) {
            setProducts(rows);
            const map: Record<string, number> = {};
            for (const r of stock?.rows || []) map[r.productId] = r.qty;
            setStockByProduct(map);
          }
        } else if (panel === 'vouchers') {
          const rows = await fetchApi<VoucherRow[]>('/books/vouchers');
          if (!cancelled) setVouchers(rows);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load books data');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [panel, loadSummary, vouchersTick, selectedLedger, selectedProduct]);

  const tabs: { id: BooksPanel; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <BookOpen size={16} /> },
    { id: 'ledgers', label: 'Ledgers', icon: <Landmark size={16} /> },
    { id: 'vouchers', label: 'Vouchers', icon: <Receipt size={16} /> },
    { id: 'outstanding', label: 'Outstanding', icon: <IndianRupee size={16} /> },
    { id: 'daybook', label: 'Day book', icon: <CalendarDays size={16} /> },
    { id: 'reports', label: 'Reports', icon: <Scale size={16} /> },
    { id: 'products', label: 'Products', icon: <Package size={16} /> },
    { id: 'import', label: 'Data import', icon: <FileUp size={16} /> },
  ];

  const openPanel = (id: BooksPanel) => {
    setSelectedLedger(null);
    setSelectedProduct(null);
    setPanel(id);
  };

  const layout = isMobileAppShell() ? 'mobile' : isElectronAppShell() ? 'desktop' : 'web';
  const Workspace =
    layout === 'mobile' ? MobileBooksWorkspace : layout === 'desktop' ? DesktopBooksWorkspace : WebBooksWorkspace;
  const content = (
    <div className="report-body">
      {error && (
        <div className="business-sheet accounts-register-controls" role="alert">
          <p className="record-field-error">{error}</p>
          <div className="business-actions">
            <button type="button" onClick={() => setVouchersTick(t => t + 1)}>
              Retry loading
            </button>
          </div>
        </div>
      )}

      {panel === 'import' ? (
        <MiracleImportPanel onComplete={() => loadSummary()} />
      ) : panel === 'outstanding' ? (
        <BooksOutstandingPanel />
      ) : panel === 'daybook' ? (
        <DayBookPanel onOpenVoucher={setVoucherDetailId} />
      ) : panel === 'reports' ? (
        <BooksReportsPanel />
      ) : selectedLedger && panel === 'ledgers' ? (
        <LedgerStatementPanel
          ledgerId={selectedLedger.id}
          ledgerName={selectedLedger.name}
          onBack={() => setSelectedLedger(null)}
          onOpenVoucher={setVoucherDetailId}
        />
      ) : selectedProduct && panel === 'products' ? (
        <ProductLedgerPanel
          productId={selectedProduct.id}
          productName={selectedProduct.name}
          onBack={() => setSelectedProduct(null)}
          onOpenVoucher={setVoucherDetailId}
        />
      ) : loading && panel !== 'vouchers' ? (
        <div className="flex justify-center py-16">
          <LoadingSpinner />
        </div>
      ) : panel === 'overview' ? (
        <div className="space-y-4">
          <BooksPeriodLockPanel
            lockDate={summary?.lockDate}
            onChanged={d => setSummary(prev => (prev ? { ...prev, lockDate: d } : prev))}
          />
          <BooksFinancialYearsPanel onChanged={loadSummary} />
          <ReportMetrics
            items={[
              { label: 'Ledgers', value: summary?.ledgers ?? 0 },
              { label: 'Products', value: summary?.products ?? 0 },
              { label: 'Vouchers', value: summary?.vouchers ?? 0 },
            ]}
          />
          <div className="report-body">
            <section className="business-sheet accounts-register-controls">
              <h3>Your accounting workflow</h3>
              <ol className="books-workflow-steps">
                <li>
                  <strong>Set up ledgers</strong>
                  <span>Create your chart of accounts or import from Miracle.</span>
                </li>
                <li>
                  <strong>Review statements</strong>
                  <span>Open a ledger to review party transactions.</span>
                </li>
                <li>
                  <strong>Check reports</strong>
                  <span>Review trial balance, profit and loss, and balance sheet.</span>
                </li>
              </ol>
              <div className="business-actions">
                <button type="button" onClick={() => openPanel('ledgers')}>
                  <Landmark size={16} aria-hidden="true" />
                  Ledgers
                </button>
                <button type="button" onClick={() => openPanel('import')}>
                  <FileUp size={16} aria-hidden="true" />
                  Data import
                </button>
                <button type="button" onClick={() => openPanel('reports')}>
                  <Scale size={16} aria-hidden="true" />
                  Reports
                </button>
                <button type="button" onClick={() => openPanel('daybook')}>
                  <CalendarDays size={16} aria-hidden="true" />
                  Day book
                </button>
              </div>
            </section>
            <div className="business-sheet accounts-register-controls">
              <h2>Recent Miracle imports</h2>
              {!summary?.recentImports?.length ? (
                <p className="record-field-hint">No imports yet — use Data import to upload a CMP .rar / .zip.</p>
              ) : (
                <ul className="books-import-list">
                  {summary.recentImports.map(j => {
                    const s = (j.summary || {}) as Record<string, unknown>;
                    const opsBits = [
                      summaryCount(s, 'vendors') ? `${summaryCount(s, 'vendors')} parties` : null,
                      summaryCount(s, 'opsProducts') ? `${summaryCount(s, 'opsProducts')} products` : null,
                      summaryCount(s, 'invoices') ? `${summaryCount(s, 'invoices')} invoices` : null,
                      summaryCount(s, 'vendorPayments') + summaryCount(s, 'invoicePayments')
                        ? `${summaryCount(s, 'vendorPayments') + summaryCount(s, 'invoicePayments')} payments`
                        : null,
                    ].filter(Boolean);
                    return (
                      <li key={j.id}>
                        <div className="min-w-0 flex-1">
                          <span className="font-medium">{j.companyName || 'Import'}</span>
                          <span className="record-field-hint">{j.miracleVersion}</span>
                          {opsBits.length > 0 && <div className="record-field-hint">Dhandho: {opsBits.join(', ')}</div>}
                          {j.status === 'failed' && j.errorMessage && (
                            <div className="record-field-error">{j.errorMessage}</div>
                          )}
                        </div>
                        <ReportChip>{j.status}</ReportChip>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : panel === 'ledgers' ? (
        <BooksLedgerMasterPanel
          search={search}
          onSearchChange={setSearch}
          onOpenStatement={setSelectedLedger}
          onChanged={() => void loadSummary()}
        />
      ) : panel === 'products' ? (
        <div className="space-y-3">
          <p className="record-field-hint">
            Book products with on-hand quantities from voucher lines. Select a product to open its item ledger.
          </p>
          <ReportLedger
            title="Book products"
            summary={`${products.length} products`}
            empty="No book products yet — import from Miracle or post sales/purchases with items."
            columns={[
              { key: 'name', label: 'Product' },
              { key: 'unit', label: 'Unit' },
              { key: 'hsn', label: 'HSN' },
              { key: 'qty', label: 'Quantity', numeric: true },
              { key: 'rate', label: 'Sale rate', numeric: true },
            ]}
            rows={products.map(product => ({
              id: product.id,
              cells: {
                name: (
                  <div className="business-actions">
                    <button
                      type="button"
                      onClick={() => setSelectedProduct({ id: product.id, name: product.name })}
                      aria-label={`Open item ledger for ${product.name}`}
                    >
                      {product.name}
                    </button>
                  </div>
                ),
                unit: product.unit || '—',
                hsn: product.hsnCode || '—',
                qty: (stockByProduct[product.id] ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 4 }),
                rate: money(product.saleRate),
              },
            }))}
          />
        </div>
      ) : (
        <div className="space-y-3">
          <VoucherDeskForm
            onSaved={async () => {
              setVouchersTick(t => t + 1);
              await loadSummary();
            }}
          />
          <div className="business-actions">
            <p className="record-field-hint">
              Desk posts receipt, payment, sales, purchase, contra, and simple journal. Use New voucher for notes or
              multi-line journals.
            </p>
            <button type="button" onClick={() => setShowCreateVoucher(true)}>
              <Plus size={16} />
              New voucher
            </button>
          </div>
          {loading ? (
            <div className="business-empty" role="status">
              <LoadingSpinner />
              <span>Loading vouchers…</span>
            </div>
          ) : (
            <ReportLedger
              title="Vouchers"
              summary={`${vouchers.length} vouchers`}
              empty="No vouchers yet — use the desk above or New voucher."
              columns={[
                { key: 'number', label: 'Voucher' },
                { key: 'date', label: 'Date' },
                { key: 'type', label: 'Type' },
                { key: 'party', label: 'Party' },
                { key: 'narration', label: 'Narration' },
                { key: 'amount', label: 'Amount', numeric: true },
              ]}
              rows={vouchers.map(voucher => ({
                id: voucher.id,
                cells: {
                  number: (
                    <div className="business-actions">
                      <button
                        type="button"
                        onClick={() => setVoucherDetailId(voucher.id)}
                        aria-label={`Open voucher ${voucher.voucherNumber || voucher.voucherType} for ${voucher.partyName || voucher.contraName || 'party'}`}
                      >
                        {voucher.voucherNumber || 'View voucher'}
                      </button>
                    </div>
                  ),
                  date:
                    typeof voucher.voucherDate === 'string'
                      ? voucher.voucherDate.slice(0, 10)
                      : String(voucher.voucherDate),
                  type: voucher.voucherType.toUpperCase(),
                  party: voucher.partyName || voucher.contraName || '—',
                  narration: voucher.narration || '—',
                  amount: money(voucher.amount),
                },
              }))}
            />
          )}
          {showCreateVoucher && (
            <CreateVoucherModal
              onClose={() => setShowCreateVoucher(false)}
              onCreated={async () => {
                setVouchersTick(t => t + 1);
                await loadSummary();
              }}
            />
          )}
        </div>
      )}

      {voucherDetailId && (
        <VoucherDetailModal
          voucherId={voucherDetailId}
          onClose={() => setVoucherDetailId(null)}
          onChanged={async () => {
            setVouchersTick(t => t + 1);
            await loadSummary();
          }}
        />
      )}
    </div>
  );
  return (
    <ReportLayoutContext.Provider value={layout}>
      {embedded ? (
        content
      ) : (
        <Workspace panel={panel} tabs={tabs} onSelect={openPanel}>
          {content}
        </Workspace>
      )}
    </ReportLayoutContext.Provider>
  );
}
