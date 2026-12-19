import { ChevronDown } from 'lucide-react';
import type { WorkspaceNavigation } from '../../packages/design/navigation';

export function WebNavigation({ groups, expanded, active, collapsed, onToggle, onSelect }: WorkspaceNavigation) {
  return (
    <div className="web-directory">
      {groups.map(group => {
        const open = !expanded || !group.label || !collapsed.has(group.label);
        return (
          <section key={group.label} className="workspace-group">
            {expanded && group.label && (
              <button className="workspace-group-label" aria-expanded={open} onClick={() => onToggle(group.label)}>
                {group.label}
                <ChevronDown size={13} style={{ transform: open ? undefined : 'rotate(-90deg)' }} />
              </button>
            )}
            {open &&
              group.items.map(({ id, label, icon: Icon }) => (
                <button
                  className="workspace-link"
                  key={id}
                  aria-label={label}
                  title={label}
                  aria-current={id === active ? 'page' : undefined}
                  onClick={() => onSelect(id)}
                >
                  <Icon size={18} />
                  {expanded && <span>{label}</span>}
                </button>
              ))}
          </section>
        );
      })}
    </div>
  );
}
