import { SalesWorkspaceHeading, type SalesWorkspaceProps } from '../../../../../packages/design/salesWorkspace';
export function DesktopSalesWorkspace(props: SalesWorkspaceProps) {
  return (
    <section className="business-screen desktop-sales-workspace">
      <SalesWorkspaceHeading {...props} />
      <div className="desktop-sales-panes">
        <div>{props.entry}</div>
        <div>{props.history}</div>
      </div>
    </section>
  );
}
