import type { SupplierHistoryProps } from '../../../../../packages/design/purchases';
import { SupplierHistoryContent } from '../../../../../src/features/purchases/components/SupplierHistoryContent';
import { MobileRecordDirectory } from '../masters/MobileRecordDirectory';
export function MobileSupplierHistory(p: SupplierHistoryProps) {
  return <SupplierHistoryContent {...p} Directory={MobileRecordDirectory} />;
}
