import { useEffect, useState, useMemo } from 'react';
import { MobileHomeCashFlow } from '../../../apps/mobile/src/features/home/MobileHomeCashFlow';
import { api } from '../../api';

type Branch = { id: string; name: string };

export function CashbookHomeAdapter({
  user,
  setActiveTab,
}: {
  user?: { branchId?: string | null; visibleBranchIds?: string[] | null; [k: string]: unknown };
  setActiveTab: (t: string) => void;
}) {
  const [branchFilter, setBranchFilter] = useState('');
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchLoading, setBranchLoading] = useState(true);
  const [branchError, setBranchError] = useState('');

  useEffect(() => {
    let active = true;
    setBranchLoading(true);
    setBranchError('');
    api.branches
      .list()
      .then(r => {
        if (active) setBranches(r);
      })
      .catch(e => {
        if (active) setBranchError(e instanceof Error ? e.message : 'Could not load branches');
      })
      .finally(() => {
        if (active) setBranchLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.branchId]);

  const userBranchId = user?.branchId ?? null;
  const visibleBranchIds = user?.visibleBranchIds ?? null;
  const canSwitchBranch = !userBranchId || !!visibleBranchIds?.length;

  const displayBranchLabel = useMemo(() => {
    if (branchFilter) {
      return branches.find(b => b.id === branchFilter)?.name ?? 'Branch';
    }
    if (userBranchId && !visibleBranchIds?.length)
      return branches.find(b => b.id === userBranchId)?.name ?? 'My Branch';
    if (userBranchId && visibleBranchIds?.length) return 'All Branches';
    return 'All Branches';
  }, [branchFilter, branches, userBranchId, visibleBranchIds]);

  return (
    <MobileHomeCashFlow
      branchFilter={branchFilter || undefined}
      branches={branches}
      canSwitchBranch={canSwitchBranch}
      visibleBranchIds={visibleBranchIds}
      userBranchId={userBranchId}
      displayBranchLabel={displayBranchLabel}
      branchLoading={branchLoading}
      branchError={branchError}
      onBranchFilter={setBranchFilter}
      onQuickEntry={(dir: 'in' | 'out') => {
        try {
          sessionStorage.setItem('cashbook_quick_direction', dir);
        } catch {}
        setActiveTab('cashbook');
      }}
      onViewAll={() => setActiveTab('cashbook')}
    />
  );
}

export default CashbookHomeAdapter;
