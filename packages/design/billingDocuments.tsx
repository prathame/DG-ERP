import type { ReactNode } from 'react';

/** Display-only contract. Controllers own calculations, permissions and mutations. */
export type BillingDocumentAction = {
  id: string;
  label: string;
  icon?: ReactNode;
  primary?: boolean;
  disabled?: boolean;
  onSelect: () => void;
};
export type BillingDocumentRow = {
  id: string;
  number: string;
  party: string;
  taxId?: string;
  detail?: string;
  date: string;
  dueDate?: string;
  total: string;
  balance: string;
  showBalance: boolean;
  advance?: string;
  overdue: boolean;
  status: ReactNode;
  onOpen: () => void;
  actions: BillingDocumentAction[];
};
export type BillingDocumentListProps = {
  rows: BillingDocumentRow[];
  kind?: 'invoice' | 'quotation' | 'order';
  emptyTitle: string;
  emptyDescription: string;
};
export function BillingDocumentEmpty({ title, description }: { title: string; description: string }) {
  return (
    <div className="business-sheet business-empty" role="status">
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}
export function BillingDocumentActions({
  actions,
  expanded = false,
}: {
  actions: BillingDocumentAction[];
  expanded?: boolean;
}) {
  if (!actions.length) return null;
  const button = (action: BillingDocumentAction) => (
    <button
      key={action.id}
      type="button"
      disabled={action.disabled}
      onClick={action.onSelect}
      className={action.primary ? 'document-action document-action-primary' : 'document-action'}
    >
      {action.icon}
      <span>{action.label}</span>
    </button>
  );
  const secondary = actions.filter(action => !action.primary);
  return (
    <div className="document-actions">
      {actions.filter(action => expanded || action.primary).map(button)}
      {!expanded && secondary.length > 0 && (
        <details className="document-more">
          <summary>More actions</summary>
          <div>{secondary.map(button)}</div>
        </details>
      )}
    </div>
  );
}

export const documentLabels = {
  invoice: {
    singular: 'Invoice',
    plural: 'Invoices',
    due: 'Due date',
    open: 'Open invoice',
    selected: 'Selected invoice',
  },
  quotation: {
    singular: 'Quotation',
    plural: 'Quotations',
    due: 'Valid until',
    open: 'Open quotation',
    selected: 'Selected quotation',
  },
  order: { singular: 'Order', plural: 'Orders', due: 'Required by', open: 'Open order', selected: 'Selected order' },
} as const;
