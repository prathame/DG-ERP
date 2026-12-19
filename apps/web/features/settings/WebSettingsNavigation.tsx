import type { SettingsNavigationProps } from '../../../../packages/design/settings';

/** Browser settings use a wrapping topic strip; desktop retains its inspector sidebar. */
export function WebSettingsNavigation({ tabs, activeTab, onTabChange }: SettingsNavigationProps) {
  return (
    <nav className="web-settings-navigation" aria-label="Settings sections">
      {tabs
        .filter(tab => !tab.hidden)
        .map(({ id, label, icon: Icon }) => (
          <button
            type="button"
            key={id}
            aria-current={activeTab === id ? 'page' : undefined}
            onClick={() => onTabChange(id)}
          >
            <Icon size={17} aria-hidden="true" />
            {label}
          </button>
        ))}
    </nav>
  );
}
