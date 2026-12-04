import type {
  TableFilterField,
  TableRowActionGroup,
  VxeColumnToggleConfig,
  VxeGridProps,
  VxeTableDensity,
} from '@operon/common-ui';

import type { LinkedBrowserOption } from '../../api/tasks';
import type { Task } from '../data/schema';
import type { RowActionCallbacks } from './tasks-table-row-actions.vue';

import { VXE_DENSITY_SIZE_MAP } from '@operon/common-ui';

import {
  Check,
  CircleDot,
  Copy,
  Gauge,
  Globe,
  Pencil,
  Star,
  Tag,
  Trash2,
  User,
} from '@lucide/vue';

import { $t } from '../../locales';
import {
  assignees,
  getLabelText,
  getPriorityText,
  getStatusText,
  labels,
  priorities,
  statuses,
} from '../data/data';

export type { RowActionCallbacks };

export const TASK_ASSIGNEE_MAP = new Map(assignees.map((a) => [a.value, a]));
export const TASK_LABEL_MAP = new Map(labels.map((l) => [l.value, l]));
export const TASK_STATUS_MAP = new Map(statuses.map((s) => [s.value, s]));
export const TASK_PRIORITY_MAP = new Map(priorities.map((p) => [p.value, p]));
export const TASK_PRIORITY_RANK = new Map(
  priorities.map((p) => [p.value, p.rank]),
);

export function createTaskToggleColumns(): VxeColumnToggleConfig[] {
  return [
    { field: 'title', title: $t('tasks.col_title') },
    { field: 'label', title: $t('tasks.col_label') },
    { field: 'status', title: $t('tasks.col_status') },
    { field: 'priority', title: $t('tasks.col_priority') },
    { field: 'assignee', title: $t('tasks.col_assignee') },
    { field: 'browserId', title: $t('tasks.col_browser') },
    { field: 'progress', title: $t('tasks.col_progress') },
    { field: 'updatedAt', title: $t('tasks.col_updated') },
  ];
}

export function createTaskFilterFields(
  browsers: readonly LinkedBrowserOption[] = [],
): TableFilterField[] {
  const browserFilterOptions = [
    { icon: Globe, label: $t('tasks.unassigned'), value: '__unassigned__' },
    ...browsers.map((b) => ({
      icon: Globe,
      label: b.name,
      value: b.id,
    })),
  ];

  const fields: TableFilterField[] = [
    {
      columnId: 'status',
      icon: CircleDot,
      options: statuses.map((s) => ({
        ...s,
        label: getStatusText(s.value, s.label),
      })),
      title: $t('tasks.col_status'),
    },
    {
      columnId: 'priority',
      icon: Gauge,
      options: priorities.map((p) => ({
        ...p,
        label: getPriorityText(p.value, p.label),
      })),
      title: $t('tasks.col_priority'),
    },
    {
      columnId: 'label',
      icon: Tag,
      options: labels.map((l) => ({
        ...l,
        label: getLabelText(l.value, l.label),
      })),
      title: $t('tasks.col_label'),
    },
    {
      columnId: 'assignee',
      icon: User,
      options: assignees,
      title: $t('tasks.col_assignee'),
    },
  ];

  if (browserFilterOptions.length > 1) {
    fields.push({
      columnId: 'browserId',
      icon: Globe,
      options: browserFilterOptions,
      title: $t('tasks.col_browser'),
    });
  }

  return fields;
}

export function createTaskRowActionGroups(
  task: Task,
  actions: RowActionCallbacks,
): TableRowActionGroup[] {
  return [
    {
      id: 'primary',
      items: [
        {
          hidden: task.status === 'done',
          icon: Check,
          id: 'mark-done',
          label: $t('tasks.action_mark_done'),
          onSelect: () => actions.onQuickUpdate(task.id, { status: 'done' }),
        },
        {
          icon: Pencil,
          id: 'inspect',
          label: $t('tasks.action_inspect_edit'),
          onSelect: () => actions.onInspect(task),
        },
        {
          icon: Copy,
          id: 'duplicate',
          label: $t('tasks.action_duplicate'),
          onSelect: () => actions.onDuplicate(task.id),
        },
        {
          icon: Star,
          id: 'favorite',
          label: task.favorite
            ? $t('tasks.unpin_favorite')
            : $t('tasks.pin_favorite'),
          onSelect: () => actions.onToggleFavorite(task.id),
        },
      ],
    },
    {
      id: 'danger',
      items: [
        {
          destructive: true,
          icon: Trash2,
          id: 'delete',
          label: $t('common.delete'),
          onSelect: () => actions.onDelete(task.id),
        },
      ],
    },
  ];
}

export function createTasksGridOptions(ctx: {
  data: Task[];
  density: VxeTableDensity;
  loading: boolean;
}): VxeGridProps<Task> {
  return {
    checkboxConfig: {
      highlight: true,
    },
    columns: [
      { type: 'checkbox', width: 42 },
      {
        field: 'id',
        slots: { default: 'id' },
        sortable: true,
        title: $t('tasks.col_task'),
        width: 132,
      },
      {
        field: 'title',
        minWidth: 260,
        slots: { default: 'title' },
        sortable: true,
        title: $t('tasks.col_title'),
      },
      {
        field: 'label',
        slots: { default: 'label' },
        sortable: true,
        title: $t('tasks.col_label'),
        width: 100,
      },
      {
        field: 'status',
        slots: { default: 'status' },
        sortable: true,
        title: $t('tasks.col_status'),
        width: 136,
      },
      {
        field: 'priority',
        slots: { default: 'priority' },
        sortBy: ({ row }) => TASK_PRIORITY_RANK.get(row.priority) ?? 0,
        sortable: true,
        title: $t('tasks.col_priority'),
        width: 110,
      },
      {
        field: 'assignee',
        slots: { default: 'assignee' },
        sortable: true,
        title: $t('tasks.col_assignee'),
        width: 152,
      },
      {
        field: 'browserId',
        slots: { default: 'browserId' },
        sortable: true,
        title: $t('tasks.col_browser'),
        width: 168,
      },
      {
        field: 'progress',
        slots: { default: 'progress' },
        sortable: true,
        title: $t('tasks.col_progress'),
        width: 128,
      },
      {
        align: 'right',
        field: 'updatedAt',
        headerAlign: 'right',
        slots: { default: 'updatedAt' },
        title: $t('tasks.col_updated'),
        width: 100,
      },
      {
        align: 'right',
        field: 'actions',
        headerAlign: 'right',
        slots: { default: 'actions' },
        title: '',
        width: 52,
      },
    ],
    data: ctx.data,
    height: '100%',
    loading: ctx.loading,
    rowClassName: 'group/row cursor-pointer',
    rowConfig: {
      isHover: true,
      keyField: 'id',
    },
    size: VXE_DENSITY_SIZE_MAP[ctx.density],
    sortConfig: {
      remote: true,
    },
  };
}
