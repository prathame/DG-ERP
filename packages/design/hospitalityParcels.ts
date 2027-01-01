import type { ReactNode } from 'react';
export interface HospitalityParcelsLayoutProps {
  list: ReactNode;
  detail: ReactNode;
  active: boolean;
  busy: boolean;
  onBack: () => void;
}
