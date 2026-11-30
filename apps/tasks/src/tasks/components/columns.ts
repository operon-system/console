import type { Component, Ref, VNode } from 'vue';

import type { DataTableFeatures } from '@operon/common-ui';

import type { Task } from '../data/schema';
import type { RowActionCallbacks } from './tasks-table-row-actions.vue';

import { h } from 'vue';

import { DataTableColumnHeader } from '@operon/common-ui';

import {
  Avatar,
  AvatarFallback,
  Badge,
  Checkbox,
  Progress,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { Check, Copy, Globe, Star } from '@lucide/vue';
import { createColumnHelper } from '@tanstack/vue-table';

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
import TasksTableRowActions from './tasks-table-row-actions.vue';

const columnHelper = createColumnHelper<DataTableFeatures, Task>();

const priorityRank = new Map(priorities.map((p) => [p.value, p.rank]));
const assigneeMap = new Map(assignees.map((a) => [a.value, a]));
const labelMap = new Map(labels.map((l) => [l.value, l]));
const statusMap = new Map(statuses.map((s) => [s.value, s]));
const priorityMap = new Map(priorities.map((p) => [p.value, p]));

const includesFilterFn = (
  row: { getValue: (id: string) => unknown },
  id: string,
  value: string[],
) => value.includes(String(row.getValue(id)));

function stopPropagationWrap(className: string, children: VNode[]) {
  return h(
    'div',
    {
      class: className,
      onClick: (e: MouseEvent) => e.stopPropagation(),
    },
    children,
  );
}

function renderLabelBadge(value: string, extraClass?: string) {
  const label = labelMap.get(value);
  if (!label) return null;
  return h(
    Badge,
    {
      variant: 'outline',
      class: cn('rounded-sm', extraClass, label.badgeClass),
    },
    () => getLabelText(label.value, label.label),
  );
}

function renderIconLabel(
  item: undefined | { icon: Component; label: string; value?: string },
  containerClass: string,
  iconClass: string,
  text?: string,
) {
  if (!item) return null;
  return h('div', { class: containerClass }, [
    h(item.icon, { class: iconClass }),
    h('span', text ?? item.label),
  ]);
}

export function createTaskColumns(
  actions: RowActionCallbacks,
  copiedId: Ref<null | string>,
) {
  return columnHelper.columns([
    columnHelper.display({
      id: 'select',
      meta: { class: 'w-10 pl-3.5 pr-1' },
      header: ({ table }) =>
        stopPropagationWrap('flex items-center', [
          h(Checkbox, {
            modelValue:
              table.getIsAllPageRowsSelected() ||
              (table.getIsSomePageRowsSelected() && 'indeterminate'),
            'onUpdate:modelValue': (value: 'indeterminate' | boolean) =>
              table.toggleAllPageRowsSelected(!!value),
            ariaLabel: $t('tasks.select_all'),
          }),
        ]),
      cell: ({ row }) =>
        stopPropagationWrap('flex items-center', [
          h(Checkbox, {
            modelValue: row.getIsSelected(),
            'onUpdate:modelValue': (value: 'indeterminate' | boolean) =>
              row.toggleSelected(!!value),
            ariaLabel: $t('tasks.select_row'),
          }),
        ]),
      enableSorting: false,
      enableHiding: false,
    }),

    columnHelper.accessor('id', {
      meta: { class: 'w-[132px] whitespace-nowrap' },
      header: ({ column }) =>
        h(DataTableColumnHeader, { column, title: $t('tasks.col_task') }),
      cell: ({ row }) => {
        const id = row.original.id;
        const isCopied = copiedId.value === id;
        const isFav = row.original.favorite;

        return stopPropagationWrap('flex items-center gap-1', [
          h(
            'button',
            {
              type: 'button',
              title: isFav
                ? $t('tasks.unpin_favorite')
                : $t('tasks.pin_favorite'),
              class: cn(
                'hover:bg-muted rounded-sm p-0.5 transition-opacity',
                isFav ? 'opacity-100' : 'opacity-20 group-hover/row:opacity-80',
              ),
              onClick: () => actions.onToggleFavorite(id),
            },
            [
              h(Star, {
                class: cn(
                  'size-3.5 transition-colors',
                  isFav
                    ? 'fill-amber-400 text-amber-400'
                    : 'text-muted-foreground',
                ),
              }),
            ],
          ),
          h(
            'button',
            {
              type: 'button',
              title: $t('tasks.copy_task_id'),
              class:
                'group/id text-muted-foreground hover:bg-muted hover:text-foreground inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 font-mono text-xs tabular-nums transition-colors',
              onClick: () => actions.onCopyId(id),
            },
            [
              h('span', id),
              isCopied
                ? h(Check, {
                    class: 'size-3 text-emerald-600 dark:text-emerald-400',
                  })
                : h(Copy, {
                    class:
                      'size-3 opacity-0 transition-opacity group-hover/id:opacity-70',
                  }),
            ],
          ),
        ]);
      },
      enableHiding: false,
    }),

    columnHelper.accessor('title', {
      meta: { class: 'min-w-[280px]' },
      header: ({ column }) =>
        h(DataTableColumnHeader, { column, title: $t('tasks.col_title') }),
      cell: ({ row }) =>
        h('div', { class: 'flex items-center gap-2' }, [
          renderLabelBadge(
            row.original.label,
            'shrink-0 px-1.5 py-0.5 text-ui-caption font-medium',
          ),
          h(
            'span',
            {
              class:
                'text-foreground group-hover/row:text-primary max-w-[460px] truncate text-ui-label font-medium transition-colors 2xl:max-w-[680px]',
            },
            row.original.title,
          ),
        ]),
      filterFn: (row, _id, rawQuery) => {
        const q = String(rawQuery ?? '')
          .trim()
          .toLowerCase();
        if (!q) return true;
        const owner = assigneeMap.get(row.original.assignee)?.label ?? '';
        return (
          row.original.title.toLowerCase().includes(q) ||
          row.original.id.toLowerCase().includes(q) ||
          row.original.label.toLowerCase().includes(q) ||
          owner.toLowerCase().includes(q)
        );
      },
    }),

    columnHelper.accessor('label', {
      meta: { class: 'w-[100px]' },
      header: ({ column }) =>
        h(DataTableColumnHeader, { column, title: $t('tasks.col_label') }),
      cell: ({ row }) => renderLabelBadge(row.original.label, 'text-xs'),
      filterFn: includesFilterFn,
    }),

    columnHelper.accessor('status', {
      meta: { class: 'w-[136px]' },
      header: ({ column }) =>
        h(DataTableColumnHeader, { column, title: $t('tasks.col_status') }),
      cell: ({ row }) => {
        const status = statusMap.get(row.getValue('status'));
        return renderIconLabel(
          status,
          cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap',
            status?.pillClass,
          ),
          'size-3 shrink-0',
          status ? getStatusText(status.value, status.label) : undefined,
        );
      },
      filterFn: includesFilterFn,
    }),

    columnHelper.accessor('priority', {
      meta: { class: 'w-[110px]' },
      header: ({ column }) =>
        h(DataTableColumnHeader, { column, title: $t('tasks.col_priority') }),
      cell: ({ row }) => {
        const priority = priorityMap.get(row.getValue('priority'));
        return renderIconLabel(
          priority,
          cn(
            'inline-flex items-center gap-1.5 text-xs whitespace-nowrap',
            priority?.textClass,
          ),
          'size-3.5 shrink-0',
          priority
            ? getPriorityText(priority.value, priority.label)
            : undefined,
        );
      },
      sortFn: (rowA, rowB) => {
        const rankA = priorityRank.get(rowA.original.priority) ?? 0;
        const rankB = priorityRank.get(rowB.original.priority) ?? 0;
        return rankA - rankB;
      },
      filterFn: includesFilterFn,
    }),

    columnHelper.accessor('assignee', {
      meta: { class: 'w-[152px]' },
      header: ({ column }) =>
        h(DataTableColumnHeader, { column, title: $t('tasks.col_assignee') }),
      cell: ({ row }) => {
        const person = assigneeMap.get(row.original.assignee);
        if (!person) return null;

        return h(
          'div',
          {
            title: `${person.label} — ${person.role}`,
            class: 'inline-flex items-center gap-2',
          },
          [
            h(Avatar, { class: 'size-5 text-2xs' }, () =>
              h(
                AvatarFallback,
                { class: cn('font-semibold', person.avatarClass) },
                () => person.initials,
              ),
            ),
            h(
              'span',
              {
                class: 'text-foreground/85 truncate text-xs whitespace-nowrap',
              },
              person.label,
            ),
          ],
        );
      },
      filterFn: includesFilterFn,
    }),

    columnHelper.accessor((row) => row.browserId ?? '__unassigned__', {
      id: 'browserId',
      meta: { class: 'w-[168px]' },
      header: ({ column }) =>
        h(DataTableColumnHeader, { column, title: $t('tasks.col_browser') }),
      cell: ({ row }) => {
        const name = row.original.browserName || row.original.browserId;
        if (!name) {
          return h(
            'span',
            { class: 'text-muted-foreground/60 text-xs italic' },
            $t('tasks.unassigned'),
          );
        }
        return h(
          Badge,
          {
            variant: 'outline',
            class:
              'max-w-[152px] gap-1.5 rounded-sm px-2 py-0.5 text-xs font-normal',
          },
          () => [
            h(Globe, { class: 'text-primary size-3 shrink-0' }),
            h('span', { class: 'truncate' }, name),
          ],
        );
      },
      filterFn: includesFilterFn,
    }),

    columnHelper.accessor('progress', {
      meta: { class: 'w-[128px]' },
      header: ({ column }) =>
        h(DataTableColumnHeader, { column, title: $t('tasks.col_progress') }),
      cell: ({ row }) => {
        const val = row.original.progress;
        return h('div', { class: 'flex items-center gap-2' }, [
          h(Progress, { modelValue: val, class: 'h-1.5 w-14' }),
          h(
            'span',
            {
              class: 'text-muted-foreground w-8 text-right font-mono text-xs',
            },
            `${val}%`,
          ),
        ]);
      },
    }),

    columnHelper.accessor('updatedAt', {
      meta: { class: 'w-[100px] text-right', label: $t('tasks.col_updated') },
      header: ({ column }) =>
        h(DataTableColumnHeader, {
          column,
          title: $t('tasks.col_updated'),
          class: 'justify-end text-right',
        }),
      cell: ({ row }) =>
        h(
          'span',
          { class: 'text-muted-foreground text-xs whitespace-nowrap' },
          row.original.updatedAt,
        ),
      enableSorting: false,
    }),

    columnHelper.display({
      id: 'actions',
      meta: { class: 'w-11 pr-3 text-right' },
      cell: ({ row }) =>
        stopPropagationWrap('flex justify-end', [
          h(TasksTableRowActions, { row, actions }),
        ]),
      enableHiding: false,
    }),
  ]);
}
