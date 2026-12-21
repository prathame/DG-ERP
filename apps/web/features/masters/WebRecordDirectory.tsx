import {
  RecordActions,
  RecordDirectoryEmpty,
  RecordDirectoryHeader,
  type RecordDirectoryProps,
} from '../../../../packages/design/recordDirectory';
export function WebRecordDirectory(p: RecordDirectoryProps) {
  const hasActions = p.rows.some(row => row.actions.length > 0);
  return (
    <div className="record-directory web-record-directory">
      <RecordDirectoryHeader {...p} />
      {!p.rows.length ? (
        <RecordDirectoryEmpty loading={p.loading} emptyTitle={p.emptyTitle} />
      ) : (
        <section
          className="business-sheet web-invoice-ledger"
          aria-label={`${p.title} directory`}
          aria-busy={p.loading}
        >
          <div className="document-ledger-scroll" tabIndex={0} aria-label={`${p.title} table`}>
            <table>
              <thead>
                <tr>
                  <th scope="col">{p.nameLabel || 'Name'}</th>
                  {p.columns.map(c => (
                    <th scope="col" key={c.key}>
                      {c.label}
                    </th>
                  ))}
                  {hasActions && <th scope="col">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {p.rows.map(row => (
                  <tr key={row.id}>
                    <th scope="row">
                      <strong>{row.name}</strong>
                    </th>
                    {p.columns.map(c => (
                      <td key={c.key}>{row.fields[c.key] ?? '—'}</td>
                    ))}
                    {hasActions && (
                      <td>
                        <RecordActions row={row} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
