import type { ReactNode } from 'react';
import type { DistributionBatch } from '../../src/api';
import { deliveryDocKind, deliveryDocLabel, deliveryDocNos } from '../../src/lib/deliveryDocKind';
export type DesktopVendorBatchCard = DistributionBatch;

export type VendorSummaryProps = {
  vendorName: string;
  vendorPhone?: string | null;
  vendorAddress?: string | null;
  stats: {
    distributed: number;
    sold: number;
    replaced?: number;
    damaged?: number;
    availableWithVendor: number;
  } | null;
  outstanding: number;
  batches: DesktopVendorBatchCard[];
  canCreate: boolean;
  onBack: () => void;
  onSelectBatch: (batchId: string) => void;
  onCreate: (() => void) | null;
  remind: {
    show: boolean;
    disabled: boolean;
    title?: string;
    balance: number;
    onClick: () => void;
  } | null;
};

export type DesktopBatchProductRow = {
  productId: string;
  productName: string;
  total: number;
  sold: number;
  replaced: number;
  damaged: number;
  withVendor: number;
};

export type BatchDetailProps = {
  vendorName: string;
  dateLabel: string;
  dispatchStatus: string;
  docNo: string | null;
  docLabel: string | null;
  totalAmount: number;
  balanceDue: number;
  amountPaid: number;
  fullyPaid: boolean;
  halfUnits: number;
  halfSold: number;
  halfBillValue: number;
  halfTotalLabel: string;
  deliveryTotal: number;
  useHalfTabs: boolean;
  deliveryHalf: 'gst' | 'bos';
  batchGstUnits: number;
  batchNonGstUnits: number;
  halfHasLines: boolean;
  products: DesktopBatchProductRow[];
  onBack: () => void;
  onHalfChange: (half: 'gst' | 'bos') => void;
  onSelectProduct: (productId: string) => void;
  /** Edit / Record Payment / ⋮ — preserve existing handlers from parent */
  headerActions: ReactNode;
  /** Mark Dispatched / EWB / E-Invoice toolbar */
  dispatchToolbar: ReactNode | null;
};

export type DesktopBarcodeUnit = {
  id: string;
  barcode: string;
  status: string;
};

export type ProductBarcodeProps = {
  productName: string;
  units: DesktopBarcodeUnit[];
  sold: number;
  withVendor: number;
  replaced: number;
  damaged: number;
  canEdit: boolean;
  onBack: () => void;
  onEdit: (() => void) | null;
};

export function batchDocMeta(batch: DistributionBatch): { docNo: string | null; label: string } {
  const gstUnits = typeof batch.gstUnits === 'number' ? batch.gstUnits : batch.gstApplied ? batch.total : 0;
  const nonGstUnits = typeof batch.nonGstUnits === 'number' ? batch.nonGstUnits : batch.gstApplied ? 0 : batch.total;
  const nos =
    batch.deliverySet?.gstDocNo || batch.deliverySet?.nonGstDocNo
      ? { gstDocNo: batch.deliverySet.gstDocNo, nonGstDocNo: batch.deliverySet.nonGstDocNo }
      : deliveryDocNos(batch.batchId, gstUnits, nonGstUnits);
  const kind = deliveryDocKind(gstUnits, nonGstUnits);
  const label = deliveryDocLabel(kind) || 'Distribution';
  const docNo = nos.gstDocNo || nos.nonGstDocNo;
  return { docNo, label };
}

export function dispatchLabel(status: string): string {
  if (status === 'dispatched') return 'Dispatched';
  if (status === 'delivered') return 'Delivered';
  return 'Pending Dispatch';
}
