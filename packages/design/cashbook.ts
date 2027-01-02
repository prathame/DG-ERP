import type { FormEvent, ReactNode } from 'react';

export type CashBookBranch = { id: string; name: string };
export type CashBookEntry = {
  id: string;
  category: string;
  description?: string | null;
  amount: number;
  expenseDate: string;
  paymentMethod: string;
  referenceNumber?: string | null;
  notes?: string | null;
  direction?: 'in' | 'out';
  branchId?: string | null;
  createdByName?: string | null;
};
export type CashBookSummary = {
  moneyIn: number;
  moneyOut: number;
  byBranch: { branchId: string | null; moneyIn: number; moneyOut: number }[];
};
export type CashBookFormState = {
  direction: 'in' | 'out';
  category: string;
  amount: string;
  expenseDate: string;
  paymentMethod: string;
  description: string;
};

export interface CashBookLayoutProps {
  actions: ReactNode;
  controls: ReactNode;
  notice: ReactNode;
  summary: ReactNode;
  children: ReactNode;
  /** Rich data for mobile redesign — when present, mobile layout renders natively */
  mobileData?: {
    branches: CashBookBranch[];
    branchFilter: string;
    onBranchFilter: (id: string) => void;
    branchLoading: boolean;
    branchError: string;
    onRetryBranches: () => void;
    from: string;
    to: string;
    onFrom: (v: string) => void;
    onTo: (v: string) => void;
    validRange: boolean;
    rangeError: string;
    entries: CashBookEntry[] | null;
    summary: CashBookSummary | null;
    loading: boolean;
    loadError: string;
    busy: boolean;
    canWrite: boolean;
    userBranchId: string | null;
    visibleBranchIds?: string[] | null;
    branchName: (id?: string | null) => string;
    onRefresh: () => void;
    onToday: () => void;
    onThisMonth: () => void;
    addOpen: boolean;
    onAddOpen: (open: boolean) => void;
    form: CashBookFormState;
    onForm: (patch: Partial<CashBookFormState>) => void;
    onSubmit: (e: FormEvent) => void;
    formError: string;
    confirm: { kind: 'entry'; entry: CashBookEntry } | null;
    onConfirm: (c: { kind: 'entry'; entry: CashBookEntry } | null) => void;
    onDelete: () => void;
    incomeCategories: string[];
    expenseCategories: string[];
    paymentMethods: string[];
  };
}
