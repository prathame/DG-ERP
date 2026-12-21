import type { DocumentEditorProps } from '../../../../../packages/design/documentEditor';
export function MobileDocumentEditor(p: DocumentEditorProps) {
  return (
    <div className="document-editor document-editor-mobile">
      <section className="document-editor-details" aria-label="Document details">
        {p.details}
      </section>
      <section className="document-editor-items" aria-label="Line items">
        {p.items}
      </section>
      <aside className="document-editor-review" aria-label="Totals and notes">
        {p.review}
      </aside>
    </div>
  );
}
