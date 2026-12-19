import type { LucideIcon } from 'lucide-react';
export interface WorkspaceItem {
  id: string;
  label: string;
  icon: LucideIcon;
}
export interface WorkspaceNavigation {
  groups: { label: string; items: WorkspaceItem[] }[];
  expanded: boolean;
  active: string;
  collapsed: Set<string>;
  onToggle: (label: string) => void;
  onSelect: (id: string) => void;
}
