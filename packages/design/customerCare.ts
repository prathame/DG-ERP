import type { ReactNode } from 'react';

/** Presentation slots only; balances, permissions and mutations remain in feature controllers. */
export interface CustomerCareLayoutProps {
  title: string;
  description: string;
  summary: ReactNode;
  controls: ReactNode;
  children: ReactNode;
}
