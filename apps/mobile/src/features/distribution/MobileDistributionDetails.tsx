import type {
  VendorSummaryProps,
  BatchDetailProps,
  ProductBarcodeProps,
} from '../../../../../packages/design/distributionDetails';
import {
  VendorSummaryContent,
  BatchDetailContent,
  ProductBarcodesContent,
} from '../../../../../src/features/distribution/components/DistributionDetailContent';
import { MobileRecordDirectory } from '../masters/MobileRecordDirectory';
export function MobileVendorSummary(p: VendorSummaryProps) {
  return <VendorSummaryContent {...p} Directory={MobileRecordDirectory} />;
}
export function MobileBatchDetail(p: BatchDetailProps) {
  return <BatchDetailContent {...p} Directory={MobileRecordDirectory} />;
}
export function MobileProductBarcodes(p: ProductBarcodeProps) {
  return <ProductBarcodesContent {...p} Directory={MobileRecordDirectory} />;
}
