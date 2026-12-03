import type { Component } from 'vue';

export interface TableRowActionItem {
  destructive?: boolean;
  disabled?: boolean;
  hidden?: boolean;
  icon?: Component;
  id: string;
  label: string;
  onSelect: () => void;
}

export interface TableRowActionGroup {
  id: string;
  items: TableRowActionItem[];
}
