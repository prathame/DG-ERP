import type { WorkspaceNavigation } from '../../../packages/design/navigation';

export function MobileNavigation({ groups, active, onSelect, expanded }: WorkspaceNavigation) {
  return (
    <div className="mobile-directory">
      {groups.map(group => (
        <section key={group.label}>
          {expanded && group.label && <h2>{group.label}</h2>}
          <div className={expanded ? 'mobile-module-grid' : ''}>
            {group.items.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => onSelect(id)}
                aria-label={label}
                title={label}
                aria-current={id === active ? 'page' : undefined}
              >
                <Icon size={20} />
                {expanded && <span>{label}</span>}
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
