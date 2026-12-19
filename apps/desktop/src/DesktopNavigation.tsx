import { useState } from 'react';
import { Search } from 'lucide-react';
import type { WorkspaceNavigation } from '../../../packages/design/navigation';
import { useTranslation } from '../../../src/i18n';

export function DesktopNavigation({ groups, active, expanded, onSelect, collapsed, onToggle }: WorkspaceNavigation) {
  const [filter, setFilter] = useState('');
  const { t } = useTranslation();
  const query = expanded ? filter.trim().toLocaleLowerCase() : '';
  const visible = groups
    .map(group => ({ ...group, items: group.items.filter(item => item.label.toLocaleLowerCase().includes(query)) }))
    .filter(group => group.items.length);
  return (
    <div className="desktop-directory">
      {expanded && (
        <label className="module-filter">
          <Search size={15} />
          <input
            aria-label={t('workspace.filter')}
            placeholder={t('workspace.filter')}
            type="search"
            value={filter}
            onChange={e => setFilter(e.target.value)}
          />
        </label>
      )}
      {!visible.length && <p role="status">{t('workspace.empty')}</p>}
      {visible.map(group => {
        const open = !expanded || query || !collapsed.has(group.label);
        return (
          <section className="workspace-group" key={group.label}>
            {expanded && group.label && (
              <button
                className="workspace-group-label"
                onClick={() => onToggle(group.label)}
                disabled={!!query}
                aria-expanded={Boolean(open)}
              >
                {group.label}
                <span aria-hidden="true">{open ? '−' : '+'}</span>
              </button>
            )}
            {open &&
              group.items.map(({ id, label, icon: Icon }) => (
                <button
                  className="workspace-link"
                  key={id}
                  title={label}
                  aria-label={label}
                  aria-current={active === id ? 'page' : undefined}
                  onClick={() => onSelect(id)}
                >
                  <Icon size={16} />
                  {expanded && <span>{label}</span>}
                </button>
              ))}
          </section>
        );
      })}
    </div>
  );
}
