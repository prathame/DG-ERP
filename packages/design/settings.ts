import type { LucideIcon } from 'lucide-react';

export type SettingsTabId =
  'personal' | 'company' | 'gst' | 'bill' | 'whatsapp' | 'data' | 'preferences' | 'guide' | 'users' | 'branches';

export type SettingsTab = {
  id: SettingsTabId;
  label: string;
  icon: LucideIcon;
  hidden?: boolean;
};

export type SettingsNavigationProps = {
  tabs: SettingsTab[];
  activeTab: SettingsTabId;
  onTabChange: (id: SettingsTabId) => void;
};
