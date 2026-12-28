import type { ReactNode } from 'react';

export type BooksPanel =
  'overview' | 'ledgers' | 'vouchers' | 'products' | 'import' | 'daybook' | 'reports' | 'outstanding';
export interface BooksWorkspaceProps {
  panel: BooksPanel;
  tabs: { id: BooksPanel; label: string; icon: ReactNode }[];
  onSelect: (panel: BooksPanel) => void;
  children: ReactNode;
}
