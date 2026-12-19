import { SalesWorkspaceHeading, type SalesWorkspaceProps } from '../../../../packages/design/salesWorkspace';
export function WebSalesWorkspace(props: SalesWorkspaceProps) {
  return (
    <section className="business-screen web-sales-workspace">
      <SalesWorkspaceHeading {...props} />
      <div className="web-sales-entry">{props.entry}</div>
      <div className="web-sales-history">{props.history}</div>
    </section>
  );
}
