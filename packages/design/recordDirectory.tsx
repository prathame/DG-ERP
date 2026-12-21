import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArrowLeft } from 'lucide-react';

export type RecordAction = {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
};
export type DirectoryRecord = {
  id: string;
  name: string;
  summary?: ReactNode;
  fields: Record<string, ReactNode>;
  actions: RecordAction[];
};
export type RecordDirectoryProps = {
  title: string;
  nameLabel?: string;
  subtitle: string;
  searchLabel?: string;
  searchPlaceholder?: string;
  backLabel?: string;
  search: string;
  onSearch: (value: string) => void;
  onBack?: () => void;
  tools: ReactNode;
  rows: DirectoryRecord[];
  columns: { key: string; label: string }[];
  loading: boolean;
  emptyTitle: string;
  note?: string;
  filters?: ReactNode;
};
export function RecordDirectoryHeader(p: RecordDirectoryProps) {
  return (
    <>
      <header className="business-page-header record-directory-header">
        <div>
          {p.onBack && (
            <button type="button" className="record-back" onClick={p.onBack}>
              <ArrowLeft size={16} />
              {p.backLabel || 'Back to records'}
            </button>
          )}
          <p className="business-eyebrow">Business records</p>
          <h2>{p.title}</h2>
          <p>{p.subtitle}</p>
        </div>
        <div className="business-actions">{p.tools}</div>
      </header>
      {p.filters}
      <div className="record-directory-toolbar">
        <label className="business-field">
          <span>{p.searchLabel || 'Search records'}</span>
          <input
            type="search"
            value={p.search}
            onChange={e => p.onSearch(e.target.value)}
            placeholder={p.searchPlaceholder || `Search ${p.title.toLowerCase()}…`}
          />
        </label>
        <span role="status">
          {p.loading ? 'Loading records…' : `${p.rows.length} record${p.rows.length === 1 ? '' : 's'}`}
        </span>
      </div>
      {p.note && <p className="record-directory-note">{p.note}</p>}
    </>
  );
}
export function RecordActions({ row }: { row: DirectoryRecord }) {
  return (
    <div className="business-actions record-actions">
      {row.actions.map(action => (
        <button
          type="button"
          key={action.label}
          onClick={action.onClick}
          disabled={action.disabled}
          data-danger={action.danger || undefined}
          aria-label={`${action.label} ${row.name}`}
        >
          <action.icon size={15} />
          {action.label}
        </button>
      ))}
    </div>
  );
}
export function RecordDirectoryEmpty(p: Pick<RecordDirectoryProps, 'loading' | 'emptyTitle'>) {
  return (
    <div className="business-sheet business-empty" role="status">
      <h3>{p.loading ? 'Loading records…' : p.emptyTitle}</h3>
      {!p.loading && <p>Try another search or return to the record directory.</p>}
    </div>
  );
}
