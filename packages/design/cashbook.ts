import type { ReactNode } from 'react';
export interface CashBookLayoutProps {
  actions: ReactNode;
  controls: ReactNode;
  notice: ReactNode;
  summary: ReactNode;
  children: ReactNode;
}
