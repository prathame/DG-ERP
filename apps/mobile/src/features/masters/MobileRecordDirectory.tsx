import {
  RecordActions,
  RecordDirectoryEmpty,
  RecordDirectoryHeader,
  type RecordDirectoryProps,
} from '../../../../../packages/design/recordDirectory';
export function MobileRecordDirectory(p: RecordDirectoryProps) {
  return (
    <div className="record-directory mobile-record-directory">
      <RecordDirectoryHeader {...p} />
      {!p.rows.length ? (
        <RecordDirectoryEmpty loading={p.loading} emptyTitle={p.emptyTitle} />
      ) : (
        <div className="mobile-record-cards" aria-busy={p.loading}>
          {p.rows.map(row => (
            <article key={row.id} className="business-sheet mobile-record-card">
              <h3>{row.name}</h3>
              <dl>
                {p.columns.map(c => (
                  <div key={c.key}>
                    <dt>{c.label}</dt>
                    <dd>{row.fields[c.key] ?? '—'}</dd>
                  </div>
                ))}
              </dl>
              <RecordActions row={row} />
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
