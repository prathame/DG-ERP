export type VerificationResult = {
  found: boolean;
  barcode: string;
  currentStatus: string;
  features: {
    warranty: boolean;
    replacement: boolean;
    rewards: boolean;
    vendorPortal: boolean;
    barcodeSystem: boolean;
  };
  product: {
    name: string;
    price: number;
    description?: string;
    hsnCode?: string;
    gstRate?: number;
    warrantyMonths?: number;
    warrantyApplicable?: boolean;
  };
  timeline: { addedToInventory?: string; distributed?: string; sold?: string };
  distribution?: {
    date: string;
    status: string;
    discountPercent?: number;
    netPrice?: number;
    gstApplied?: boolean;
    billedPrice?: number;
    vendorName?: string;
    vendorPhone?: string;
    contactPerson?: string;
  };
  sale?: {
    date: string;
    salePrice?: number;
    soldByVendor?: string;
    customerName?: string;
    customerPhone?: string;
    customerEmail?: string;
    rewardPointsEarned?: number;
  };
  warranty?: { status: string; activationDate: string; expiryDate: string };
  replacements?: { oldBarcode: string; newBarcode: string; reason?: string; status: string; date: string }[];
};

export type VerificationSearchResults = {
  products: { id: string; name: string; price: number; stock: number }[];
  customers: { id: string; name: string; phone: string; email: string }[];
  vendors: { id: string; name: string; contact: string; phone: string }[];
  barcodes: { barcode: string; productName: string; productId: string; status: string }[];
  challans?: { batchId: string; vendorName: string; date: string; units: number }[];
  staff?: { name: string; totalPaid: number; payments: number; lastPayment: string }[];
};

export type VerificationPartyDetail = {
  vendor?: { name: string; phone?: string; email?: string; address?: string };
  totalDistributedValue: number;
  totalPaid: number;
  balance: number;
  payments?: { id: string; amount: number; paymentDate: string; paymentMethod: string }[];
  distributions?: { date: string; productName: string; quantity: number; total: number }[];
};

export type VerificationStaffDetail = {
  name: string;
  payments: {
    id: string;
    amount: number;
    paymentDate: string;
    paymentType: string;
    paymentMethod: string;
    notes?: string;
  }[];
};

export type VerificationPanelProps = {
  partyPlural: string;
  partySingular: string;
  distributionLabel: string;
  query: string;
  onQueryChange: (v: string) => void;
  loading: boolean;
  showScan: boolean;
  onScan: () => void;
  searchResults: VerificationSearchResults | null;
  result: VerificationResult | null;
  notFound: boolean;
  partyDetail: VerificationPartyDetail | null;
  staffDetail: VerificationStaffDetail | null;
  onVerifyBarcode: (code: string) => void;
  onSelectVendor: (id: string) => void;
  onSelectStaff: (name: string) => void;
  onClearParty: () => void;
  onClearStaff: () => void;
  onPrintParty: () => void;
};
