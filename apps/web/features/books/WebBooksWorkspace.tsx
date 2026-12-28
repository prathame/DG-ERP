import type { BooksWorkspaceProps } from '../../../../packages/design/books';

export function WebBooksWorkspace(p: BooksWorkspaceProps) {
  return (
    <div className="books-workspace books-workspace-web">
      <header className="business-page-header">
        <div>
          <p className="business-eyebrow">Double-entry accounting</p>
          <h2>Books</h2>
          <p>Ledgers, vouchers and financial statements.</p>
        </div>
      </header>
      <nav className="business-sheet books-navigation" aria-label="Books sections">
        {p.tabs.map(tab => (
          <button
            type="button"
            key={tab.id}
            aria-current={p.panel === tab.id ? 'page' : undefined}
            onClick={() => p.onSelect(tab.id)}
          >
            <span aria-hidden="true">{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </nav>
      <div className="books-content">{p.children}</div>
    </div>
  );
}
