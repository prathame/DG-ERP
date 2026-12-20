import type React from 'react';
import type { LucideIcon } from 'lucide-react';
import type { PeriodPresetChip } from '../../src/components/ui';
import type { ReportingPeriodPreset } from '../../src/lib/reportingPeriod';

export type AccountTile = {
  key: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
};

export type AccountsPanelProps = {
  title: string;
  subtitle: string;
  accountTabs: AccountTile[];
  reportTabs: AccountTile[];
  tab: string;
  onSelectTab: (key: string) => void;
  from: string;
  to: string;
  onFrom: (v: string) => void;
  onTo: (v: string) => void;
  periodPresets?: PeriodPresetChip[];
  activePeriodPreset?: string | null;
  onPeriodPreset?: (id: ReportingPeriodPreset) => void;
  fyStartYear?: number | null;
  onFyYear?: (startYear: number) => void;
  fyLabel?: string;
  showDateRange: boolean;
  ledgerFilter?: string;
  onLedgerFilter?: (v: string) => void;
  gstMonth?: number;
  gstYear?: number;
  onGstMonth?: (v: number) => void;
  onGstYear?: (v: number) => void;
  loading: boolean;
  onGenerate: () => void;
  onExport?: () => void;
  canExport?: boolean;
  gstr1Slot?: React.ReactNode;
  children: React.ReactNode;
  showEmpty: boolean;
  /** Self-contained panels (ledgers/vouchers/day book) — no Generate bar. */
  hideToolbar?: boolean;
  onHelp?: () => void;
};
