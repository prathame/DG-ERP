import { useId, type ComponentProps } from 'react';
import type { DocumentEditorProps } from '../../../packages/design/documentEditor';
import { WebDocumentEditor } from '../../../apps/web/features/billing/WebDocumentEditor';
import { DesktopDocumentEditor } from '../../../apps/desktop/src/features/billing/DesktopDocumentEditor';
import { MobileDocumentEditor } from '../../../apps/mobile/src/features/billing/MobileDocumentEditor';
import { isMobileAppShell, isElectronAppShell } from '../../lib/mobileAppShell';
import { SearchSelect } from '../../components/ui/SearchSelect';

export function BooksVoucherEditor(props: DocumentEditorProps) {
  const Editor = isMobileAppShell()
    ? MobileDocumentEditor
    : isElectronAppShell()
      ? DesktopDocumentEditor
      : WebDocumentEditor;
  return <Editor {...props} />;
}

export function VoucherSelect({ label, ...props }: ComponentProps<typeof SearchSelect> & { label: string }) {
  const id = useId();
  return (
    <div className="business-field">
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <SearchSelect {...props} id={id} />
    </div>
  );
}
