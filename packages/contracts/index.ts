export type Tab =
  | 'dashboard'
  | 'masters'
  | 'warranty'
  | 'rewards'
  | 'replacements'
  | 'inventory'
  | 'purchases'
  | 'sales'
  | 'distribution'
  | 'quotations'
  | 'orders'
  | 'invoices'
  | 'finance'
  | 'accounts'
  | 'analytics'
  | 'payroll'
  | 'verification'
  | 'settings'
  | 'hosp_floor'
  | 'hosp_waiter'
  | 'hosp_kitchen'
  | 'hosp_queue'
  | 'hosp_menu'
  | 'hosp_parcels'
  | 'hosp_members'
  | 'books'
  | 'book_ledgers'
  | 'book_vouchers'
  | 'book_products'
  | 'book_import'
  | 'job_work'
  | 'cashbook';

export interface Product {
  id: string;
  name: string;
  barcode?: string | null;
  description?: string | null;
  rewardPointsValue?: number;
  manufacturingDate?: string | null;
  batchNumber?: string | null;
  expiryDate?: string | null;
  status?: 'Active' | 'Sold' | 'Returned';
  warrantyMonths: number;
  price: number;
  /** What the shop pays the supplier. 0 if not bought yet. */
  costPrice?: number;
  hsnCode?: string | null;
  gstRate?: number;
  stock: number;
  totalInventory?: number;
  remainingInventory?: number;
  soldCount?: number;
  withVendors?: number;
  warrantyApplicable?: boolean;
  barcodeRange?: { first: string; last: string } | null;
  packSize?: number;
  packName?: string;
  barcodeUnitType?: 'box' | 'piece';
  priceIncludesGst?: boolean;
  /** Optional product photo (data URL) for inventory tiles. */
  imageBase64?: string | null;
}

export interface Warranty {
  id: string;
  productId: string;
  productName?: string | null;
  barcode?: string;
  replacedBarcode?: string | null;
  customerName: string;
  customerPhone: string;
  activationDate: string;
  expiryDate: string;
  status: 'Active' | 'Expired' | 'Under Claim';
}

export interface RewardPoint {
  id: string;
  userId: string;
  points: number;
  type: 'Earned' | 'Redeemed';
  description: string;
  date: string;
}

export interface Customer {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  vendorId?: string | null;
  creditLimit?: number | null;
  creditPeriodDays?: number | null;
}

export interface Vendor {
  id: string;
  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  address?: string;
  gstNumber?: string | null;
  totalSales?: number;
  totalRewardPoints?: number;
  creditLimit?: number | null;
  creditPeriodDays?: number | null;
}

export interface Bank {
  id: string;
  name: string;
  accountNumber?: string;
  bankName?: string;
  branch?: string;
  ifscCode?: string;
}

export interface SuperAdminUser {
  id: string;
  email: string;
  name: string;
  role: 'super_admin';
}

export interface Tenant {
  id: string;
  companyName: string;
  slug: string;
  adminEmail: string;
  adminName: string;
  phone?: string;
  status: string;
  planName?: string;
  planId?: string;
  userCount?: number;
  productCount?: number;
  vendorCount?: number;
  saleCount?: number;
  revenue?: number;
  createdAt?: string;
}

export interface Plan {
  id: string;
  name: string;
  maxProducts: number;
  maxVendors: number;
  maxUsers: number;
  maxBarcodes: number;
  features: Record<string, boolean>;
  priceMonthly: number;
  priceYearly: number;
  isActive: boolean;
  tenantCount?: number;
}

export type InvoiceTemplateStyle = 'modern' | 'classic' | 'minimal';

export interface BillSettings {
  logoBase64: string | null;
  /** Full-page letterhead / watermark image for print, PDF, and preview. */
  backgroundBase64: string | null;
  primaryColor: string;
  tagline: string | null;
  invoicePrefix: string | null;
  challanPrefix: string | null;
  bankAccountName: string | null;
  bankAccountNumber: string | null;
  bankName: string | null;
  bankBranch: string | null;
  bankIfsc: string | null;
  bankUpiId: string | null;
  /** Cached PNG data URL for UPI QR — regenerated when UPI ID / account name changes. */
  bankUpiQrBase64?: string | null;
  termsAndConditions: string | null;
  signatoryName: string | null;
  signatoryDesignation: string | null;
  signatureBase64: string | null;
  showRewards: boolean;
  showBarcode: boolean;
  showWarranty: boolean;
  /**
   * GST on new invoices (GST %, tax columns, HSN/SAC, Tax Invoice title).
   * Replaces the old HSN-only toggle — HSN is shown only when GST is on.
   */
  showGst: boolean;
  /** @deprecated Alias of showGst (same stored value). */
  showHsnSac: boolean;
  footerText: string;
  /** Invoice / tax-invoice PDF layout style */
  invoiceTemplateStyle: InvoiceTemplateStyle;
  /**
   * Hotel/restaurant thermal guest bill: charge GST at all (CGST/SGST). Default false —
   * many small restaurants want simple bills; owner enables when ready.
   */
  hospChargeGst?: boolean;
  /**
   * When hospChargeGst is on: menu prices include GST (break out) vs exclude (add on).
   * Default true (tax-inclusive) for India restaurants.
   */
  hospPricesIncludeGst?: boolean;
  /** FSSAI license number printed on hospitality guest bills when set. */
  fssaiLicense?: string | null;
  /**
   * Sale units for invoices/quotations (Piece, Kg, Meter, …).
   * Configured once in Bill Settings; picked per line on bills.
   */
  billUnits?: string[];
  /** WhatsApp message template for invoice sends. Supports {customerName} {invoiceNumber} {amount} {balance} {date} {businessName} */
  whatsappInvoiceTemplate?: string | null;
}
