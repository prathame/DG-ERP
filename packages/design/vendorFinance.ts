import type { CompanyReminderSettings } from '../../src/lib/paymentReminders';
export type VendorSummaryRow = {
  vendorId: string;
  vendorName: string;
  vendorPhone: string;
  totalDistributedValue: number;
  totalPaid: number;
  balance: number;
  unitsDistributed: number;
  reminder: { enabled: boolean; days: number; lastSent: string | null };
};

/** Never distributed / no payments / no balance — hide from finance lists (not the same as Settled). */
export function isEmptyVendorFinanceRow(v: Pick<VendorSummaryRow, 'totalDistributedValue' | 'totalPaid' | 'balance'>) {
  return v.totalDistributedValue === 0 && v.totalPaid === 0 && v.balance === 0;
}

export type VendorFinanceDetail = {
  vendor: { id: string; name: string; phone?: string; email?: string; address?: string; contactPerson?: string };
  totalDistributedValue: number;
  totalPaid: number;
  balance: number;
  payments: {
    id: string;
    amount: number;
    paymentDate: string;
    paymentMethod: string;
    referenceNumber?: string;
    notes?: string;
  }[];
  distributions: { date: string; productName: string; unitPrice: number; quantity: number; total: number }[];
  reminder: { enabled: boolean; days: number; lastSent: string | null };
};

export type ReminderDue = {
  vendorId: string;
  vendorName: string;
  vendorPhone: string;
  balance: number;
  lastSent?: string | null;
};

export type VendorFinancePanelProps = {
  isAdmin: boolean;
  isVendor: boolean;
  loading: boolean;
  summaryData: VendorSummaryRow[];
  paymentFilter: 'unpaid' | 'paid';
  onPaymentFilter: (tab: 'unpaid' | 'paid') => void;
  finSearch: string;
  onFinSearch: (v: string) => void;
  totalDistributed: number;
  totalReceived: number;
  totalOutstanding: number;
  selectedVendorId: string | null;
  detail: VendorFinanceDetail | null;
  remindersDue: ReminderDue[];
  reminderSettings: CompanyReminderSettings;
  onSelectVendor: (vendorId: string) => void;
  onClearSelection: () => void;
  onOpenPayment: () => void;
  onPayVendor: (vendorId: string) => void;
  detailLoading?: boolean;
  onSendReminder: (v: ReminderDue) => void;
  onOpenReminderModal: (row: VendorSummaryRow) => void;
  onPrintStatement: () => void;
  onBankFile: (file: File) => void;
  onRemindAll: (() => void) | null;
  remindAllCount: number;
};
