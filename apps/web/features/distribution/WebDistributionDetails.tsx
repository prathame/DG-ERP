import type {
  VendorSummaryProps,
  BatchDetailProps,
  ProductBarcodeProps,
} from '../../../../packages/design/distributionDetails';
import {
  VendorSummaryContent,
  BatchDetailContent,
  ProductBarcodesContent,
} from '../../../../src/features/distribution/components/DistributionDetailContent';
import { WebRecordDirectory } from '../masters/WebRecordDirectory';
export function WebVendorSummary(p: VendorSummaryProps) {
  return <VendorSummaryContent {...p} Directory={WebRecordDirectory} />;
}
export function WebBatchDetail(p: BatchDetailProps) {
  return <BatchDetailContent {...p} Directory={WebRecordDirectory} />;
}
export function WebProductBarcodes(p: ProductBarcodeProps) {
  return <ProductBarcodesContent {...p} Directory={WebRecordDirectory} />;
}
