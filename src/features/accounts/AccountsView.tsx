import { WebAccountsPanel } from '../../../apps/web/features/accounts/WebAccountsPanel';
import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  BarChart3,
  Download,
  Printer,
  Search,
  BookOpen,
  TrendingUp,
  Scale,
  Banknote,
  ShoppingCart,
  Truck,
  Clock,
  IndianRupee,
  Package,
  Receipt,
  FileCheck,
  Upload,
  Landmark,
  FileUp,
  Wallet,
  Building2,
  CalendarDays,
} from 'lucide-react';
import {
  cn,
  exportToCsv,
  formatDate,
  getTabLabel,
  openPrintWindow,
  withPrintPagination,
  PRINT_POPUP_BLOCKED,
} from '../../lib/utils';
import { useBusinessConfig } from '../../lib/businessTypeConfig';
import { isDesktopGlassUi } from '../../lib/desktopGlass';
import { isMobileAppShell, isElectronAppShell } from '../../lib/mobileAppShell';
import { isServicePhoneUx } from '../../platforms/service-cloud/mode';
import {
  useToast,
  LoadingSpinner,
  MobilePillTabs,
  dateControlClass,
  PeriodPresetChips,
  FinancialYearSelect,
  BillLineUnitLabel,
} from '../../components/ui';
import { api, fetchApi } from '../../api';
import { downloadApiCsv } from '../../lib/downloadApiCsv';
import { esc } from '../../lib/billTemplates';
import {
  DEFAULT_BILL_UNIT,
  defaultBillUnit,
  normalizeBillUnits,
  normalizeLineUnit,
  parseBillQty,
} from '../../../shared/billUnits';
import { useTranslation } from '../../i18n';
import { tb } from '../../i18n/businessLabels';
import { DesktopAccountsPanel } from '../../../apps/desktop/src/features/accounts/DesktopAccountsPanel';
import { MobileAccountsPanel } from '../../../apps/mobile/src/features/accounts/MobileAccountsPanel';
import {
  applyFinancialYear,
  applyReportingPreset,
  defaultDateRangeFromReportingPeriod,
  matchFyStartYear,
  readReportingPeriod,
  type ReportingPeriodPreset,
} from '../../lib/reportingPeriod';
import { AccountsGuideModal, AccountsHelpButton } from './AccountsGuideModal';
import { Gstr1Sections, type Gstr1Section, type Gstr1SummaryData } from './Gstr1Sections';
import { BooksView } from '../books/BooksView';
import { BooksReportsPanel } from '../books/BooksReportsPanel';
import { DayBookPanel } from '../books/DayBookPanel';
import { FundBookPanel } from '../books/FundBookPanel';
import { BankReconPanel } from '../books/BankReconPanel';
import { TradeRegisterPanel } from '../books/TradeRegisterPanel';
import { BooksNotesPanel } from '../books/BooksNotesPanel';
import { BooksPdcPanel } from '../books/BooksPdcPanel';
import { DailyStatusPanel } from '../books/DailyStatusPanel';
import { MiracleImportPanel } from '../books/MiracleImportPanel';
import { VoucherDetailModal } from '../books/VoucherDetailModal';
import { BooksOutstandingPanel } from '../books/BooksOutstandingPanel';

type AccountTab =
  | 'pnl'
  | 'trading'
  | 'balance'
  | 'cashflow'
  | 'ledger'
  | 'daybook'
  | 'cashbook'
  | 'bankbook'
  | 'bankrecon'
  | 'pdc'
  | 'dailystatus'
  | 'booksales'
  | 'bookpurchase'
  | 'notes'
  | 'vouchers'
  | 'trial'
  | 'products'
  | 'import'
  | 'sales'
  | 'distribution'
  | 'outstanding'
  | 'payments'
  | 'stock'
  | 'fineledger'
  | 'gst'
  | 'gstr2b'
  | 'gstr3b'
  | 'itc';

function fmtCurrency(n: number) {
  return `₹${Math.abs(n).toLocaleString('en-IN')}${n < 0 ? ' (Cr)' : ''}`;
}

