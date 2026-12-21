import type { ChangeEvent } from 'react';

export type PurchaseExpense = {
  id: string;
  category: string;
  description?: string;
  amount: number;
  expenseDate: string;
  paymentMethod: string;
  notes?: string;
  source?: 'ops' | 'books';
};

export type SupplierSummary = {
  id: string;
  name: string;
  address?: string;
  totalPurchased: number;
  totalPaid: number;
  balance: number;
  batchCount: number;
  lastOrderDate?: string | null;
};

type PaymentFilter = 'all' | 'unpaid' | 'paid';

export type PurchaseWorkspaceProps = {
  section: 'purchases' | 'expenses';
  onSectionChange: (s: 'purchases' | 'expenses') => void;
  expenseCount: number;
  expenses: PurchaseExpense[];
  canEdit: boolean;
  onAddExpense: () => void;
  onDeleteExpense: (id: string) => void;
  paymentFilter: PaymentFilter;
  onPaymentFilter: (f: PaymentFilter) => void;
  searchText: string;
  onSearchText: (v: string) => void;
  suppliers: SupplierSummary[];
  onSelectSupplier: (id: string) => void;
  onAddSupplier: () => void;
  onImportSupplierCsv?: () => void;
  onEditSupplier: (s: SupplierSummary) => void;
  onDeleteSupplier: (s: SupplierSummary) => void;
  onNewPurchase: () => void;
  onCsvImport?: (e: ChangeEvent<HTMLInputElement>) => void;
  onBillScan?: (e: ChangeEvent<HTMLInputElement>) => void;
  scanningBill?: boolean;
  /** When Books desk has imported/voucher data — explain Expenses vs Accounts. */
  showBooksExpensesHint?: boolean;
  onOpenProfitLoss?: () => void;
  onOpenCashBook?: () => void;
};

export type SupplierPurchaseBatch = {
  batchId: string;
  purchaseDate: string;
  productNames: string[];
  total: number;
  billValue: number;
  amountPaid: number;
  balanceRemaining: number;
  isRcm?: boolean;
  invoiceNumber?: string | null;
};
export type SupplierHistoryProps = {
  name: string;
  phone?: string;
  address?: string;
  gstNumber?: string | null;
  batches: SupplierPurchaseBatch[];
  onBack: () => void;
  onSelectBatch: (id: string) => void;
  onEdit?: () => void;
  onDelete?: () => void;
};
