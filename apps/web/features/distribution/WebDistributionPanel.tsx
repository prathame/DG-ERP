import type { DistributionWorkspaceProps } from '../../../../packages/design/distribution';
import { DistributionWorkspaceContent } from '../../../../src/features/distribution/components/DistributionWorkspaceContent';
import { WebRecordDirectory } from '../masters/WebRecordDirectory';
export function WebDistributionPanel(p: DistributionWorkspaceProps) {
  return <DistributionWorkspaceContent {...p} Directory={WebRecordDirectory} />;
}
