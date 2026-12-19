import type { Product } from '../contracts';

export type StockFilter = 'all' | 'low' | 'out';

export type SortKey = 'name' | 'price' | 'stock';

export type InventoryPanelProps = {
  title: string;
  products: Product[];
  loading: boolean;
  canEdit: boolean;
  inventoryTrackingEnabled: boolean;
  barcodeSystemEnabled?: boolean;
  metalMode: boolean;
  barcodeSearch: string;
  onBarcodeSearch: (v: string) => void;
  stockFilter: StockFilter;
  onStockFilter: (f: StockFilter) => void;
  sortBy: SortKey;
  sortOrder: 'asc' | 'desc';
  onToggleSort: (field: SortKey) => void;
  colVisible: Set<string>;
  colToggle: (key: string) => void;
  colShow: (key: string) => boolean;
  invCols: { key: string; label: string; default?: boolean }[];
  onExport: () => void;
  onDeleteAll: () => void;
  onImportCsv: () => void;
  onMetalIntake: () => void;
  onAddProduct: () => void;
  onBarcodeDetails: (p: Product) => void;
  onAddStock: (p: Product) => void;
  onEdit: (p: Product) => void;
  onDelete: (p: Product) => void;
  onToggleGst: (p: Product) => void;
};

export function skuLabel(p: Product): string | null {
  if (p.barcodeRange?.first) {
    if (p.barcodeRange.last && p.barcodeRange.last !== p.barcodeRange.first) {
      return `${p.barcodeRange.first} – ${p.barcodeRange.last}`;
    }
    return p.barcodeRange.first;
  }
  if (p.barcode) return p.barcode;
  return null;
}

export function remainingOf(p: Product): number {
  return p.remainingInventory ?? p.stock ?? 0;
}

export function totalOf(p: Product): number {
  return p.totalInventory ?? p.stock ?? 0;
}

export function pricePair(p: Product): { primary: number; secondary: number; secondaryLabel: string } {
  const rate = (p.gstRate ?? 18) / 100;
  if (p.priceIncludesGst) {
    const excl = rate > 0 ? p.price / (1 + rate) : p.price;
    return { primary: p.price, secondary: excl, secondaryLabel: 'Excl. GST' };
  }
  const incl = p.price * (1 + rate);
  return { primary: p.price, secondary: incl, secondaryLabel: 'Incl. GST' };
}

export function stockStatus(remaining: number): 'ok' | 'low' | 'out' {
  if (remaining <= 0) return 'out';
  if (remaining < 10) return 'low';
  return 'ok';
}
