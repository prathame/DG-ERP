import type { SupplierHistoryProps } from '../../../../packages/design/purchases';
import { SupplierHistoryContent } from '../../../../src/features/purchases/components/SupplierHistoryContent';
import { WebRecordDirectory } from '../masters/WebRecordDirectory';
export function WebSupplierHistory(p: SupplierHistoryProps) {
  return <SupplierHistoryContent {...p} Directory={WebRecordDirectory} />;
}
