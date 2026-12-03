import type { Component } from 'vue';

import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Circle,
  CircleOff,
  HelpCircle,
  Timer,
} from '@lucide/vue';

import { $t } from '../../locales';

export function getLabelText(value: string, fallback?: string): string {
  switch (value) {
    case 'bug': {
      return $t('tasks.label_bug');
    }
    case 'documentation': {
      return $t('tasks.label_documentation');
    }
    case 'feature': {
      return $t('tasks.label_feature');
    }
    default: {
      return fallback ?? value;
    }
  }
}

export function getStatusText(value: string, fallback?: string): string {
  switch (value) {
    case 'backlog': {
      return $t('tasks.status_backlog');
    }
    case 'canceled': {
      return $t('tasks.status_canceled');
    }
    case 'done': {
      return $t('tasks.status_done');
    }
    case 'in progress': {
      return $t('tasks.status_in_progress');
    }
    case 'todo': {
      return $t('tasks.status_todo');
    }
    default: {
      return fallback ?? value;
    }
  }
}

export function getPriorityText(value: string, fallback?: string): string {
  switch (value) {
    case 'high': {
      return $t('tasks.priority_high');
    }
    case 'low': {
      return $t('tasks.priority_low');
    }
    case 'medium': {
      return $t('tasks.priority_medium');
    }
    default: {
      return fallback ?? value;
    }
  }
}

export const labels = [
  {
    value: 'bug',
    label: 'Bug',
    badgeClass:
      'border-destructive/25 bg-destructive/8 text-destructive',
  },
  {
    value: 'feature',
    label: 'Feature',
    badgeClass: 'border-primary/25 bg-primary/8 text-primary',
  },
  {
    value: 'documentation',
    label: 'Docs',
    badgeClass:
      'border-border bg-secondary text-secondary-foreground',
  },
];

export const statuses: {
  dotClass: string;
  icon: Component;
  label: string;
  pillClass: string;
  value: string;
}[] = [
  {
    value: 'backlog',
    label: 'Backlog',
    icon: HelpCircle,
    pillClass: 'border-border bg-muted/50 text-muted-foreground',
    dotClass: 'bg-muted-foreground/60',
  },
  {
    value: 'todo',
    label: 'Todo',
    icon: Circle,
    pillClass:
      'border-warning/25 bg-warning/8 text-warning',
    dotClass: 'bg-warning',
  },
  {
    value: 'in progress',
    label: 'In Progress',
    icon: Timer,
    pillClass: 'border-primary/25 bg-primary/8 text-primary',
    dotClass: 'bg-primary',
  },
  {
    value: 'done',
    label: 'Done',
    icon: CheckCircle2,
    pillClass:
      'border-success/25 bg-success/8 text-success',
    dotClass: 'bg-success',
  },
  {
    value: 'canceled',
    label: 'Canceled',
    icon: CircleOff,
    pillClass:
      'border-border/60 bg-muted/30 text-muted-foreground line-through',
    dotClass: 'bg-muted-foreground/40',
  },
];

export const priorities: {
  icon: Component;
  label: string;
  rank: number;
  textClass: string;
  value: string;
}[] = [
  {
    label: 'Low',
    value: 'low',
    rank: 1,
    icon: ArrowDown,
    textClass: 'text-muted-foreground',
  },
  {
    label: 'Medium',
    value: 'medium',
    rank: 2,
    icon: ArrowRight,
    textClass: 'text-warning',
  },
  {
    label: 'High',
    value: 'high',
    rank: 3,
    icon: ArrowUp,
    textClass: 'text-destructive font-medium',
  },
];

export const assignees = [
  {
    value: 'linh',
    label: 'Linh Nguyen',
    initials: 'LN',
    role: 'Staff Systems Engineer',
    avatarClass: 'bg-success/15 text-success',
  },
  {
    value: 'alex',
    label: 'Alex Chen',
    initials: 'AC',
    role: 'Runtime Architect',
    avatarClass: 'bg-primary/15 text-primary',
  },
  {
    value: 'minh',
    label: 'Minh Tran',
    initials: 'MT',
    role: 'Security & Vault Lead',
    avatarClass: 'bg-secondary text-secondary-foreground',
  },
  {
    value: 'sara',
    label: 'Sara Kim',
    initials: 'SK',
    role: 'Design Engineer',
    avatarClass: 'bg-warning/15 text-warning',
  },
  {
    value: 'kai',
    label: 'Kai Patel',
    initials: 'KP',
    role: 'Cloud Infra Lead',
    avatarClass: 'bg-destructive/15 text-destructive',
  },
];
