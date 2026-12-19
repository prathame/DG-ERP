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
