import type { ReactNode } from 'react';
/** Presentation slots; queue ordering, permissions and mutations belong to the controller. */
export interface HospitalityQueueLayoutProps {
  summary: ReactNode;
  intake: ReactNode;
  toolbar: ReactNode;
  notice: ReactNode;
  called: ReactNode;
  waiting: ReactNode;
  calledCount: number;
  waitingCount: number;
}
