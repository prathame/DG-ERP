import { useId, useState, type KeyboardEvent } from 'react';
import { SalesWorkspaceHeading, type SalesWorkspaceProps } from '../../../../../packages/design/salesWorkspace';
export function MobileSalesWorkspace(props: SalesWorkspaceProps) {
  const [active, setActive] = useState(0);
  const id = useId();
  return (
    <section className="business-screen mobile-sales-workspace">
      <SalesWorkspaceHeading {...props} />
      <div role="tablist" aria-label="Sales workspace" className="sales-workspace-tabs">
        {['New sale', `History (${props.historyCount})`].map((label, index) => (
          <button
            key={index}
            type="button"
            role="tab"
            id={`${id}-tab-${index}`}
            aria-controls={`${id}-panel-${index}`}
            aria-selected={active === index}
            tabIndex={active === index ? 0 : -1}
            onClick={() => setActive(index)}
            onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) => {
              if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
              event.preventDefault();
              const next = event.key === 'Home' ? 0 : event.key === 'End' ? 1 : 1 - index;
              setActive(next);
              const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button');
              buttons?.[next]?.focus();
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {[props.entry, props.history].map((pane, index) => (
        <div
          key={index}
          role="tabpanel"
          tabIndex={0}
          id={`${id}-panel-${index}`}
          aria-labelledby={`${id}-tab-${index}`}
          hidden={active !== index}
        >
          {pane}
        </div>
      ))}
    </section>
  );
}
