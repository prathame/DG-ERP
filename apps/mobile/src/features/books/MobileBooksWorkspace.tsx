import type { BooksWorkspaceProps } from '../../../../../packages/design/books';

export function MobileBooksWorkspace(p: BooksWorkspaceProps) {
  return (
    <div className="books-workspace books-workspace-mobile">
      <header className="business-page-header">
        <div>
          <p className="business-eyebrow">Double-entry accounting</p>
          <h2>Books</h2>
          <p>Ledgers, vouchers and financial statements.</p>
        </div>
      </header>
      <label className="business-field books-section-picker">
        <span>Books section</span>
        <select value={p.panel} onChange={event => p.onSelect(event.target.value as BooksWorkspaceProps['panel'])}>
          {p.tabs.map(tab => (
            <option key={tab.id} value={tab.id}>
              {tab.label}
            </option>
          ))}
        </select>
      </label>
      <div className="books-content">{p.children}</div>
    </div>
  );
}
