import type { PurchaseWorkspaceProps } from '../../../../../packages/design/purchases';
import { PurchaseWorkspaceContent } from '../../../../../src/features/purchases/components/PurchaseWorkspaceContent';
import { MobileRecordDirectory } from '../masters/MobileRecordDirectory';
export function MobilePurchasesModule(p: PurchaseWorkspaceProps) {
  return <PurchaseWorkspaceContent {...p} Directory={MobileRecordDirectory} />;
}
