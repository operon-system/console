import type { TableRowActionGroup } from '@operon/common-ui';

import type { Task } from '../data/schema';

import { createClientVxeFetcher } from '@operon/common-ui';

import {
  Check,
  CheckCircle2,
  Download,
  FileJson,
  Flame,
  Globe,
  Trash2,
  UserCheck,
} from '@lucide/vue';

import { $t } from '../../locales';
import {
  assignees,
  getPriorityText,
  getStatusText,
  priorities,
  statuses,
} from '../data/data';
import { TASK_ASSIGNEE_MAP, TASK_PRIORITY_RANK } from './columns';

export function createTasksFetcher(getSource: () => Task[]) {
  return createClientVxeFetcher<Task>({
    facetExtractors: {
      assignee: (t) => t.assignee,
      browserId: (t) => t.browserId ?? '__unassigned__',
      label: (t) => t.label,
      priority: (t) => t.priority,
      status: (t) => t.status,
    },
    getSource,
    matchesKeyword: (t, q) => {
      const owner = TASK_ASSIGNEE_MAP.get(t.assignee)?.label ?? '';
      return (
        t.title.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q) ||
        t.label.toLowerCase().includes(q) ||
        owner.toLowerCase().includes(q)
      );
    },
    sortExtractors: {
      browserId: (t) => t.browserName || t.browserId || '',
      priority: (t) => TASK_PRIORITY_RANK.get(t.priority) ?? 0,
    },
  });
}

export interface TaskBulkActionOptions {
  browsers: ReadonlyArray<{ id: string; name: string }>;
  clearSelection: () => void;
  onBulkDelete: (rows: Task[], clear: () => void) => void;
  onBulkUpdate: (
    rows: Task[],
    patch: Partial<
      Pick<Task, 'assignee' | 'browserId' | 'label' | 'priority' | 'status'>
    >,
    afterDone?: () => void,
  ) => Promise<void>;
  onExportCsv: (rows: Task[]) => void;
  onExportJson: (rows: Task[]) => void;
  picked: Task[];
}

export function buildTaskBulkActionGroups(
  opts: TaskBulkActionOptions,
): TableRowActionGroup[] {
  const {
    browsers,
    clearSelection,
    onBulkDelete,
    onBulkUpdate,
    onExportCsv,
    onExportJson,
    picked,
  } = opts;
  const hasUnfinished = picked.some((t) => t.status !== 'done');

  return [
    {
      id: 'task-status',
      items: [
        ...(hasUnfinished
          ? [
              {
                icon: Check,
                iconClass: 'text-success',
                id: 'mark-done',
                label: $t('tasks.action_mark_done'),
                onSelect: () =>
                  void onBulkUpdate(picked, { status: 'done' }, clearSelection),
              },
            ]
          : []),
        {
          children: statuses.map((s) => ({
            icon: s.icon,
            id: `status-${s.value}`,
            label: getStatusText(s.value, s.label),
            onSelect: () =>
              void onBulkUpdate(picked, { status: s.value }, clearSelection),
          })),
          icon: CheckCircle2,
          iconClass: 'text-primary',
          id: 'set-status',
          label: $t('tasks.col_status'),
        },
        {
          children: priorities.map((p) => ({
            icon: p.icon,
            id: `priority-${p.value}`,
            label: getPriorityText(p.value, p.label),
            onSelect: () =>
              void onBulkUpdate(picked, { priority: p.value }, clearSelection),
          })),
          icon: Flame,
          iconClass: 'text-warning',
          id: 'set-priority',
          label: $t('tasks.col_priority'),
        },
        {
          children: assignees.map((a) => ({
            id: `assignee-${a.value}`,
            label: a.label,
            onSelect: () =>
              void onBulkUpdate(picked, { assignee: a.value }, clearSelection),
          })),
          icon: UserCheck,
          iconClass: 'text-success',
          id: 'assign-owner',
          label: $t('tasks.bulk_assign'),
        },
        ...(browsers.length > 0
          ? [
              {
                children: [
                  {
                    id: 'browser-none',
                    label: $t('tasks.unassigned'),
                    onSelect: () =>
                      void onBulkUpdate(
                        picked,
                        { browserId: null },
                        clearSelection,
                      ),
                  },
                  ...browsers.map((b) => ({
                    icon: Globe,
                    id: `browser-${b.id}`,
                    label: b.name,
                    onSelect: () =>
                      void onBulkUpdate(
                        picked,
                        { browserId: b.id },
                        clearSelection,
                      ),
                  })),
                ],
                icon: Globe,
                iconClass: 'text-primary',
                id: 'assign-browser',
                label: $t('tasks.col_browser'),
              },
            ]
          : []),
      ],
    },
    {
      id: 'task-export',
      items: [
        {
          icon: Download,
          id: 'export-csv',
          label: 'CSV',
          onSelect: () => onExportCsv(picked),
        },
        {
          icon: FileJson,
          id: 'export-json',
          label: 'JSON',
          onSelect: () => onExportJson(picked),
        },
      ],
    },
    {
      id: 'task-danger',
      items: [
        {
          destructive: true,
          icon: Trash2,
          id: 'delete',
          label: $t('common.delete'),
          onSelect: () => onBulkDelete(picked, clearSelection),
        },
      ],
    },
  ];
}
