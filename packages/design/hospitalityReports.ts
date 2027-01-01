import type { ReactNode } from 'react';
export interface HospitalityReportLayoutProps {
  title: string;
  description: string;
  controls: ReactNode;
  notice: ReactNode;
  summary: ReactNode;
  children: ReactNode;
}
