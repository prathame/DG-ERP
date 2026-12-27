import type { DistributionWorkspaceProps } from '../../../../../packages/design/distribution';
import { DistributionWorkspaceContent } from '../../../../../src/features/distribution/components/DistributionWorkspaceContent';
import { MobileRecordDirectory } from '../masters/MobileRecordDirectory';
export function MobileDistributionPanel(p: DistributionWorkspaceProps) {
  return <DistributionWorkspaceContent {...p} Directory={MobileRecordDirectory} />;
}