export function AccountsView({
  accessLevel: _accessLevel = 'full',
  booksAccess = 'hidden',
  initialTab,
}: {
  accessLevel?: 'hidden' | 'view' | 'print' | 'full';
  /** When not hidden, CA ledgers/vouchers live under Accounts (no separate Books nav). */
  booksAccess?: 'hidden' | 'view' | 'print' | 'full';
  initialTab?: AccountTab | string | null;
} = {}) {
  void _accessLevel;
  const { toast } = useToast();
  const { t } = useTranslation();
  const cfg = useBusinessConfig();
  const desktopGlass = isDesktopGlassUi(cfg.type);
  /** Cap non-service immersive accounts — leave service phone layout alone */
  const capMobileGlass = isMobileAppShell() && !isServicePhoneUx(cfg.type);
  const ds = cfg.type === 'dealer' || cfg.type === 'retail' || cfg.type === 'silver_casting';
  const partyLabel = tb(cfg.labels.vendors, t);
  const partySingular = partyLabel.replace(/s$/i, ''); // Vendor | Customer | Client (EN); other locales keep as-is
  const booksModuleOn = booksAccess !== 'hidden';
  const [tab, setTab] = useState<AccountTab>((initialTab as AccountTab) || 'pnl');
  const [from, setFrom] = useState(() => defaultDateRangeFromReportingPeriod().from);
  const [to, setTo] = useState(() => defaultDateRangeFromReportingPeriod().to);
  const [periodPreset, setPeriodPreset] = useState<ReportingPeriodPreset | null>(
    () => readReportingPeriod()?.preset ?? 'fy',
  );
  const [fyStartYear, setFyStartYear] = useState<number | null>(
    () =>
      readReportingPeriod()?.fyStartYear ?? matchFyStartYear(readReportingPeriod()?.from, readReportingPeriod()?.to),
  );
  const periodPresets = [
    { id: 'quarter' as const, label: t('common.thisQuarter') },
    { id: 'month' as const, label: t('common.thisMonth') },
  ];
  const applyPeriod = (id: ReportingPeriodPreset) => {
    const applied = applyReportingPreset(id);
    if (!applied) return;
    setFrom(applied.from);
    setTo(applied.to);
    setPeriodPreset(id);
    if (id !== 'fy' && id !== 'lastFy') setFyStartYear(null);
  };
  const applyFyYear = (startYear: number) => {
    const fy = applyFinancialYear(startYear);
    setFrom(fy.from);
    setTo(fy.to);
    setPeriodPreset('fy');
    setFyStartYear(fy.startYear);
  };
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);
  const [ledgerFilter, setLedgerFilter] = useState('all');
  const now = new Date();
  const [gstMonth, setGstMonth] = useState(now.getMonth() + 1);
  const [gstYear, setGstYear] = useState(now.getFullYear());
  const [gstSection, setGstSection] = useState<Gstr1Section>('b2b');
  /** Prefer double-entry panels when COA exists — same tab labels, no ops+books duplicates. */
  const [booksDeskReady, setBooksDeskReady] = useState(false);
  const [voucherDetailId, setVoucherDetailId] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    if (!initialTab) return;
    setTab(initialTab as AccountTab);
    setData(null);
  }, [initialTab]);

  useEffect(() => {
    if (!booksModuleOn) {
      setBooksDeskReady(false);
      return;
    }
    let cancelled = false;
    fetchApi<{ ledgers?: number; vouchers?: number }>('/books/summary')
      .then(s => {
        if (!cancelled) setBooksDeskReady((Number(s?.ledgers) || 0) + (Number(s?.vouchers) || 0) > 0);
      })
      .catch(() => {
        if (!cancelled) setBooksDeskReady(false);
      });
    return () => {
      cancelled = true;
    };
  }, [booksModuleOn]);

  const booksFor = (key: AccountTab) =>
    booksDeskReady &&
    (key === 'pnl' ||
      key === 'trading' ||
      key === 'balance' ||
      key === 'ledger' ||
      key === 'daybook' ||
      key === 'cashbook' ||
      key === 'bankbook' ||
      key === 'bankrecon' ||
      key === 'pdc' ||
      key === 'dailystatus' ||
      key === 'booksales' ||
      key === 'bookpurchase' ||
      key === 'notes' ||
      key === 'outstanding');
  const booksSelfContained =
    booksFor(tab) || tab === 'vouchers' || tab === 'trial' || tab === 'products' || tab === 'import';
  const statementSourceNote = (() => {
    if (tab === 'cashflow') return 'From operations (cash movements) — not double-entry.';
    if (booksFor(tab) || tab === 'trial' || tab === 'vouchers' || tab === 'products') {
      return 'From double-entry ledgers and vouchers.';
    }
    if (tab === 'ledger') {
      return 'Cash book by default (money in/out). Use Sales/Purchases filters for billing journals — not mixed into the running balance.';
    }
    if (tab === 'pnl' || tab === 'balance' || tab === 'daybook') {
      return 'From operations — set the period, then Generate.';
    }
    if (tab === 'outstanding') {
      return booksDeskReady
        ? 'Bill-wise party dues — collect against a bill or party (FIFO). Posts Invoice Finance + Books receipt.'
        : 'Party aging + bill-to-bill open bills. Record payments in Collections.';
    }
    if (tab === 'payments') return 'Payment history report. Record new receipts in Collections.';
    return null;
  })();

  const loadData = async () => {
    if (booksSelfContained) return;
    setLoading(true);
    setData(null);
    try {
      const qs = `from=${from}&to=${to}`;
      if (tab === 'pnl') setData(await fetchApi(`/accounts/profit-loss?${qs}`));
      else if (tab === 'balance') setData(await fetchApi('/accounts/balance-sheet'));
      else if (tab === 'cashflow') setData(await fetchApi(`/accounts/cash-flow?${qs}`));
      else if (tab === 'ledger') setData(await fetchApi(`/accounts/ledger?${qs}&type=${ledgerFilter}`));
      else if (tab === 'daybook') setData(await fetchApi(`/accounts/day-book?date=${from}`));
      else if (tab === 'notes') setData(await fetchApi('/accounts/notes'));
      else if (tab === 'sales') setData(await fetchApi(`/reports/sales-register?${qs}`));
      else if (tab === 'distribution') setData(await fetchApi(`/reports/distribution-register?${qs}`));
      else if (tab === 'outstanding') setData(await fetchApi('/reports/outstanding'));
      else if (tab === 'payments') setData(await fetchApi(`/reports/payment-register?${qs}`));
      else if (tab === 'stock') setData(await fetchApi('/reports/stock-summary'));
      else if (tab === 'fineledger') setData(await api.metal.fineLedger({ from, to }));
      else if (tab === 'gst') setData(await fetchApi(`/reports/gst-summary?month=${gstMonth}&year=${gstYear}`));
      else if (tab === 'gstr3b') setData(await fetchApi(`/gstr3b/compute?month=${gstMonth}&year=${gstYear}`));
      else if (tab === 'itc') {
        const itcFy = gstMonth <= 3 ? gstYear - 1 : gstYear;
        setData(await fetchApi(`/itc/ledger?fy=${itcFy}`));
      }
    } catch {
      toast('Failed to load', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => {
    const el = document.getElementById('accounts-content');
    if (!el) return;
    const titles: Record<string, string> = {
      pnl: 'Profit & Loss Statement',
      trading: 'Trading Account',
      balance: 'Balance Sheet',
      cashflow: 'Cash Flow Statement',
      ledger: 'General Ledger',
      daybook: 'Day Book',
      booksales: 'Books Sales Register',
      bookpurchase: 'Books Purchase Register',
      notes: 'Credit / Debit Notes',
      pdc: 'PDC Register',
      dailystatus: 'Daily Status',
      sales: 'Sales Register',
      distribution: ds ? 'Sales Register' : 'Distribution Register',
      outstanding: 'Outstanding Report',
      payments: 'Payment Register',
      stock: 'Stock Summary',
      fineledger: 'Fine Metal Ledger',
      gst: 'GSTR-1',
    };
    const win = openPrintWindow();
    if (!win) {
      toast(PRINT_POPUP_BLOCKED, 'error');
      return;
    }
    // Prefer DOM clone over string concat so React-escaped text stays text (no re-parse XSS).
    win.document.open();
    win.document.write(
      withPrintPagination(
        `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(titles[tab] || 'Accounts')}</title><style>body{font-family:sans-serif;margin:20px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #ddd;padding:6px 8px;text-align:left}th{background:#f5f5f5}.card{border:1px solid #ddd;padding:16px;margin:8px 0;border-radius:8px}.amount{text-align:right;font-weight:bold}.label{color:#666;font-size:11px;text-transform:uppercase}h2{margin-bottom:4px}p{color:#666;font-size:12px;margin-top:0}@media print{body{margin:0}}</style></head><body></body></html>`,
      ),
    );
    win.document.close();
    const h2 = win.document.createElement('h2');
    h2.textContent = titles[tab] || 'Accounts';
    const period = win.document.createElement('p');
    period.textContent = `Period: ${from} to ${to}`;
    win.document.body.appendChild(h2);
    win.document.body.appendChild(period);
    win.document.body.appendChild(win.document.importNode(el, true));
    setTimeout(() => {
      try {
        win.focus();
        win.print();
      } catch {
        /* ignore */
      }
    }, 300);
  };

  const ALL_TABS: {
    key: AccountTab;
    label: string;
    shortLabel: string;
    icon: React.ElementType;
    group: 'accounts' | 'reports';
    hide?: boolean;
  }[] = [
    { key: 'pnl', label: 'Profit & Loss', shortLabel: 'P&L', icon: TrendingUp, group: 'accounts' },
    {
      key: 'dailystatus',
      label: 'Daily Status',
      shortLabel: 'Status',
      icon: CalendarDays,
      group: 'accounts',
      hide: !booksModuleOn,
    },
    {
      key: 'trading',
      label: 'Trading A/c',
      shortLabel: 'Trading',
      icon: BarChart3,
      group: 'accounts',
      hide: !booksModuleOn,
    },
    { key: 'balance', label: 'Balance Sheet', shortLabel: 'Balance', icon: Scale, group: 'accounts' },
    { key: 'cashflow', label: 'Cash Flow', shortLabel: 'Cash', icon: Banknote, group: 'accounts' },
    { key: 'ledger', label: 'Ledger', shortLabel: 'Ledger', icon: Landmark, group: 'accounts' },
    { key: 'daybook', label: 'Day Book', shortLabel: 'DayBook', icon: BookOpen, group: 'accounts' },
    {
      key: 'cashbook',
      label: 'Cash Book',
      shortLabel: 'CashBk',
      icon: Wallet,
      group: 'accounts',
      hide: !booksModuleOn,
    },
    {
      key: 'bankbook',
      label: 'Bank Book',
      shortLabel: 'BankBk',
      icon: Building2,
      group: 'accounts',
      hide: !booksModuleOn,
    },
    {
      key: 'bankrecon',
      label: 'Bank Recon',
      shortLabel: 'BRS',
      icon: FileCheck,
      group: 'accounts',
      hide: !booksModuleOn,
    },
    {
      key: 'pdc',
      label: 'PDC',
      shortLabel: 'PDC',
      icon: Clock,
      group: 'accounts',
      hide: !booksModuleOn,
    },
    {
      key: 'booksales',
      label: 'Sales Reg.',
      shortLabel: 'SlsReg',
      icon: ShoppingCart,
      group: 'accounts',
      hide: !booksModuleOn,
    },
    {
      key: 'bookpurchase',
      label: 'Purchase Reg.',
      shortLabel: 'PurReg',
      icon: Truck,
      group: 'accounts',
      hide: !booksModuleOn,
    },
    {
      key: 'vouchers',
      label: 'Vouchers',
      shortLabel: 'Vouchers',
      icon: Receipt,
      group: 'accounts',
      hide: !booksModuleOn,
    },
    {
      key: 'trial',
      label: 'Trial Balance',
      shortLabel: 'Trial',
      icon: Scale,
      group: 'accounts',
      hide: !booksModuleOn,
    },
    {
      key: 'products',
      label: 'Book products',
      shortLabel: 'Products',
      icon: Package,
      group: 'accounts',
      hide: !booksModuleOn,
    },
    { key: 'notes', label: 'Credit/Debit Notes', shortLabel: 'Notes', icon: Receipt, group: 'accounts' },
    {
      key: 'import',
      label: 'Data import',
      shortLabel: 'Import',
      icon: FileUp,
      group: 'accounts',
      hide: !booksModuleOn,
    },
    {
      key: 'sales',
      label: 'Sales Register',
      shortLabel: 'Sales',
      icon: ShoppingCart,
      group: 'reports',
      hide: cfg.accounts.hideTabs.includes('sales'),
    },
    {
      key: 'distribution',
      label: tb(cfg.accounts.distributionRegisterLabel, t),
      shortLabel: ds ? t('business.sales') : 'Dist.',
      icon: Truck,
      group: 'reports',
      hide: cfg.accounts.hideTabs.includes('distribution'),
    },
    {
      key: 'outstanding',
      label: booksDeskReady ? t('business.outstanding') : `${t('business.outstanding')} (report)`,
      shortLabel: 'Due',
      icon: Clock,
      group: 'reports',
    },
    {
      key: 'payments',
      label: 'Payment history',
      shortLabel: 'Payments',
      icon: IndianRupee,
      group: 'reports',
    },
    {
      key: 'stock',
      label: 'Stock Summary',
      shortLabel: 'Stock',
      icon: Package,
      group: 'reports',
      hide: cfg.accounts.hideTabs.includes('stock'),
    },
    {
      key: 'fineledger',
      label: 'Fine Metal Ledger',
      shortLabel: 'Fine',
      icon: Scale,
      group: 'reports',
      hide: !cfg.features.metalInventory,
    },
    { key: 'gst', label: 'GSTR-1', shortLabel: 'GSTR-1', icon: Receipt, group: 'reports' },
    { key: 'gstr2b', label: 'GSTR-2B Reconciliation', shortLabel: '2B', icon: FileCheck, group: 'reports' },
    { key: 'gstr3b', label: 'GSTR-3B Computation', shortLabel: '3B', icon: FileCheck, group: 'reports' },
    { key: 'itc', label: 'ITC Ledger', shortLabel: 'ITC', icon: FileCheck, group: 'reports' },
  ];
  const TABS = ALL_TABS.filter(t => !t.hide);

  const accountTabs = TABS.filter(t => t.group === 'accounts');
  const reportTabs = TABS.filter(t => t.group === 'reports');
  const showDateRange =
    !booksSelfContained &&
    tab !== 'balance' &&
    tab !== 'outstanding' &&
    tab !== 'stock' &&
    tab !== 'gst' &&
    tab !== 'itc';
  const selectTab = (key: string) => {
    setTab(key as AccountTab);
    setData(null);
  };

  const downloadCsv = async (url: string, filename: string) => {
    try {
      await downloadApiCsv(url, filename);
    } catch {
      toast('CSV download failed', 'error');
    }
  };

  const exportRows = () => {
    const date = new Date().toISOString().slice(0, 10);
    const qs = from && to ? `from=${from}&to=${to}` : '';
    const gstQ = `month=${gstMonth}&year=${gstYear}`;
    if (tab === 'pnl') return downloadCsv(`/api/accounts/profit-loss?format=csv&${qs}`, `profit-loss-${date}.csv`);
    if (tab === 'balance')
      return downloadCsv(`/api/accounts/balance-sheet?format=csv&asOf=${to || date}`, `balance-sheet-${date}.csv`);
    if (tab === 'cashflow') return downloadCsv(`/api/accounts/cash-flow?format=csv&${qs}`, `cash-flow-${date}.csv`);
    if (tab === 'ledger')
      return downloadCsv(
        `/api/accounts/ledger?format=csv&${qs}&type=${ledgerFilter}`,
        `ledger-${ledgerFilter}-${date}.csv`,
      );
    if (tab === 'daybook')
      return downloadCsv(`/api/accounts/day-book?format=csv&date=${from}`, `day-book-${from || date}.csv`);
    if (tab === 'gstr3b')
      return downloadCsv(`/api/gstr3b/compute?format=csv&${gstQ}`, `GSTR3B-${gstMonth}-${gstYear}.csv`);
    if (tab === 'gst')
      return downloadCsv(`/api/reports/gst-summary?format=csv&${gstQ}`, `gst-summary-${gstMonth}-${gstYear}.csv`);
    if (tab === 'sales')
      return downloadCsv(`/api/reports/sales-register?format=csv&${qs}`, `sales-register-${date}.csv`);
    if (tab === 'distribution')
      return downloadCsv(`/api/reports/distribution-register?format=csv&${qs}`, `distribution-register-${date}.csv`);
    if (tab === 'outstanding') return downloadCsv(`/api/reports/outstanding?format=csv`, `outstanding-${date}.csv`);
    if (tab === 'payments')
      return downloadCsv(`/api/reports/payment-register?format=csv&${qs}`, `payment-register-${date}.csv`);
    if (tab === 'stock') return downloadCsv(`/api/reports/stock-summary?format=csv`, `stock-summary-${date}.csv`);
    // fallback for rows/entries
    if (!data) return;
    const rows = (data as Record<string, unknown>).entries || (data as Record<string, unknown>).rows;
    if (Array.isArray(rows)) exportToCsv(rows as Record<string, unknown>[], tab);
  };

  const CSV_TABS = new Set([
    'pnl',
    'balance',
    'cashflow',
    'ledger',
    'daybook',
    'gstr3b',
    'gst',
    'sales',
    'distribution',
    'outstanding',
    'payments',
    'stock',
  ]);
  const canExport = CSV_TABS.has(tab) && !booksSelfContained;

  const booksBody = booksSelfContained ? (
    <div id="accounts-content" className="space-y-3">
      {tab === 'pnl' && <BooksReportsPanel lockedKind="pnl" />}
      {tab === 'dailystatus' && <DailyStatusPanel onNavigate={selectTab} />}
      {tab === 'trading' && <BooksReportsPanel lockedKind="trading" />}
      {tab === 'balance' && <BooksReportsPanel lockedKind="bs" />}
      {tab === 'trial' && <BooksReportsPanel lockedKind="tb" />}
      {tab === 'ledger' && <BooksView initialPanel="ledgers" embedded />}
      {tab === 'daybook' && <DayBookPanel onOpenVoucher={setVoucherDetailId} />}
      {tab === 'cashbook' && <FundBookPanel kind="cash" onOpenVoucher={setVoucherDetailId} />}
      {tab === 'bankbook' && <FundBookPanel kind="bank" onOpenVoucher={setVoucherDetailId} />}
      {tab === 'bankrecon' && <BankReconPanel onOpenVoucher={setVoucherDetailId} />}
      {tab === 'pdc' && <BooksPdcPanel onOpenVoucher={setVoucherDetailId} />}
      {tab === 'booksales' && <TradeRegisterPanel kind="sales" onOpenVoucher={setVoucherDetailId} />}
      {tab === 'bookpurchase' && <TradeRegisterPanel kind="purchase" onOpenVoucher={setVoucherDetailId} />}
      {tab === 'notes' && <BooksNotesPanel onOpenVoucher={setVoucherDetailId} />}
      {tab === 'outstanding' && <BooksOutstandingPanel />}
      {tab === 'vouchers' && <BooksView initialPanel="vouchers" embedded />}
      {tab === 'products' && <BooksView initialPanel="products" embedded />}
      {tab === 'import' && <MiracleImportPanel onComplete={() => setBooksDeskReady(true)} />}
      {voucherDetailId && <VoucherDetailModal voucherId={voucherDetailId} onClose={() => setVoucherDetailId(null)} />}
    </div>
  ) : null;

  /** P&L / Balance / Trial already print the same line inside BooksReportsPanel. */
  const panelShowsOwnSourceNote =
    booksSelfContained && (tab === 'pnl' || tab === 'trading' || tab === 'balance' || tab === 'trial');
  const sourceBanner =
    statementSourceNote && !panelShowsOwnSourceNote ? (
      <p className="text-sm text-slate-500 px-0.5">{statementSourceNote}</p>
    ) : null;

  const reportBody = (
    <>
      {sourceBanner}
      {booksBody}

      {!booksSelfContained && loading && (
        <div className="py-16 sm:py-20 text-center">
          <LoadingSpinner />
        </div>
      )}

      {!booksSelfContained && !loading && data && (
        <div id="accounts-content">
          {tab === 'pnl' && <ProfitLoss data={data} ds={ds} cfg={cfg} />}
          {tab === 'balance' && <BalanceSheet data={data} partySingular={partySingular} />}
          {tab === 'cashflow' && <CashFlow data={data} ds={ds} partySingular={partySingular} />}
          {tab === 'ledger' && <Ledger data={data} />}
          {tab === 'daybook' && <DayBook data={data} ds={ds} />}
          {tab === 'notes' && <NotesView data={data} onRefresh={loadData} partySingular={partySingular} />}
          {['sales', 'distribution', 'outstanding', 'payments', 'stock', 'gst'].includes(tab) && (
            <ReportTable
              tab={tab}
              data={data}
              ds={ds}
              partySingular={partySingular}
              gstSection={gstSection}
              onGstSection={setGstSection}
            />
          )}
          {tab === 'fineledger' && <FineMetalLedger data={data} />}
        </div>
      )}

      {tab === 'gstr2b' && <Gstr2bReconciliation />}
      {tab === 'gstr3b' && !loading && data && <Gstr3bView data={data as Record<string, unknown>} />}
      {tab === 'itc' && !loading && data && (
        <ItcLedgerView data={data as Record<string, unknown>} onRefresh={loadData} />
      )}
    </>
  );

  const gstr1Button = (className: string) =>
    tab === 'gst' ? (
      <button
        type="button"
        onClick={() =>
          downloadCsv(
            `/api/reports/gstr1?download=1&month=${gstMonth}&year=${gstYear}`,
            `GSTR1_${gstYear}_${String(gstMonth).padStart(2, '0')}.json`,
          )
        }
        className={className}
      >
        <Download size={15} /> GSTR-1 JSON
      </button>
    ) : null;

  if (capMobileGlass) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <AccountsGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} activeTab={tab} />
        <MobileAccountsPanel
          accountTabs={accountTabs}
          reportTabs={reportTabs}
          tab={tab}
          onSelectTab={selectTab}
          from={from}
          to={to}
          onFrom={setFrom}
          onTo={setTo}
          periodPresets={periodPresets}
          activePeriodPreset={periodPreset}
          onPeriodPreset={applyPeriod}
          fyStartYear={fyStartYear}
          onFyYear={applyFyYear}
          fyLabel={t('common.financialYear')}
          showDateRange={showDateRange && tab !== 'gstr3b' && tab !== 'itc'}
          ledgerFilter={ledgerFilter}
          onLedgerFilter={setLedgerFilter}
          gstMonth={gstMonth}
          gstYear={gstYear}
          onGstMonth={setGstMonth}
          onGstYear={setGstYear}
          loading={loading}
          onGenerate={loadData}
          onExport={canExport ? exportRows : undefined}
          canExport={canExport}
          onPrint={!booksSelfContained && data ? handlePrint : undefined}
          gstr1Slot={gstr1Button(
            'w-full h-10 rounded-xl text-[13px] font-bold text-white inline-flex items-center justify-center gap-1.5 bg-[var(--dg-success)]',
          )}
          showEmpty={!booksSelfContained && !loading && !data && tab !== 'gstr2b' && tab !== 'itc'}
          hideToolbar={booksSelfContained}
          onHelp={() => setGuideOpen(true)}
        >
          {reportBody}
        </MobileAccountsPanel>
      </motion.div>
    );
  }

  if (desktopGlass) {
    const AccountsPanel = isElectronAppShell() ? DesktopAccountsPanel : WebAccountsPanel;
    const complianceTabs = reportTabs.map(t => ({
      key: t.key,
      label: t.label,
      shortLabel:
        t.key === 'payments'
          ? 'Payment Reg'
          : t.key === 'gstr2b'
            ? 'GSTR-2B Recon'
            : t.key === 'gstr3b'
              ? 'GSTR-3B Comp'
              : t.key === 'gst'
                ? 'GSTR-1'
                : t.label,
      icon: t.icon,
    }));

    return (
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <AccountsGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} activeTab={tab} />
        <AccountsPanel
          title={getTabLabel('accounts', 'Accounts')}
          subtitle={
            booksModuleOn
              ? 'Statements, ledgers, vouchers, GST, and registers — one place for accounts.'
              : 'Financial statements, GST reports, and registers — generate statements for any period.'
          }
          accountTabs={accountTabs}
          reportTabs={complianceTabs}
          tab={tab}
          onSelectTab={selectTab}
          from={from}
          to={to}
          onFrom={setFrom}
          onTo={setTo}
          periodPresets={periodPresets}
          activePeriodPreset={periodPreset}
          onPeriodPreset={applyPeriod}
          fyStartYear={fyStartYear}
          onFyYear={applyFyYear}
          fyLabel={t('common.financialYear')}
          showDateRange={showDateRange && tab !== 'gstr3b' && tab !== 'itc'}
          ledgerFilter={ledgerFilter}
          onLedgerFilter={booksSelfContained ? undefined : setLedgerFilter}
          gstMonth={gstMonth}
          gstYear={gstYear}
          onGstMonth={setGstMonth}
          onGstYear={setGstYear}
          loading={loading}
          onGenerate={loadData}
          onExport={exportRows}
          canExport={canExport}
          gstr1Slot={gstr1Button(
            'col-span-2 sm:col-span-1 flex items-center justify-center gap-1.5 h-11 px-5 rounded-lg text-sm font-bold text-white bg-[var(--dg-success)] hover:opacity-90',
          )}
          showEmpty={!booksSelfContained && !loading && !data && tab !== 'gstr2b' && tab !== 'itc'}
          hideToolbar={booksSelfContained}
          onHelp={() => setGuideOpen(true)}
        >
          {!booksSelfContained && data && (
            <div className="flex justify-end gap-2 -mt-2">
              {canExport && (
                <button
                  type="button"
                  onClick={exportRows}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-[var(--dg-card-border)] dg-ink hover:bg-[var(--dg-input)]"
                >
                  <Download size={14} /> CSV
                </button>
              )}
              <button
                type="button"
                onClick={handlePrint}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-[var(--dg-card-border)] dg-ink hover:bg-[var(--dg-input)]"
              >
                <Printer size={14} /> Print
              </button>
            </div>
          )}
          {reportBody}
        </AccountsPanel>
      </motion.div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3 sm:space-y-6">
      <AccountsGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} activeTab={tab} />
      <div className="flex items-center justify-between flex-wrap gap-2 sm:gap-4">
        <div className="hidden sm:block">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <BarChart3 size={22} /> {getTabLabel('accounts', 'Accounts & Reports')}
          </h2>
          <p className="text-sm text-gray-500">
            {booksModuleOn
              ? 'Statements, ledgers, vouchers, GST, and registers — all in one place'
              : 'Financial statements, GST reports, registers — all in one place'}
          </p>
        </div>
        <div className="flex gap-1.5 sm:gap-2 w-full sm:w-auto justify-end">
          <AccountsHelpButton onClick={() => setGuideOpen(true)} className="text-[11px] sm:text-sm py-1.5 sm:py-2" />
          {!booksSelfContained && data && (
            <>
              {canExport && (
                <button
                  type="button"
                  onClick={exportRows}
                  className="flex items-center gap-1 px-2.5 sm:px-4 py-1.5 sm:py-2 bg-emerald-600 text-white rounded-lg sm:rounded-xl text-[11px] sm:text-sm font-bold"
                >
                  <Download size={14} /> CSV
                </button>
              )}
              <button
                type="button"
                onClick={handlePrint}
                className="flex items-center gap-1 px-2.5 sm:px-4 py-1.5 sm:py-2 bg-gray-100 text-gray-700 rounded-lg sm:rounded-xl text-[11px] sm:text-sm font-bold hover:bg-gray-200"
              >
                <Printer size={14} /> Print
              </button>
            </>
          )}
        </div>
      </div>

      {/* Phone: scrollable pill groups */}
      <div className="sm:hidden space-y-2.5">
        <div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1 px-0.5">Accounts</p>
          <MobilePillTabs
            items={accountTabs.map(t => ({ id: t.key, label: t.shortLabel, icon: <t.icon /> }))}
            value={tab}
            onChange={selectTab}
          />
        </div>
        <div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1 px-0.5">Reports</p>
          <MobilePillTabs
            items={reportTabs.map(t => ({ id: t.key, label: t.shortLabel, icon: <t.icon /> }))}
            value={tab}
            onChange={selectTab}
          />
        </div>
      </div>

      {/* Desktop tab chips */}
      <div className="hidden sm:block space-y-3">
        <div>
          <p className="text-[10px] font-bold text-gray-400 uppercase mb-1.5">Accounts</p>
          <div className="flex gap-1.5 flex-wrap">
            {accountTabs.map(t => (
              <button
                key={t.key}
                type="button"
                onClick={() => selectTab(t.key)}
                className={cn(
                  'flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-all',
                  tab === t.key ? 'bg-brand text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200',
                )}
              >
                <t.icon size={14} /> {t.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="text-[10px] font-bold text-gray-400 uppercase mb-1.5">Reports</p>
          <div className="flex gap-1.5 flex-wrap">
            {reportTabs.map(t => (
              <button
                key={t.key}
                type="button"
                onClick={() => selectTab(t.key)}
                className={cn(
                  'flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-all',
                  tab === t.key ? 'bg-brand text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200',
                )}
              >
                <t.icon size={14} /> {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filters / date bar */}
      {!booksSelfContained && (
        <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 shadow-sm p-3 sm:p-4">
          <div
            className={cn(
              'grid gap-2 sm:flex sm:items-end sm:gap-3 sm:flex-wrap',
              showDateRange || tab === 'gst' || tab === 'itc' || tab === 'ledger' ? 'grid-cols-2' : 'grid-cols-1',
            )}
          >
            {showDateRange && (
              <>
                <div className="min-w-0">
                  <label className="text-[10px] sm:text-xs font-bold text-gray-400 uppercase tracking-wide block mb-1">
                    From
                  </label>
                  <input
                    type="date"
                    value={from}
                    onChange={e => setFrom(e.target.value)}
                    className={dateControlClass}
                  />
                </div>
                <div className="min-w-0">
                  <label className="text-[10px] sm:text-xs font-bold text-gray-400 uppercase tracking-wide block mb-1">
                    To
                  </label>
                  <input type="date" value={to} onChange={e => setTo(e.target.value)} className={dateControlClass} />
                </div>
                <div className="col-span-2 min-w-0 flex flex-wrap items-end gap-2">
                  <FinancialYearSelect
                    value={fyStartYear}
                    from={from}
                    to={to}
                    onChange={applyFyYear}
                    label={t('common.financialYear')}
                  />
                  <div className="min-w-0">
                    <label className="text-[10px] sm:text-xs font-bold text-gray-400 uppercase tracking-wide block mb-1">
                      Period
                    </label>
                    <PeriodPresetChips presets={periodPresets} activeId={periodPreset} onSelect={applyPeriod} />
                  </div>
                </div>
              </>
            )}
            {tab === 'ledger' && (
              <div className="col-span-2 sm:col-span-1 min-w-0 sm:min-w-[10rem]">
                <label className="text-[10px] sm:text-xs font-bold text-gray-400 uppercase tracking-wide block mb-1">
                  Type
                </label>
                <select
                  value={ledgerFilter}
                  onChange={e => setLedgerFilter(e.target.value)}
                  className={dateControlClass}
                >
                  <option value="all">Cash book</option>
                  <option value="sales">Sales/Distribution</option>
                  <option value="purchases">Purchases</option>
                  <option value="payments">Payments</option>
                </select>
              </div>
            )}
            {(tab === 'gst' || tab === 'itc') && (
              <>
                {tab !== 'itc' && (
                  <div className="min-w-0">
                    <label className="text-[10px] sm:text-xs font-bold text-gray-400 uppercase tracking-wide block mb-1">
                      Month
                    </label>
                    <select
                      value={gstMonth}
                      onChange={e => setGstMonth(parseInt(e.target.value))}
                      className={dateControlClass}
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(m => (
                        <option key={m} value={m}>
                          {new Date(2000, m - 1).toLocaleString('en', { month: 'long' })}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="min-w-0">
                  <label className="text-[10px] sm:text-xs font-bold text-gray-400 uppercase tracking-wide block mb-1">
                    {tab === 'itc' ? 'FY Start Year' : 'Year'}
                  </label>
                  <input
                    type="number"
                    value={tab === 'itc' ? (gstMonth <= 3 ? gstYear - 1 : gstYear) : gstYear}
                    onChange={e => {
                      const v = parseInt(e.target.value);
                      if (tab === 'itc') {
                        setGstYear(v);
                        setGstMonth(4);
                      } else setGstYear(v);
                    }}
                    className={dateControlClass}
                  />
                </div>
              </>
            )}
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="col-span-2 sm:col-span-1 flex items-center justify-center gap-1.5 h-10 px-4 sm:px-5 bg-brand text-white rounded-lg text-[13px] sm:text-sm font-bold disabled:opacity-60"
            >
              <Search size={15} /> {loading ? 'Loading...' : 'Generate'}
            </button>
            {tab === 'gst' && (
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    `/api/reports/gstr1?download=1&month=${gstMonth}&year=${gstYear}`,
                    `GSTR1_${gstYear}_${String(gstMonth).padStart(2, '0')}.json`,
                  )
                }
                className="col-span-2 sm:col-span-1 flex items-center justify-center gap-1.5 h-10 px-4 sm:px-5 bg-emerald-600 text-white rounded-lg text-[13px] sm:text-sm font-bold hover:bg-emerald-700"
              >
                <Download size={15} /> GSTR-1 JSON
              </button>
            )}
          </div>
        </div>
      )}

      {reportBody}

      {!booksSelfContained && !loading && !data && tab !== 'gstr2b' && tab !== 'itc' && (
        <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 shadow-sm p-8 sm:p-12 text-center text-gray-400">
          <BarChart3 size={40} className="mx-auto mb-2.5 opacity-30 sm:mb-3 sm:size-12" />
          <p className="font-medium text-sm sm:text-base">Select a statement and click Generate</p>
        </div>
      )}
    </motion.div>
  );
}

function StatCard({ label, value, color, sub }: { label: string; value: string; color: string; sub?: string }) {
  return (
    <div className="bg-white rounded-xl border border-gray-100 p-4">
      <p className="text-xs font-bold text-gray-400 uppercase">{label}</p>
      <p className={cn('text-xl font-bold mt-1', color)}>{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  );
}

type FineRow = { purity: number; pieces: number; netWeight: number; fineWeight: number };

function FineMetalLedger({ data }: { data: Record<string, unknown> }) {
  const totals = (data.totals || {}) as { fineIn?: number; fineOut?: number; fineOnHand?: number };
  const intake = (data.intake || []) as FineRow[];
  const sold = (data.sold || []) as FineRow[];
  const inStock = (data.inStock || []) as FineRow[];

  const Section = ({ title, rows }: { title: string; rows: FineRow[] }) => (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="px-4 py-2 bg-gray-50 border-b border-gray-100">
        <span className="text-sm font-bold text-gray-700">{title}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="px-3 py-2 text-left text-xs font-bold text-gray-400 uppercase">Purity ‰</th>
              <th className="px-3 py-2 text-right text-xs font-bold text-gray-400 uppercase">Pieces</th>
              <th className="px-3 py-2 text-right text-xs font-bold text-gray-400 uppercase">Net (g)</th>
              <th className="px-3 py-2 text-right text-xs font-bold text-gray-400 uppercase">Fine (g)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-gray-400">
                  No rows
                </td>
              </tr>
            ) : (
              rows.map(r => (
                <tr key={`${title}-${r.purity}`} className="hover:bg-gray-50/50">
                  <td className="px-3 py-2 font-mono">{r.purity}</td>
                  <td className="px-3 py-2 text-right">{r.pieces}</td>
                  <td className="px-3 py-2 text-right">{Number(r.netWeight).toFixed(3)}</td>
                  <td className="px-3 py-2 text-right font-bold">{Number(r.fineWeight).toFixed(3)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatCard
          label="Fine In (intake)"
          value={`${Number(totals.fineIn || 0).toFixed(3)} g`}
          color="text-emerald-600"
        />
        <StatCard label="Fine Out (sold)" value={`${Number(totals.fineOut || 0).toFixed(3)} g`} color="text-rose-600" />
        <StatCard label="Fine On Hand" value={`${Number(totals.fineOnHand || 0).toFixed(3)} g`} color="text-brand" />
      </div>
      <Section title="Intake by purity (period)" rows={intake} />
      <Section title="Sold by purity (period)" rows={sold} />
      <Section title="In stock by purity (current)" rows={inStock} />
    </div>
  );
}

function ProfitLoss({
  data,
  ds,
  cfg,
}: {
  data: Record<string, unknown>;
  ds: boolean;
  cfg: ReturnType<typeof useBusinessConfig>;
}) {
  const { t } = useTranslation();
  const rev = data.revenue as {
    distributionRevenue: number;
    salesRevenue: number;
    invoiceRevenue?: number;
    partyInvoiceRevenue?: number;
    cashIncomeRevenue?: number;
    total: number;
  };
  const exp = data.expenses as { purchaseCost: number; staffPayments?: number; otherExpenses?: number; total: number };
  const profit = Number(data.grossProfit) || 0;
  const margin = Number(data.profitMargin) || 0;
  const partyInv = Number(rev.partyInvoiceRevenue ?? rev.invoiceRevenue) || 0;
  const cashInv = Number(rev.cashIncomeRevenue) || 0;
  const revenueLines = [
    cfg.features.distribution &&
      rev.distributionRevenue > 0 && {
        label: tb(cfg.labels.distributionRevenue, t),
        value: rev.distributionRevenue,
      },
    cfg.features.distribution && rev.salesRevenue > 0 && { label: tb('Sales Revenue', t), value: rev.salesRevenue },
    partyInv > 0 && { label: 'Party sales (invoices)', value: partyInv },
    cashInv > 0 && { label: 'Cash income (rent/scrap/misc)', value: cashInv },
  ].filter(Boolean) as { label: string; value: number }[];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="Total Revenue" value={fmtCurrency(rev.total)} color="text-blue-600" />
        <StatCard label="Total Expenses" value={fmtCurrency(exp.total)} color="text-rose-600" />
        <StatCard
          label="Gross Profit"
          value={fmtCurrency(profit)}
          color={profit >= 0 ? 'text-emerald-600' : 'text-rose-600'}
        />
        <StatCard
          label="Profit Margin"
          value={`${margin}%`}
          color={margin >= 0 ? 'text-emerald-600' : 'text-rose-600'}
        />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <h3 className="font-bold text-sm text-gray-400 uppercase mb-4">Revenue</h3>
          <div className="space-y-3">
            {revenueLines.map(r => (
              <div key={r.label} className="flex justify-between">
                <span className="text-sm">{r.label}</span>
                <span className="font-bold text-blue-600">{fmtCurrency(r.value)}</span>
              </div>
            ))}
            <div className="border-t pt-2 flex justify-between">
              <span className="font-bold">Total Revenue</span>
              <span className="font-bold text-blue-600 text-lg">{fmtCurrency(rev.total)}</span>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <h3 className="font-bold text-sm text-gray-400 uppercase mb-4">Expenses</h3>
          <div className="space-y-3">
            {exp.purchaseCost > 0 && (
              <div className="flex justify-between">
                <span className="text-sm">{tb(cfg.labels.purchaseCost, t)}</span>
                <span className="font-bold text-rose-600">{fmtCurrency(exp.purchaseCost)}</span>
              </div>
            )}
            {(exp.staffPayments || 0) > 0 && (
              <div className="flex justify-between">
                <span className="text-sm">Staff Payments</span>
                <span className="font-bold text-rose-600">{fmtCurrency(exp.staffPayments || 0)}</span>
              </div>
            )}
            {(exp.otherExpenses || 0) > 0 && (
              <div className="flex justify-between">
                <span className="text-sm">Other Expenses</span>
                <span className="font-bold text-rose-600">{fmtCurrency(exp.otherExpenses || 0)}</span>
              </div>
            )}
            <div className="border-t pt-2 flex justify-between">
              <span className="font-bold">Total Expenses</span>
              <span className="font-bold text-rose-600 text-lg">{fmtCurrency(exp.total)}</span>
            </div>
          </div>
        </div>
      </div>
      <div
        className={cn(
          'rounded-2xl border p-6 text-center',
          profit >= 0 ? 'bg-emerald-50 border-emerald-200' : 'bg-rose-50 border-rose-200',
        )}
      >
        <p className="text-sm font-bold text-gray-400 uppercase">Gross Profit</p>
        <p className={cn('text-3xl font-bold mt-1', profit >= 0 ? 'text-emerald-600' : 'text-rose-600')}>
          {fmtCurrency(profit)}
        </p>
        <p className="text-sm text-gray-500 mt-1">{margin}% margin</p>
      </div>
    </div>
  );
}

function BalanceSheet({ data, partySingular }: { data: Record<string, unknown>; partySingular: string }) {
  const assets = data.assets as {
    inventory: number;
    receivables: number;
    distributionReceivables?: number;
    invoiceReceivables?: number;
    staffAdvances?: number;
    cashBank: number;
    total: number;
  };
  const liabilities = data.liabilities as { payables: number; total: number };
  const netWorth = Number(data.netWorth) || 0;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard label="Total Assets" value={fmtCurrency(assets.total)} color="text-blue-600" />
        <StatCard label="Total Liabilities" value={fmtCurrency(liabilities.total)} color="text-rose-600" />
        <StatCard
          label="Net Worth"
          value={fmtCurrency(netWorth)}
          color={netWorth >= 0 ? 'text-emerald-600' : 'text-rose-600'}
        />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-blue-100 shadow-sm p-6">
          <h3 className="font-bold text-sm text-blue-600 uppercase mb-4">Assets</h3>
          <div className="space-y-3">
            {assets.inventory > 0 && (
              <div className="flex justify-between">
                <span className="text-sm">Inventory (at cost)</span>
                <span className="font-bold">{fmtCurrency(assets.inventory)}</span>
              </div>
            )}
            {(assets.distributionReceivables || 0) > 0 && (
              <div className="flex justify-between">
                <span className="text-sm">{partySingular} Receivables</span>
                <span className="font-bold">{fmtCurrency(assets.distributionReceivables || 0)}</span>
              </div>
            )}
            {(assets.invoiceReceivables || 0) > 0 && (
              <div className="flex justify-between">
                <span className="text-sm">Invoice Receivables</span>
                <span className="font-bold">{fmtCurrency(assets.invoiceReceivables || 0)}</span>
              </div>
            )}
            {(assets.staffAdvances || 0) > 0 && (
              <div className="flex justify-between">
                <span className="text-sm">Staff Advances</span>
                <span className="font-bold">{fmtCurrency(assets.staffAdvances || 0)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-sm">Cash / Bank</span>
              <span className="font-bold">{fmtCurrency(assets.cashBank)}</span>
            </div>
            <div className="border-t pt-2 flex justify-between">
              <span className="font-bold">Total Assets</span>
              <span className="font-bold text-blue-600 text-lg">{fmtCurrency(assets.total)}</span>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-rose-100 shadow-sm p-6">
          <h3 className="font-bold text-sm text-rose-600 uppercase mb-4">Liabilities</h3>
          <div className="space-y-3">
            <div className="flex justify-between">
              <span className="text-sm">Payables (you owe suppliers)</span>
              <span className="font-bold">{fmtCurrency(liabilities.payables)}</span>
            </div>
            <div className="border-t pt-2 flex justify-between">
              <span className="font-bold">Total Liabilities</span>
              <span className="font-bold text-rose-600 text-lg">{fmtCurrency(liabilities.total)}</span>
            </div>
          </div>
        </div>
      </div>
      <div
        className={cn(
          'rounded-2xl border p-6 text-center',
          netWorth >= 0 ? 'bg-emerald-50 border-emerald-200' : 'bg-rose-50 border-rose-200',
        )}
      >
        <p className="text-sm font-bold text-gray-400 uppercase">Net Worth</p>
        <p className={cn('text-3xl font-bold mt-1', netWorth >= 0 ? 'text-emerald-600' : 'text-rose-600')}>
          {fmtCurrency(netWorth)}
        </p>
      </div>
    </div>
  );
}

function CashFlow({ data, ds, partySingular }: { data: Record<string, unknown>; ds: boolean; partySingular: string }) {
  const inflows = data.inflows as { vendorPayments: number; invoicePayments?: number; total: number };
  const outflows = data.outflows as {
    supplierPayments: number;
    staffPayments?: number;
    expenses?: number;
    total: number;
  };
  const net = Number(data.netCashFlow) || 0;
  const monthly = (data.monthly as { month: string; inflow: number; outflow: number; net: number }[]) || [];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          label="Total Inflows"
          value={fmtCurrency(inflows.total)}
          color="text-emerald-600"
          sub={ds ? 'Payments received' : `Received from ${partySingular.toLowerCase()}s & invoices`}
        />
        <StatCard
          label="Total Outflows"
          value={fmtCurrency(outflows.total)}
          color="text-rose-600"
          sub="Suppliers, staff & expenses"
        />
        <StatCard
          label="Net Cash Flow"
          value={fmtCurrency(net)}
          color={net >= 0 ? 'text-emerald-600' : 'text-rose-600'}
        />
      </div>
      {(inflows.vendorPayments > 0 || (inflows.invoicePayments || 0) > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <h3 className="font-bold text-sm text-gray-400 uppercase mb-3">Inflows</h3>
            <div className="space-y-2">
              {inflows.vendorPayments > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">{partySingular} Payments</span>
                  <span className="font-bold text-emerald-600">{fmtCurrency(inflows.vendorPayments)}</span>
                </div>
              )}
              {(inflows.invoicePayments || 0) > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Invoice Payments</span>
                  <span className="font-bold text-emerald-600">{fmtCurrency(inflows.invoicePayments || 0)}</span>
                </div>
              )}
              <div className="border-t pt-2 flex justify-between font-bold">
                <span>Total</span>
                <span className="text-emerald-600">{fmtCurrency(inflows.total)}</span>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <h3 className="font-bold text-sm text-gray-400 uppercase mb-3">Outflows</h3>
            <div className="space-y-2">
              {outflows.supplierPayments > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Supplier Payments</span>
                  <span className="font-bold text-rose-600">{fmtCurrency(outflows.supplierPayments)}</span>
                </div>
              )}
              {(outflows.staffPayments || 0) > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Staff Payments</span>
                  <span className="font-bold text-rose-600">{fmtCurrency(outflows.staffPayments || 0)}</span>
                </div>
              )}
              {(outflows.expenses || 0) > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Expenses</span>
                  <span className="font-bold text-rose-600">{fmtCurrency(outflows.expenses || 0)}</span>
                </div>
              )}
              <div className="border-t pt-2 flex justify-between font-bold">
                <span>Total</span>
                <span className="text-rose-600">{fmtCurrency(outflows.total)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
      {monthly.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-4 py-3 bg-gray-50 border-b border-gray-100">
            <span className="text-sm font-bold text-gray-600">Monthly Breakdown</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50">
                  <th className="px-4 py-2 text-left text-xs font-bold text-gray-400 uppercase">Month</th>
                  <th className="px-4 py-2 text-right text-xs font-bold text-emerald-500 uppercase">Inflow</th>
                  <th className="px-4 py-2 text-right text-xs font-bold text-rose-500 uppercase">Outflow</th>
                  <th className="px-4 py-2 text-right text-xs font-bold text-gray-400 uppercase">Net</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {monthly.map((m, i) => (
                  <tr key={i}>
                    <td className="px-4 py-2 font-medium">{m.month}</td>
                    <td className="px-4 py-2 text-right text-emerald-600">{fmtCurrency(m.inflow)}</td>
                    <td className="px-4 py-2 text-right text-rose-600">{fmtCurrency(m.outflow)}</td>
                    <td
                      className={cn(
                        'px-4 py-2 text-right font-bold',
                        m.net >= 0 ? 'text-emerald-600' : 'text-rose-600',
                      )}
                    >
                      {fmtCurrency(m.net)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function Ledger({ data }: { data: Record<string, unknown> }) {
  const entries =
    (data.entries as {
      date: string;
      type: string;
      particulars: string;
      refId: string;
      debit: number;
      credit: number;
      balance: number;
    }[]) || [];
  const totals = data.totals as { debit: number; credit: number };
  const typeColors: Record<string, string> = {
    Distribution: 'bg-blue-50 text-blue-600',
    Sale: 'bg-emerald-50 text-emerald-600',
    Invoice: 'bg-violet-50 text-violet-600',
    'Cash Income': 'bg-teal-50 text-teal-700',
    Purchase: 'bg-amber-50 text-amber-600',
    'Payment Received': 'bg-green-50 text-green-600',
    'Invoice Payment': 'bg-green-50 text-green-600',
    'Payment Made': 'bg-rose-50 text-rose-600',
    'Staff Salary': 'bg-purple-50 text-purple-600',
    'Staff Advance': 'bg-amber-50 text-amber-600',
    'Advance Repaid': 'bg-blue-50 text-blue-600',
    'Staff Bonus': 'bg-purple-50 text-purple-600',
    'Staff Deduction': 'bg-rose-50 text-rose-600',
  };
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="px-4 py-3 bg-gray-50 border-b border-gray-100 flex items-center justify-between">
        <span className="text-sm font-bold text-gray-600">{entries.length} entries</span>
        <span className="text-xs text-gray-400">
          Debit: {fmtCurrency(totals.debit)} | Credit: {fmtCurrency(totals.credit)}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50">
              <th className="px-3 py-2.5 text-left text-xs font-bold text-gray-400 uppercase">Date</th>
              <th className="px-3 py-2.5 text-left text-xs font-bold text-gray-400 uppercase">Type</th>
              <th className="px-3 py-2.5 text-left text-xs font-bold text-gray-400 uppercase">Particulars</th>
              <th className="px-3 py-2.5 text-right text-xs font-bold text-gray-400 uppercase">Debit</th>
              <th className="px-3 py-2.5 text-right text-xs font-bold text-gray-400 uppercase">Credit</th>
              <th className="px-3 py-2.5 text-right text-xs font-bold text-gray-400 uppercase">Balance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {entries.map((e, i) => (
              <tr key={i} className="hover:bg-gray-50/50">
                <td className="px-3 py-2 whitespace-nowrap">{formatDate(e.date)}</td>
                <td className="px-3 py-2">
                  <span
                    className={cn(
                      'px-2 py-0.5 rounded-full text-xs font-bold',
                      typeColors[e.type] || 'bg-gray-100 text-gray-600',
                    )}
                  >
                    {e.type}
                  </span>
                </td>
                <td className="px-3 py-2 text-gray-700">{e.particulars}</td>
                <td className="px-3 py-2 text-right font-medium">{e.debit > 0 ? fmtCurrency(e.debit) : '—'}</td>
                <td className="px-3 py-2 text-right font-medium">{e.credit > 0 ? fmtCurrency(e.credit) : '—'}</td>
                <td
                  className={cn(
                    'px-3 py-2 text-right font-bold',
                    e.balance >= 0 ? 'text-emerald-600' : 'text-rose-600',
                  )}
                >
                  {fmtCurrency(e.balance)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-gray-300 bg-gray-50 font-bold">
              <td colSpan={3} className="px-3 py-2.5">
                Total
              </td>
              <td className="px-3 py-2.5 text-right">{fmtCurrency(totals.debit)}</td>
              <td className="px-3 py-2.5 text-right">{fmtCurrency(totals.credit)}</td>
              <td className="px-3 py-2.5 text-right">{fmtCurrency(totals.debit - totals.credit)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function DayBook({ data, ds }: { data: Record<string, unknown>; ds: boolean }) {
  const rawEntries =
    (data.entries as {
      id: string;
      type: string;
      party: string;
      product?: string;
      debit: number;
      credit: number;
      method?: string;
    }[]) || [];
  const entries = ds ? rawEntries.map(e => ({ ...e, type: e.type === 'Distribution' ? 'Sale' : e.type })) : rawEntries;
  const totalDebit = Number(data.totalDebit) || 0;
  const totalCredit = Number(data.totalCredit) || 0;
  const typeColors: Record<string, string> = {
    Sale: 'bg-emerald-50 text-emerald-600',
    Distribution: 'bg-blue-50 text-blue-600',
    Purchase: 'bg-amber-50 text-amber-600',
    'Payment Received': 'bg-green-50 text-green-600',
    'Payment Made': 'bg-rose-50 text-rose-600',
    'Staff Salary': 'bg-purple-50 text-purple-600',
    'Staff Advance': 'bg-amber-50 text-amber-600',
    'Advance Repaid': 'bg-blue-50 text-blue-600',
    'Staff Bonus': 'bg-purple-50 text-purple-600',
    'Staff Deduction': 'bg-rose-50 text-rose-600',
  };
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="px-4 py-3 bg-gray-50 border-b border-gray-100 flex items-center justify-between">
        <span className="text-sm font-bold text-gray-600">
          {entries.length} transactions — {data.date as string}
        </span>
        <span className="text-xs text-gray-400">
          In: {fmtCurrency(totalDebit)} | Out: {fmtCurrency(totalCredit)} | Net: {fmtCurrency(totalDebit - totalCredit)}
        </span>
      </div>
      {entries.length === 0 ? (
        <div className="p-8 text-center text-gray-400">
          <p>No transactions on this date</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                <th className="px-3 py-2.5 text-left text-xs font-bold text-gray-400 uppercase">Type</th>
                <th className="px-3 py-2.5 text-left text-xs font-bold text-gray-400 uppercase">Party</th>
                <th className="px-3 py-2.5 text-left text-xs font-bold text-gray-400 uppercase">Product</th>
                <th className="px-3 py-2.5 text-left text-xs font-bold text-gray-400 uppercase">Method</th>
                <th className="px-3 py-2.5 text-right text-xs font-bold text-gray-400 uppercase">Debit (In)</th>
                <th className="px-3 py-2.5 text-right text-xs font-bold text-gray-400 uppercase">Credit (Out)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {entries.map((e, i) => (
                <tr key={i} className="hover:bg-gray-50/50">
                  <td className="px-3 py-2">
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-full text-xs font-bold',
                        typeColors[e.type] || 'bg-gray-100 text-gray-600',
                      )}
                    >
                      {e.type}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-medium">{e.party}</td>
                  <td className="px-3 py-2 text-gray-600">{e.product || '—'}</td>
                  <td className="px-3 py-2 text-gray-500 text-xs">{e.method || '—'}</td>
                  <td className="px-3 py-2 text-right font-medium text-emerald-600">
                    {e.debit > 0 ? fmtCurrency(e.debit) : '—'}
                  </td>
                  <td className="px-3 py-2 text-right font-medium text-rose-600">
                    {e.credit > 0 ? fmtCurrency(e.credit) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-gray-300 bg-gray-50 font-bold">
                <td colSpan={4} className="px-3 py-2.5">
                  Total
                </td>
                <td className="px-3 py-2.5 text-right text-emerald-600">{fmtCurrency(totalDebit)}</td>
                <td className="px-3 py-2.5 text-right text-rose-600">{fmtCurrency(totalCredit)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}

function NotesView({
  data,
  onRefresh,
  partySingular,
}: {
  data: Record<string, unknown>;
  onRefresh: () => void;
  partySingular: string;
}) {
  const notes = (Array.isArray(data) ? data : []) as {
    id: string;
    noteNumber: string;
    noteType: string;
    vendorName?: string;
    customerName?: string;
    noteDate: string;
    total: number;
    reason?: string;
    status: string;
    referenceInvoice?: string;
    referenceType?: string | null;
    referenceId?: string | null;
  }[];
  const [creating, setCreating] = React.useState(false);
  const [billUnits, setBillUnits] = React.useState<string[]>(() => normalizeBillUnits(undefined));
  const emptyNoteForm = {
    noteType: 'credit' as 'credit' | 'debit',
    vendorName: '',
    customerName: '',
    reason: '',
    referenceInvoice: '',
    referenceType: '' as '' | 'invoice' | 'distribution' | 'quotation',
    referenceId: '',
    items: [{ description: '', quantity: 1, unit: DEFAULT_BILL_UNIT, price: 0, withGst: true }],
  };
  const [noteForm, setNoteForm] = React.useState(emptyNoteForm);
  const [submitting, setSubmitting] = React.useState(false);
  const { toast } = useToast();

  React.useEffect(() => {
    api.settings
      .getBillSettings()
      .then(s => {
        const units = normalizeBillUnits(s?.billUnits);
        const unitDefault = defaultBillUnit(units);
        setBillUnits(units);
        setNoteForm(prev => ({
          ...prev,
          items: prev.items.map(it => ({ ...it, unit: unitDefault })),
        }));
      })
      .catch(() => {});
  }, []);

  const handleCreate = async () => {
    if (noteForm.items.filter(i => i.description && i.price > 0).length === 0) return;
    setSubmitting(true);
    try {
      await fetchApi('/accounts/notes', {
        method: 'POST',
        body: JSON.stringify({
          ...noteForm,
          referenceType: noteForm.referenceType || undefined,
          referenceId: noteForm.referenceId || undefined,
          items: noteForm.items
            .filter(i => i.description && i.price > 0)
            .map(i => ({ ...i, unit: defaultBillUnit(billUnits) })),
        }),
      });
      setCreating(false);
      setNoteForm({
        ...emptyNoteForm,
        items: [{ description: '', quantity: 1, unit: defaultBillUnit(billUnits), price: 0, withGst: true }],
      });
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save note', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="px-4 py-2 bg-brand text-white rounded-xl text-sm font-bold"
        >
          + New Note
        </button>
      </div>
      {notes.length === 0 && !creating && (
        <div className="bg-white rounded-xl border border-gray-100 p-8 text-center text-gray-400">
          No credit/debit notes yet
        </div>
      )}
      {notes.map(n => (
        <div
          key={n.id}
          className={cn(
            'bg-white rounded-xl border shadow-sm p-4 flex items-center justify-between',
            n.noteType === 'credit' ? 'border-emerald-200' : 'border-rose-200',
          )}
        >
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm">{n.noteNumber}</span>
              <span
                className={cn(
                  'px-2 py-0.5 rounded-full text-[10px] font-bold',
                  n.noteType === 'credit' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700',
                )}
              >
                {n.noteType === 'credit' ? 'Credit Note' : 'Debit Note'}
              </span>
            </div>
            <p className="text-sm text-gray-600">
              {n.vendorName || n.customerName || 'N/A'} — {formatDate(n.noteDate)}
            </p>
            {n.reason && <p className="text-xs text-gray-400">{n.reason}</p>}
            {(n.referenceType || n.referenceInvoice) && (
              <p className="text-xs text-gray-400">
                Ref{n.referenceType ? ` (${n.referenceType})` : ''}: {n.referenceId || n.referenceInvoice}
              </p>
            )}
          </div>
          <div className="text-right">
            <p className={cn('font-bold text-lg', n.noteType === 'credit' ? 'text-emerald-600' : 'text-rose-600')}>
              ₹{n.total.toLocaleString('en-IN')}
            </p>
          </div>
        </div>
      ))}
      {creating && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-4">
          <h3 className="font-bold text-lg">New Credit / Debit Note</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Type</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setNoteForm({ ...noteForm, noteType: 'credit' })}
                  className={cn(
                    'flex-1 py-2 rounded-xl text-sm font-bold',
                    noteForm.noteType === 'credit' ? 'bg-emerald-500 text-white' : 'bg-gray-100 text-gray-600',
                  )}
                >
                  Credit Note
                </button>
                <button
                  type="button"
                  onClick={() => setNoteForm({ ...noteForm, noteType: 'debit' })}
                  className={cn(
                    'flex-1 py-2 rounded-xl text-sm font-bold',
                    noteForm.noteType === 'debit' ? 'bg-rose-500 text-white' : 'bg-gray-100 text-gray-600',
                  )}
                >
                  Debit Note
                </button>
              </div>
            </div>
            <div>
              <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Party Name</label>
              <input
                value={noteForm.vendorName}
                onChange={e => setNoteForm({ ...noteForm, vendorName: e.target.value })}
                className="w-full px-4 py-2 border border-gray-200 rounded-xl text-sm"
                placeholder={`${partySingular} or customer name`}
              />
            </div>
            <div>
              <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Reason</label>
              <input
                value={noteForm.reason}
                onChange={e => setNoteForm({ ...noteForm, reason: e.target.value })}
                className="w-full px-4 py-2 border border-gray-200 rounded-xl text-sm"
                placeholder="Return, refund, price adjustment..."
              />
            </div>
            <div>
              <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Reference label</label>
              <input
                value={noteForm.referenceInvoice}
                onChange={e => setNoteForm({ ...noteForm, referenceInvoice: e.target.value })}
                className="w-full px-4 py-2 border border-gray-200 rounded-xl text-sm"
                placeholder="Invoice / challan number (display)"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Linked document type</label>
              <select
                value={noteForm.referenceType}
                onChange={e =>
                  setNoteForm({
                    ...noteForm,
                    referenceType: e.target.value as typeof noteForm.referenceType,
                  })
                }
                className="w-full px-4 py-2 border border-gray-200 rounded-xl text-sm"
              >
                <option value="">None</option>
                <option value="invoice">Standalone invoice</option>
                <option value="distribution">Distribution batch</option>
                <option value="quotation">Quotation</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Linked document id</label>
              <input
                value={noteForm.referenceId}
                onChange={e => setNoteForm({ ...noteForm, referenceId: e.target.value })}
                className="w-full px-4 py-2 border border-gray-200 rounded-xl text-sm"
                placeholder="Internal id (INV-… / batch / QT-…)"
                disabled={!noteForm.referenceType}
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-bold text-gray-400 uppercase block mb-2">Items</label>
            {noteForm.items.map((item, i) => (
              <div key={i} className="flex gap-2 mb-2">
                <input
                  value={item.description}
                  onChange={e =>
                    setNoteForm({
                      ...noteForm,
                      items: noteForm.items.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)),
                    })
                  }
                  className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm"
                  placeholder="Description"
                />
                <input
                  type="text"
                  inputMode="decimal"
                  value={item.quantity || ''}
                  onChange={e => {
                    const v = e.target.value.replace(/[^0-9.]/g, '');
                    setNoteForm({
                      ...noteForm,
                      items: noteForm.items.map((x, j) =>
                        j === i ? { ...x, quantity: v ? parseBillQty(v, 0) : 0 } : x,
                      ),
                    });
                  }}
                  className="w-16 px-2 py-2 border border-gray-200 rounded-lg text-sm text-center"
                  placeholder="Qty"
                />
                <BillLineUnitLabel unit={normalizeLineUnit(item.unit, defaultBillUnit(billUnits))} />
                <input
                  type="text"
                  inputMode="decimal"
                  value={item.price || ''}
                  onChange={e => {
                    const v = e.target.value.replace(/[^0-9.]/g, '');
                    setNoteForm({
                      ...noteForm,
                      items: noteForm.items.map((x, j) => (j === i ? { ...x, price: v ? parseFloat(v) : 0 } : x)),
                    });
                  }}
                  className="w-24 px-2 py-2 border border-gray-200 rounded-lg text-sm text-center"
                  placeholder="₹ Price"
                />
                {noteForm.items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setNoteForm({ ...noteForm, items: noteForm.items.filter((_, j) => j !== i) })}
                    className="text-rose-400 hover:text-rose-600 px-1"
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                setNoteForm({
                  ...noteForm,
                  items: [
                    ...noteForm.items,
                    { description: '', quantity: 1, unit: defaultBillUnit(billUnits), price: 0, withGst: true },
                  ],
                })
              }
              className="text-sm font-bold text-brand"
            >
              + Add Item
            </button>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="flex-1 py-2 border rounded-xl font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleCreate}
              disabled={submitting}
              className={cn(
                'flex-1 py-2 text-white rounded-xl font-bold disabled:opacity-60',
                noteForm.noteType === 'credit' ? 'bg-emerald-600' : 'bg-rose-600',
              )}
            >
              {submitting ? 'Saving...' : `Create ${noteForm.noteType === 'credit' ? 'Credit' : 'Debit'} Note`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ReportTable({
  tab,
  data,
  ds,
  partySingular,
  gstSection,
  onGstSection,
}: {
  tab: string;
  data: Record<string, unknown>;
  ds: boolean;
  partySingular: string;
  gstSection: Gstr1Section;
  onGstSection: (s: Gstr1Section) => void;
}) {
  const [outstandingView, setOutstandingView] = useState<'party' | 'bills'>('party');
  const partyRows = (data.rows as Record<string, unknown>[]) || [];
  const billRows = (data.bills as Record<string, unknown>[]) || [];
  const billWise = tab === 'outstanding' && outstandingView === 'bills';
  const rows = billWise ? billRows : partyRows;
  const totals = (data.totals as Record<string, number>) || {};
  const count = billWise ? (data.billCount as number) || billRows.length : (data.count as number) || partyRows.length;

  if (tab === 'gst') {
    return (
      <Gstr1Sections
        data={data as Gstr1SummaryData}
        partySingular={partySingular}
        section={gstSection}
        onSection={onGstSection}
      />
    );
  }

  const cols =
    tab === 'outstanding' && billWise
      ? [
          { k: 'partyName', l: partySingular },
          { k: 'billNumber', l: 'Bill No' },
          { k: 'billDate', l: 'Date' },
          { k: 'billed', l: 'Billed', r: true },
          { k: 'paid', l: 'Paid', r: true },
          { k: 'balance', l: 'Balance', r: true },
          { k: 'days', l: 'Days', r: true },
          { k: 'ageBucket', l: 'Age' },
        ]
      : tab === 'outstanding'
        ? [
            { k: 'vendorName', l: partySingular },
            { k: 'totalBilled', l: 'Billed', r: true },
            { k: 'totalPaid', l: 'Paid', r: true },
            ...(data.source === 'invoice_finance'
              ? [
                  { k: 'billDue', l: 'Bill due', r: true },
                  { k: 'advanceBalance', l: 'Advance', r: true },
                ]
              : []),
            { k: 'balance', l: data.source === 'invoice_finance' ? 'Net' : 'Balance', r: true },
            { k: 'd0_30', l: '0-30d', r: true },
            { k: 'd31_60', l: '31-60d', r: true },
            { k: 'd61_90', l: '61-90d', r: true },
            { k: 'd90plus', l: '90+d', r: true },
          ]
        : tab === 'stock'
          ? [
              { k: 'name', l: 'Product' },
              { k: 'hsnCode', l: 'HSN' },
              { k: 'unitPrice', l: 'Price', r: true },
              { k: 'inStock', l: 'InStock', r: true },
              ...(!ds ? [{ k: 'withVendors', l: `${partySingular}s`, r: true }] : []),
              { k: 'sold', l: 'Sold', r: true },
              { k: 'closingStock', l: 'Closing', r: true },
              { k: 'stockValue', l: 'Value', r: true },
            ]
          : tab === 'payments'
            ? [
                { k: 'date', l: 'Date' },
                { k: 'vendorName', l: partySingular },
                { k: 'amount', l: 'Amount', r: true },
                { k: 'method', l: 'Method' },
                { k: 'reference', l: 'Ref' },
              ]
            : tab === 'sales'
              ? [
                  { k: 'date', l: 'Date' },
                  { k: 'customerName', l: 'Customer' },
                  { k: 'productName', l: 'Product' },
                  { k: 'hsnCode', l: 'HSN' },
                  { k: 'taxableValue', l: 'Taxable', r: true },
                  { k: 'cgst', l: 'CGST', r: true },
                  { k: 'sgst', l: 'SGST', r: true },
                  { k: 'total', l: 'Total', r: true },
                ]
              : [
                  { k: 'date', l: 'Date' },
                  { k: 'vendorName', l: partySingular },
                  { k: 'productName', l: 'Product' },
                  { k: 'hsnCode', l: 'HSN' },
                  { k: 'taxableValue', l: 'Taxable', r: true },
                  { k: 'cgst', l: 'CGST', r: true },
                  { k: 'sgst', l: 'SGST', r: true },
                  { k: 'total', l: 'Total', r: true },
                ];

  const billTotals = billWise
    ? {
        billed: billRows.reduce((s, r) => s + (Number(r.billed) || 0), 0),
        paid: billRows.reduce((s, r) => s + (Number(r.paid) || 0), 0),
        balance: billRows.reduce((s, r) => s + (Number(r.balance) || 0), 0),
      }
    : null;
  const footTotals = billWise ? billTotals! : totals;

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="px-4 py-2 bg-gray-50 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-bold text-gray-600">{count} records</span>
        {tab === 'outstanding' && (
          <div className="flex flex-wrap items-center gap-3">
            {data.source === 'invoice_finance' ? (
              <p className="text-[11px] text-gray-400 max-w-xs">
                Bill-to-bill = open invoices. Party Paid includes Collections advances. Pay in Collections.
              </p>
            ) : null}
            <div className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setOutstandingView('party')}
                className={cn(
                  'rounded-md px-2.5 py-1',
                  outstandingView === 'party' ? 'bg-slate-800 text-white' : 'text-gray-600 hover:bg-gray-50',
                )}
              >
                Party-wise
              </button>
              <button
                type="button"
                onClick={() => setOutstandingView('bills')}
                className={cn(
                  'rounded-md px-2.5 py-1',
                  outstandingView === 'bills' ? 'bg-slate-800 text-white' : 'text-gray-600 hover:bg-gray-50',
                )}
              >
                Bill-to-bill
              </button>
            </div>
          </div>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              {cols.map(c => (
                <th
                  key={c.k}
                  className={cn(
                    'px-3 py-2 text-xs font-bold text-gray-400 uppercase whitespace-nowrap',
                    c.r ? 'text-right' : 'text-left',
                  )}
                >
                  {c.l}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={cols.length} className="px-3 py-8 text-center text-gray-400">
                  No outstanding balances
                </td>
              </tr>
            ) : (
              rows.map((r, i) => (
                <tr key={i} className="hover:bg-gray-50/50">
                  {cols.map(c => (
                    <td key={c.k} className={cn('px-3 py-2 whitespace-nowrap', c.r ? 'text-right' : '')}>
                      {c.k === 'date' || c.k === 'billDate'
                        ? formatDate(r[c.k] as string)
                        : c.k === 'days' || c.k === 'ageBucket'
                          ? ((r[c.k] as string | number) ?? '—')
                          : typeof r[c.k] === 'number'
                            ? c.r
                              ? fmtCurrency(r[c.k] as number)
                              : r[c.k]
                            : (r[c.k] as string) || '—'}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
          {Object.keys(footTotals).length > 0 && rows.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-gray-300 bg-gray-50 font-bold">
                {cols.map((c, ci) => (
                  <td key={c.k} className={cn('px-3 py-2', c.r ? 'text-right' : '')}>
                    {ci === 0 ? 'Total' : footTotals[c.k] !== undefined ? fmtCurrency(footTotals[c.k]) : ''}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

// GSTR-2B Reconciliation — upload JSON from GST portal, match against purchases (+ local IMS)
type ReconRow = {
  status: string;
  supplier: string;
  ctin: string;
  invoiceNumber: string;
  date: string;
  twoBVal: number;
  bookVal: number;
  diff: number;
  itcAvailable: boolean;
  source?: 'ops' | 'books' | 'both' | null;
  imsAction?: 'accept' | 'hold' | 'reject' | null;
};
function Gstr2bReconciliation() {
  const { toast } = useToast();
  const [rows, setRows] = React.useState<ReconRow[]>([]);
  const [stats, setStats] = React.useState<Record<string, number>>({});
  const [rtnprd, setRtnprd] = React.useState<string | null>(null);
  const [filter, setFilter] = React.useState('all');
  const [uploading, setUploading] = React.useState(false);
  const [savingKey, setSavingKey] = React.useState<string | null>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const res = await fetchApi<{
        rows: ReconRow[];
        stats: Record<string, number>;
        rtnprd?: string | null;
      }>('/gstr2b/reconcile', {
        method: 'POST',
        body: JSON.stringify(json),
      });
      setRows(res.rows);
      setStats(res.stats);
      setRtnprd(res.rtnprd || null);
      toast(`Reconciled ${res.stats.total} invoices`, 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const setImsAction = async (row: ReconRow, action: '' | 'accept' | 'hold' | 'reject') => {
    if (!rtnprd) {
      toast('Upload a 2B JSON that includes rtnprd/fp so IMS actions can be saved for that period', 'error');
      return;
    }
    const key = `${row.ctin}::${row.invoiceNumber}`;
    setSavingKey(key);
    try {
      await fetchApi('/gstr2b/ims-actions', {
        method: 'PUT',
        body: JSON.stringify({
          rtnprd,
          ctin: row.ctin,
          invoiceNumber: row.invoiceNumber,
          action: action || null,
        }),
      });
      setRows(prev =>
        prev.map(r =>
          r.ctin === row.ctin && r.invoiceNumber === row.invoiceNumber ? { ...r, imsAction: action || null } : r,
        ),
      );
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setSavingKey(null);
    }
  };

  const filtered = filter === 'all' ? rows : rows.filter(r => r.status === filter);

  const statusBadge = (s: string) => {
    const m: Record<string, { cls: string; label: string }> = {
      matched: { cls: 'bg-emerald-100 text-emerald-700', label: 'Matched' },
      amount_mismatch: { cls: 'bg-amber-100 text-amber-700', label: 'Mismatch' },
      book_only: { cls: 'bg-rose-100 text-rose-700', label: 'Books Only' },
      twob_only: { cls: 'bg-purple-100 text-purple-700', label: '2B Only' },
    };
    const b = m[s] || { cls: 'bg-gray-100 text-gray-600', label: s };
    return <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full', b.cls)}>{b.label}</span>;
  };

  const sourceLabel = (s: ReconRow['source']) => {
    if (s === 'ops') return 'Ops';
    if (s === 'books') return 'Books';
    if (s === 'both') return 'Both';
    return '—';
  };

  const imsLabel = (a: ReconRow['imsAction']) => {
    if (a === 'accept') return 'Accept';
    if (a === 'hold') return 'Hold';
    if (a === 'reject') return 'Reject';
    return '';
  };

  const exportCsv = () => {
    exportToCsv(
      filtered.map(r => ({
        Status: r.status,
        Supplier: r.supplier,
        GSTIN: r.ctin,
        Invoice: r.invoiceNumber,
        Date: r.date,
        Source: sourceLabel(r.source),
        '2B Value': r.twoBVal,
        'Book Value': r.bookVal,
        Difference: r.diff,
        'ITC Available': r.itcAvailable ? 'Yes' : 'No',
        'IMS Action': imsLabel(r.imsAction),
        Period: rtnprd || '',
      })),
      'gstr2b-reconciliation',
    );
  };

  const pills = [
    { key: 'all', label: 'All', count: stats.total || 0, cls: 'bg-gray-100 text-gray-700' },
    { key: 'matched', label: 'Matched', count: stats.matched || 0, cls: 'bg-emerald-100 text-emerald-700' },
    {
      key: 'amount_mismatch',
      label: 'Mismatch',
      count: stats.amount_mismatch || 0,
      cls: 'bg-amber-100 text-amber-700',
    },
    { key: 'book_only', label: 'Books Only', count: stats.book_only || 0, cls: 'bg-rose-100 text-rose-700' },
    { key: 'twob_only', label: '2B Only', count: stats.twob_only || 0, cls: 'bg-purple-100 text-purple-700' },
  ];

  return (
    <div className="space-y-4">
      {/* Upload bar */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 px-4 py-2.5 bg-brand text-white rounded-xl text-sm font-bold cursor-pointer hover:bg-brand-dark transition-colors">
            <Upload size={16} />
            {uploading ? 'Processing...' : 'Upload 2B JSON'}
            <input type="file" accept=".json" onChange={handleUpload} className="hidden" disabled={uploading} />
          </label>
          <div>
            <p className="text-xs text-gray-400">
              Download GSTR-2B JSON from gst.gov.in → match Ops + Books, then triage locally (IMS-lite)
            </p>
            {rtnprd ? (
              <p className="text-[11px] text-gray-500 mt-0.5">
                Period <span className="font-mono font-semibold">{rtnprd}</span> — Accept / Hold / Reject stay on this
                device (not pushed to GST portal)
              </p>
            ) : null}
          </div>
        </div>
        {rows.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportCsv}
              className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-bold"
            >
              <Download size={16} /> CSV
            </button>
            <button
              type="button"
              onClick={() => {
                setRows([]);
                setStats({});
                setRtnprd(null);
                setFilter('all');
              }}
              className="px-4 py-2 border border-gray-200 rounded-xl text-sm font-medium hover:bg-gray-50"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Status pills */}
      {rows.length > 0 && (
        <div className="flex gap-2 flex-wrap">
          {pills.map(p => (
            <button
              type="button"
              key={p.key}
              onClick={() => setFilter(p.key)}
              className={cn(
                'px-3 py-1.5 rounded-full text-xs font-bold transition-all border',
                filter === p.key
                  ? `${p.cls} border-current`
                  : 'bg-white border-gray-200 text-gray-500 hover:border-gray-300',
              )}
            >
              {p.label}: {p.count}
            </button>
          ))}
        </div>
      )}

      {/* Results table */}
      {rows.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50/80 border-b-2 border-gray-200">
                  <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase">Status</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase text-left">Supplier</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase">Invoice</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase">Date</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase">Source</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase text-right">2B Value</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase text-right">Book Value</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase text-right">Diff</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase text-center">ITC</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-400 uppercase">IMS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map((r, i) => {
                  const rowKey = `${r.ctin}::${r.invoiceNumber}`;
                  const busy = savingKey === rowKey;
                  return (
                    <tr key={i} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3">{statusBadge(r.status)}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-gray-900 text-sm">{r.supplier}</p>
                        <p className="text-[10px] text-gray-400 font-mono">{r.ctin}</p>
                      </td>
                      <td className="px-4 py-3 text-sm font-mono text-gray-700">{r.invoiceNumber}</td>
                      <td className="px-4 py-3 text-sm text-gray-600">{r.date ? formatDate(r.date) : '—'}</td>
                      <td className="px-4 py-3 text-xs text-gray-500">{sourceLabel(r.source)}</td>
                      <td className="px-4 py-3 text-sm text-right">{r.twoBVal ? fmtCurrency(r.twoBVal) : '—'}</td>
                      <td className="px-4 py-3 text-sm text-right">{r.bookVal ? fmtCurrency(r.bookVal) : '—'}</td>
                      <td
                        className={cn(
                          'px-4 py-3 text-sm text-right font-medium',
                          Math.abs(r.diff) > 1 ? 'text-rose-600' : 'text-gray-400',
                        )}
                      >
                        {r.diff ? `₹${r.diff.toLocaleString('en-IN')}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {r.itcAvailable ? (
                          <span className="text-emerald-600 font-bold">✓</span>
                        ) : (
                          <span className="text-gray-300">✗</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={r.imsAction || ''}
                          disabled={busy || !rtnprd}
                          onChange={e => setImsAction(r, e.target.value as '' | 'accept' | 'hold' | 'reject')}
                          className="text-xs border border-gray-200 rounded-lg px-2 py-1.5 bg-white disabled:opacity-50"
                          title={!rtnprd ? 'JSON must include rtnprd/fp' : 'Local IMS decision'}
                        >
                          <option value="">—</option>
                          <option value="accept">Accept</option>
                          <option value="hold">Hold</option>
                          <option value="reject">Reject</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-gray-400">
                      No entries{filter !== 'all' ? ` with status "${filter}"` : ''}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Empty state */}
      {rows.length === 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-12 text-center">
          <FileCheck size={48} className="mx-auto mb-3 text-gray-300" />
          <p className="text-gray-500 font-medium text-lg">GSTR-2B Reconciliation</p>
          <p className="text-gray-400 text-sm mt-1">
            Upload your GSTR-2B JSON from the GST portal to reconcile with Ops purchases and Books purchase vouchers
          </p>
          <p className="text-gray-400 text-xs mt-3">
            Go to gst.gov.in → Returns → GSTR-2B → Download JSON. Mark Accept / Hold / Reject locally (IMS-lite — not
            portal sync).
          </p>
        </div>
      )}
    </div>
  );
}

// GSTR-3B computation view — output tax, ITC, net payable
function Gstr3bView({ data }: { data: Record<string, unknown> }) {
  const period = data.period as { month: number; year: number };
  const output = data.output as { taxableValue: number; cgst: number; sgst: number; igst: number; total: number };
  const reverseCharge = (data.reverseCharge as {
    taxableValue: number;
    cgst: number;
    sgst: number;
    igst: number;
    total: number;
  } | null) || { taxableValue: 0, cgst: 0, sgst: 0, igst: 0, total: 0 };
  const itc = data.itc as {
    cgst: number;
    sgst: number;
    igst: number;
    total: number;
    fromPurchases: number;
    fromReverseCharge?: number;
    fromExpenses: number;
  };
  const fromRcm = Number(itc.fromReverseCharge) || 0;
  const net = data.netPayable as { cgst: number; sgst: number; igst: number; total: number };
  const monthName = new Date(period.year, period.month - 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });

  const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="px-5 py-3 bg-gray-50 border-b border-gray-200">
        <h4 className="font-bold text-sm">{title}</h4>
      </div>
      <div className="p-5">{children}</div>
    </div>
  );

  const Row = ({
    label,
    cgst,
    sgst,
    igst,
    total,
    bold,
  }: {
    label: string;
    cgst: number;
    sgst: number;
    igst: number;
    total: number;
    bold?: boolean;
  }) => (
    <tr className={bold ? 'border-t-2 border-gray-300 font-bold bg-gray-50' : 'border-b border-gray-100'}>
      <td className="py-2.5 px-3 text-sm">{label}</td>
      <td className="py-2.5 px-3 text-sm text-right font-mono">{fmtCurrency(cgst)}</td>
      <td className="py-2.5 px-3 text-sm text-right font-mono">{fmtCurrency(sgst)}</td>
      <td className="py-2.5 px-3 text-sm text-right font-mono">{fmtCurrency(igst)}</td>
      <td className="py-2.5 px-3 text-sm text-right font-mono font-semibold">{fmtCurrency(total)}</td>
    </tr>
  );

  return (
    <div className="space-y-4">
      <div className="bg-brand/10 rounded-xl px-4 py-3 flex items-center justify-between">
        <div>
          <p className="text-sm font-bold text-brand">GSTR-3B Summary</p>
          <p className="text-xs text-gray-600">{monthName} — Copy these values to GST portal</p>
        </div>
        <button
          type="button"
          onClick={() => {
            const text = `GSTR-3B ${monthName}\n\nOutput Tax: ₹${output.total.toLocaleString('en-IN')}\n  Taxable Value: ₹${output.taxableValue.toLocaleString('en-IN')}\n  CGST: ₹${output.cgst.toLocaleString('en-IN')}\n  SGST: ₹${output.sgst.toLocaleString('en-IN')}\n\nReverse Charge (3.1d): ₹${reverseCharge.total.toLocaleString('en-IN')}\n  Taxable: ₹${reverseCharge.taxableValue.toLocaleString('en-IN')}\n\nITC Claimed: ₹${itc.total.toLocaleString('en-IN')}\n  From Purchases: ₹${itc.fromPurchases.toLocaleString('en-IN')}\n  From RCM: ₹${fromRcm.toLocaleString('en-IN')}\n  From Expenses: ₹${itc.fromExpenses.toLocaleString('en-IN')}\n\nNet Tax Payable: ₹${net.total.toLocaleString('en-IN')}\n  CGST: ₹${net.cgst.toLocaleString('en-IN')}\n  SGST: ₹${net.sgst.toLocaleString('en-IN')}`;
            navigator.clipboard.writeText(text);
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-brand text-white rounded-lg text-xs font-bold"
        >
          Copy to Clipboard
        </button>
      </div>

      <Section title="3.1 — Outward Supplies (Output Tax)">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px]">
            <thead>
              <tr className="text-xs font-bold text-gray-400 uppercase border-b border-gray-200">
                <th className="py-2 px-3 text-left">Description</th>
                <th className="py-2 px-3 text-right">CGST</th>
                <th className="py-2 px-3 text-right">SGST</th>
                <th className="py-2 px-3 text-right">IGST</th>
                <th className="py-2 px-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              <Row
                label={`Taxable Value: ₹${output.taxableValue.toLocaleString('en-IN')}`}
                cgst={output.cgst}
                sgst={output.sgst}
                igst={output.igst}
                total={output.total}
              />
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="3.1(d) — Inward Supplies Liable to Reverse Charge">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px]">
            <thead>
              <tr className="text-xs font-bold text-gray-400 uppercase border-b border-gray-200">
                <th className="py-2 px-3 text-left">Description</th>
                <th className="py-2 px-3 text-right">CGST</th>
                <th className="py-2 px-3 text-right">SGST</th>
                <th className="py-2 px-3 text-right">IGST</th>
                <th className="py-2 px-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              <Row
                label={`Taxable Value: ₹${reverseCharge.taxableValue.toLocaleString('en-IN')}`}
                cgst={reverseCharge.cgst}
                sgst={reverseCharge.sgst}
                igst={reverseCharge.igst}
                total={reverseCharge.total}
              />
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="4 — Input Tax Credit (ITC)">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px]">
            <thead>
              <tr className="text-xs font-bold text-gray-400 uppercase border-b border-gray-200">
                <th className="py-2 px-3 text-left">Source</th>
                <th className="py-2 px-3 text-right">CGST</th>
                <th className="py-2 px-3 text-right">SGST</th>
                <th className="py-2 px-3 text-right">IGST</th>
                <th className="py-2 px-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              <Row
                label="From Purchases"
                cgst={Math.round((itc.fromPurchases / 2) * 100) / 100}
                sgst={Math.round((itc.fromPurchases / 2) * 100) / 100}
                igst={0}
                total={itc.fromPurchases}
              />
              <Row
                label="From Reverse Charge"
                cgst={Math.round((fromRcm / 2) * 100) / 100}
                sgst={Math.round((fromRcm / 2) * 100) / 100}
                igst={0}
                total={fromRcm}
              />
              <Row
                label="From Expenses (eligible)"
                cgst={Math.round((itc.fromExpenses / 2) * 100) / 100}
                sgst={Math.round((itc.fromExpenses / 2) * 100) / 100}
                igst={0}
                total={itc.fromExpenses}
              />
              <Row label="Total ITC" cgst={itc.cgst} sgst={itc.sgst} igst={itc.igst} total={itc.total} bold />
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="6.1 — Net Tax Payable">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px]">
            <thead>
              <tr className="text-xs font-bold text-gray-400 uppercase border-b border-gray-200">
                <th className="py-2 px-3 text-left">Head</th>
                <th className="py-2 px-3 text-right">CGST</th>
                <th className="py-2 px-3 text-right">SGST</th>
                <th className="py-2 px-3 text-right">IGST</th>
                <th className="py-2 px-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              <Row
                label="Output Tax (outward + RCM)"
                cgst={output.cgst + reverseCharge.cgst}
                sgst={output.sgst + reverseCharge.sgst}
                igst={output.igst + reverseCharge.igst}
                total={output.total + reverseCharge.total}
              />
              <Row label="Less: ITC" cgst={itc.cgst} sgst={itc.sgst} igst={itc.igst} total={itc.total} />
              <Row label="Net Payable" cgst={net.cgst} sgst={net.sgst} igst={net.igst} total={net.total} bold />
            </tbody>
          </table>
        </div>
        <p className="text-xs text-gray-400 mt-3">
          * Reverse charge increases liability and ITC equally when claimable. Verify with CA before filing.
        </p>
      </Section>
    </div>
  );
}

// ITC Ledger — period-wise Input Tax Credit register
function ItcLedgerView({ data, onRefresh }: { data: Record<string, unknown>; onRefresh: () => void }) {
  const { toast } = useToast();
  const fy = Number(data.fy);
  const ledger = (data.ledger ?? []) as {
    period: string;
    month: number;
    year: number;
    purchaseItc: number;
    rcmItc: number;
    debitNoteItc: number;
    available: number;
    claimed: number;
    reversed: number;
    reversalReason: string | null;
    net: number;
    balance: number;
    status: string;
    notes: string | null;
  }[];
  const [editPeriod, setEditPeriod] = useState<string | null>(null);
  const [editClaimed, setEditClaimed] = useState('');
  const [editReversed, setEditReversed] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editStatus, setEditStatus] = useState('draft');
  const [saving, setSaving] = useState(false);

  const monthName = (m: number) => new Date(2000, m - 1).toLocaleString('en-IN', { month: 'short' });

  const openEdit = (row: (typeof ledger)[0]) => {
    setEditPeriod(row.period);
    setEditClaimed(String(row.claimed || ''));
    setEditReversed(String(row.reversed || ''));
    setEditReason(row.reversalReason || '');
    setEditStatus(row.status);
  };

  const saveEdit = async () => {
    if (!editPeriod) return;
    setSaving(true);
    try {
      await fetchApi(`/itc/claims/${editPeriod}`, {
        method: 'PUT',
        body: JSON.stringify({
          claimedAmount: Number(editClaimed) || 0,
          reversalAmount: Number(editReversed) || 0,
          reversalReason: editReason || null,
          status: editStatus,
        }),
      });
      setEditPeriod(null);
      onRefresh();
    } catch {
      toast('Failed to save', 'error');
    } finally {
      setSaving(false);
    }
  };

  const totalAvailable = ledger.reduce((s, r) => s + r.available, 0);
  const totalClaimed = ledger.reduce((s, r) => s + r.claimed, 0);
  const totalReversed = ledger.reduce((s, r) => s + r.reversed, 0);

  const statusBadge = (s: string) => {
    const colors: Record<string, string> = {
      filed: 'bg-blue-100 text-blue-700',
      confirmed: 'bg-emerald-100 text-emerald-700',
      draft: 'bg-gray-100 text-gray-500',
    };
    return (
      <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-bold uppercase', colors[s] || colors.draft)}>
        {s}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <div className="bg-brand/10 rounded-xl px-4 py-3">
        <p className="text-sm font-bold text-brand">
          ITC Ledger — FY {fy}-{String(fy + 1).slice(2)}
        </p>
        <p className="text-xs text-gray-600">
          Input Tax Credit register computed from purchases, RCM, and debit notes. Mark claims after filing GSTR-3B.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Total Available', value: totalAvailable, color: 'text-emerald-600' },
          { label: 'Total Claimed', value: totalClaimed, color: 'text-blue-600' },
          { label: 'Total Reversed', value: totalReversed, color: 'text-rose-600' },
        ].map(c => (
          <div key={c.label} className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 text-center">
            <p className="text-xs text-gray-400 font-bold uppercase">{c.label}</p>
            <p className={cn('text-xl font-bold font-mono mt-1', c.color)}>{fmtCurrency(c.value)}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px]">
            <thead>
              <tr className="text-[10px] font-bold text-gray-400 uppercase border-b border-gray-200 bg-gray-50">
                <th className="py-2 px-3 text-left">Period</th>
                <th className="py-2 px-3 text-right">Purchase ITC</th>
                <th className="py-2 px-3 text-right">RCM ITC</th>
                <th className="py-2 px-3 text-right">DN Adj</th>
                <th className="py-2 px-3 text-right">Available</th>
                <th className="py-2 px-3 text-right">Reversed</th>
                <th className="py-2 px-3 text-right">Net</th>
                <th className="py-2 px-3 text-right">Claimed</th>
                <th className="py-2 px-3 text-right">Balance</th>
                <th className="py-2 px-3 text-center">Status</th>
                <th className="py-2 px-3 text-center w-16"></th>
              </tr>
            </thead>
            <tbody>
              {ledger.map(row => (
                <tr key={row.period} className="border-b border-gray-50 hover:bg-gray-50/50">
                  <td className="py-2.5 px-3 text-sm font-medium">
                    {monthName(row.month)} {row.year}
                  </td>
                  <td className="py-2.5 px-3 text-sm text-right font-mono">{fmtCurrency(row.purchaseItc)}</td>
                  <td className="py-2.5 px-3 text-sm text-right font-mono">{fmtCurrency(row.rcmItc)}</td>
                  <td className="py-2.5 px-3 text-sm text-right font-mono">{fmtCurrency(row.debitNoteItc)}</td>
                  <td className="py-2.5 px-3 text-sm text-right font-mono font-semibold text-emerald-600">
                    {fmtCurrency(row.available)}
                  </td>
                  <td className="py-2.5 px-3 text-sm text-right font-mono text-rose-500">
                    {row.reversed ? fmtCurrency(row.reversed) : '-'}
                  </td>
                  <td className="py-2.5 px-3 text-sm text-right font-mono">{fmtCurrency(row.net)}</td>
                  <td className="py-2.5 px-3 text-sm text-right font-mono text-blue-600">
                    {row.claimed ? fmtCurrency(row.claimed) : '-'}
                  </td>
                  <td className="py-2.5 px-3 text-sm text-right font-mono font-bold">{fmtCurrency(row.balance)}</td>
                  <td className="py-2.5 px-3 text-center">{statusBadge(row.status)}</td>
                  <td className="py-2.5 px-3 text-center">
                    <button
                      type="button"
                      onClick={() => openEdit(row)}
                      className="text-xs text-brand font-bold hover:underline"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-gray-300 font-bold bg-gray-50">
                <td className="py-2.5 px-3 text-sm">Total</td>
                <td className="py-2.5 px-3 text-sm text-right font-mono">
                  {fmtCurrency(ledger.reduce((s, r) => s + r.purchaseItc, 0))}
                </td>
                <td className="py-2.5 px-3 text-sm text-right font-mono">
                  {fmtCurrency(ledger.reduce((s, r) => s + r.rcmItc, 0))}
                </td>
                <td className="py-2.5 px-3 text-sm text-right font-mono">
                  {fmtCurrency(ledger.reduce((s, r) => s + r.debitNoteItc, 0))}
                </td>
                <td className="py-2.5 px-3 text-sm text-right font-mono text-emerald-600">
                  {fmtCurrency(totalAvailable)}
                </td>
                <td className="py-2.5 px-3 text-sm text-right font-mono text-rose-500">{fmtCurrency(totalReversed)}</td>
                <td className="py-2.5 px-3 text-sm text-right font-mono">
                  {fmtCurrency(totalAvailable - totalReversed)}
                </td>
                <td className="py-2.5 px-3 text-sm text-right font-mono text-blue-600">{fmtCurrency(totalClaimed)}</td>
                <td className="py-2.5 px-3 text-sm text-right font-mono font-bold">
                  {fmtCurrency(ledger[ledger.length - 1]?.balance ?? 0)}
                </td>
                <td colSpan={2}></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {editPeriod && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setEditPeriod(null)} aria-hidden="true" />
          <div className="relative bg-white w-full max-w-sm rounded-2xl shadow-xl p-5 space-y-4">
            <h3 className="text-lg font-bold">
              ITC Claim — {monthName(Number(editPeriod.slice(0, 2)))} {editPeriod.slice(2)}
            </h3>
            <div>
              <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Claimed Amount</label>
              <input
                type="number"
                value={editClaimed}
                onChange={e => setEditClaimed(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg"
                placeholder="Amount claimed in GSTR-3B"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Reversal Amount</label>
              <input
                type="number"
                value={editReversed}
                onChange={e => setEditReversed(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg"
                placeholder="ITC reversed (blocked/ineligible)"
              />
            </div>
            {Number(editReversed) > 0 && (
              <div>
                <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Reversal Reason</label>
                <input
                  value={editReason}
                  onChange={e => setEditReason(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg"
                  placeholder="e.g. Sec 17(5) blocked credit"
                />
              </div>
            )}
            <div>
              <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Filing Status</label>
              <select
                value={editStatus}
                onChange={e => setEditStatus(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg"
              >
                <option value="draft">Draft</option>
                <option value="filed">Filed</option>
                <option value="confirmed">Confirmed</option>
              </select>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditPeriod(null)}
                className="flex-1 py-2 border rounded-lg font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveEdit}
                disabled={saving}
                className="flex-1 py-2 bg-brand text-white rounded-lg font-bold disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
