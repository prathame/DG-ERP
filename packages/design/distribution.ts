export type DistributionParty = {
  vendorId: string;
  vendorName: string;
  distributed: number;
  sold: number;
  replaced: number;
  damaged: number;
  availableWithVendor: number;
  billAmount: number;
  paidAmount: number;
  balance: number;
};

export type DistributionChallan = {
  batchId: string;
  vendorId: string;
  vendorName: string;
  distributionDate: string;
  docNo: string;
  productNames: string[];
  billValue: number;
  amountPaid: number;
  balanceRemaining: number;
};

type DistListMode = 'parties' | 'challans';

export type DistributionWorkspaceProps = {
  title: string;
  subtitle: string;
  isDirectSell: boolean;
  paymentFilter: 'unpaid' | 'paid';
  onPaymentFilter: (tab: 'unpaid' | 'paid') => void;
  search: string;
  onSearch: (v: string) => void;
  canExport: boolean;
  onExportCsv: () => void;
  canCreate: boolean;
  onCreate: () => void;
  createLabel: string;
  remindAllCount: number;
  onRemindAll: (() => void) | null;
  loading: boolean;
  loadError: string | null;
  onRetry: () => void;
  vendors: DistributionParty[];
  onSelectVendor: (vendorId: string) => void;
  listMode: DistListMode;
  onListMode: (mode: DistListMode) => void;
  challans: DistributionChallan[];
  onSelectChallan: (row: DistributionChallan) => void;
  onPrintChallan: (row: DistributionChallan) => void;
  canPrint: boolean;
};
