import type { PurchaseWorkspaceProps } from '../../../../packages/design/purchases';
import { PurchaseWorkspaceContent } from '../../../../src/features/purchases/components/PurchaseWorkspaceContent';
import { WebRecordDirectory } from '../masters/WebRecordDirectory';
export function WebPurchasesModule(p: PurchaseWorkspaceProps) {
  return <PurchaseWorkspaceContent {...p} Directory={WebRecordDirectory} />;
}
