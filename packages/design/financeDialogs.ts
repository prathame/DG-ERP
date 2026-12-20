/** Presentation state for finance editors. Persistence and validation remain in the controller. */
export type VendorPaymentForm = {
  amount: string;
  paymentDate: string;
  paymentMethod: string;
  referenceNumber: string;
  notes: string;
  batchId: string;
};
export type VendorPaymentBatch = {
  batchId: string;
  distributionDate: string;
  billValue: number;
  balanceRemaining: number;
  productNames: string[];
};
export type VendorReminderForm = { vendorId: string; vendorName: string; enabled: boolean; days: number };
export type BankStatementPreview = {
  matched: {
    txIdx: number;
    date: string;
    description: string;
    amount: number;
    reference?: string;
    vendorId: string;
    vendorName: string;
    matchedBy: string;
    suggestedBatches: { batchId: string; date: string; balance: number; applyAmount: number }[];
  }[];
  unmatched: { txIdx: number; date: string; description: string; amount: number }[];
  totalAmount: number;
};
