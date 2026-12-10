import type { Component } from 'vue';

export interface TableRowActionItem {
  childGroups?: TableRowActionGroup[];
  children?: TableRowActionItem[];
  destructive?: boolean;
  disabled?: boolean;
  hidden?: boolean;
  icon?: Component;
  iconClass?: string;
  id: string;
  label: string;
  onSelect?: () => void;
}

export interface TableRowActionGroup {
  id: string;
  items: TableRowActionItem[];
}
