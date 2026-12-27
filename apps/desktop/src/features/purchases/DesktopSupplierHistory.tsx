import type { SupplierHistoryProps } from '../../../../../packages/design/purchases';
import { SupplierHistoryContent } from '../../../../../src/features/purchases/components/SupplierHistoryContent';
import { DesktopRecordDirectory } from '../masters/DesktopRecordDirectory';
export function DesktopSupplierHistory(p: SupplierHistoryProps) {
  return <SupplierHistoryContent {...p} Directory={DesktopRecordDirectory} />;
}
