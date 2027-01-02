import { MobileHomeCashFlow } from '../../../apps/mobile/src/features/home/MobileHomeCashFlow';

export function CashbookHomeAdapter({ setActiveTab }: { user?: unknown; setActiveTab: (t: string) => void }) {
  return (
    <MobileHomeCashFlow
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
