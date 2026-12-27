import type React from 'react';
import type { Tab } from '../../src/types';
import type { GlobalSearchNavigate } from '../../src/lib/globalSearch';

/** Display contract for analytics layouts; AnalyticsView owns fetching, periods and money rules. */
export type AnalyticsMoneyTile = {
  id: string;
  label: string;
  value: number;
  accent: 'brand' | 'blue' | 'green' | 'rose' | 'amber';
  hint?: string;
  info?: string;
};

export type AnalyticsActivity = { type: string; id: string; label: string; amount: number; date: string };

export type AnalyticsOutstandingParty = { vendorId: string; vendorName: string; balance: number };

export type AnalyticsDashboardProps = {
  range: string;
  rangePresets: { id: string; label: string }[];
  onRange: (id: string) => void;
  customSlot?: React.ReactNode;
  moneyTiles: AnalyticsMoneyTile[];
  moneyLoading: boolean;
  activity: AnalyticsActivity[];
  relativeTime: (dateStr: string) => string;
  activityLabel: (type: string) => string;
  vendors: AnalyticsOutstandingParty[];
  outstandingLabel: string;
  onOpenOutstandingParty: (party: AnalyticsOutstandingParty) => void;
  onOpenActivity: (activity: AnalyticsActivity) => void;
  payroll: {
    grandTotal: number;
    advanceOutstanding: number;
    byStaff: { name: string; total: number; payments: number }[];
  } | null;
  counts: {
    customerMaster: number;
    vendorMaster: number;
    itemMaster: number;
    bankMaster: number;
  } | null;
  setActiveTab: (tab: Tab) => void;
  /** Masters / Inventory deep-links (same App path as ⌘K). */
  onNavigateEntity: (nav: GlobalSearchNavigate) => void;
  revenueHighlight: number;
  payrollPeriodLabel?: string;
  vendorsLabel?: string;
  hideCustomerMaster?: boolean;
};

/** Signed amounts are shown as magnitudes; tile hints carry credit/outflow meaning. */
export const formatAnalyticsMoney = (n: number) => '₹' + Math.abs(n).toLocaleString('en-IN');

export const isOutflowActivity = (a: AnalyticsActivity) => a.type === 'expense' || a.amount < 0;
