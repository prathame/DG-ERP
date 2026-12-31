import type { ReactNode } from 'react';
export interface HospitalityTicketsLayoutProps {
  toolbar: ReactNode;
  notice: ReactNode;
  lanes: Array<{ id: string; label: string; count: number; content: ReactNode }>;
}

export interface HospitalityServiceLayoutProps {
  controls: ReactNode;
  children: ReactNode;
}
