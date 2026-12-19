import type { ReactNode } from 'react';
export type SalesWorkspaceProps = {
  title: string;
  notice: string;
  entry: ReactNode;
  history: ReactNode;
  historyCount: number;
};
export function SalesWorkspaceHeading({ title, notice }: Pick<SalesWorkspaceProps, 'title' | 'notice'>) {
  return (
    <header className="business-heading">
      <div>
        <p className="business-eyebrow">Sales</p>
        <h2>{title}</h2>
        <p>Verify a product, add customer details and complete the sale.</p>
        <p className="sales-notice">{notice}</p>
      </div>
    </header>
  );
}
