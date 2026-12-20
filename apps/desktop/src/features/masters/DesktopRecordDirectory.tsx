import { useState } from 'react';
import {
  RecordActions,
  RecordDirectoryEmpty,
  RecordDirectoryHeader,
  type RecordDirectoryProps,
} from '../../../../../packages/design/recordDirectory';
export function DesktopRecordDirectory(p: RecordDirectoryProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = p.rows.find(row => row.id === selectedId) || p.rows[0];
  return (
    <div className="record-directory desktop-record-directory">
      <RecordDirectoryHeader {...p} />
      {!selected ? (
        <RecordDirectoryEmpty loading={p.loading} emptyTitle={p.emptyTitle} />
      ) : (
        <div className="desktop-record-columns" aria-busy={p.loading}>
          <nav className="business-sheet desktop-record-list" aria-label={`${p.title} records`}>
            {p.rows.map(row => (
              <button
                type="button"
                key={row.id}
                onClick={() => setSelectedId(row.id)}
                aria-current={row.id === selected.id ? 'true' : undefined}
              >
                <strong>{row.name}</strong>
                <small>{row.summary || row.fields.phone || row.fields.email || 'View record details'}</small>
              </button>
            ))}
          </nav>
          <section className="business-sheet desktop-record-inspector" aria-label="Selected record">
            <div className="record-inspector-heading">
              <p className="business-eyebrow">Record details</p>
              <h3>{selected.name}</h3>
            </div>
            <dl>
              {p.columns.map(c => (
                <div key={c.key}>
                  <dt>{c.label}</dt>
                  <dd>{selected.fields[c.key] ?? '—'}</dd>
                </div>
              ))}
            </dl>
            <RecordActions row={selected} />
          </section>
        </div>
      )}
    </div>
  );
}
