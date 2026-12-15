import type { VxeTableDefines } from 'vxe-table';

import type { TableRowActionGroup } from '../table-actions';
import type { VxeColumnFixed, VxeShadcnColumnOption } from './types';

import { $t } from '@operon/locales';

import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftToLine,
  ArrowRight,
  ArrowRightToLine,
  ArrowUp,
  ChevronFirst,
  ChevronLast,
  EyeOff,
  ListChecks,
  RotateCcw,
  X,
} from '@lucide/vue';

import { filterVisibleActionGroups } from '../table-actions';

/** Wraps active bulk actions into a root context-menu submenu with a clear-selection action. */
export function buildVxeBulkSelectionContextGroup(ctx: {
  bulkActions: TableRowActionGroup[];
  onClearSelection: () => void;
  selectedCount: number;
}): null | TableRowActionGroup {
  if (ctx.selectedCount === 0) {
    return null;
  }
  const visibleBulkGroups = filterVisibleActionGroups(ctx.bulkActions);
  if (visibleBulkGroups.length === 0) {
    return null;
  }
  return {
    id: 'context-selection-bulk',
    items: [
      {
        childGroups: [
          ...visibleBulkGroups,
          {
            id: 'context-selection-clear',
            items: [
              {
                icon: X,
                id: 'clear-selection',
                label: $t('common.clearSelection'),
                onSelect: ctx.onClearSelection,
              },
            ],
          },
        ],
        icon: ListChecks,
        id: 'bulk-selection',
        label: $t('common.table.selectedCount', { count: ctx.selectedCount }),
      },
    ],
  };
}

/** Resolves display title for a column header using localized toolbar definitions when available. */
export function resolveVxeColumnTitle<TRow extends Record<string, any>>(
  column: VxeTableDefines.ColumnInfo<TRow>,
  toolbarColumns: readonly VxeShadcnColumnOption[],
): string | undefined {
  const rawTitle = column.title ? String(column.title) : undefined;
  const field = column.field;
  if (!field) {
    return rawTitle;
  }
  return (
    toolbarColumns.find((col) => col.field === field)?.title ||
    rawTitle ||
    field
  );
}

/** Computes next column field order after shifting a column relative to visible columns. */
export function moveVxeColumnField(
  toolbarColumns: readonly VxeShadcnColumnOption[],
  field: string,
  direction: 'end' | 'left' | 'right' | 'start',
): string[] {
  const allFields = toolbarColumns.map((col) => col.field);
  const visibleFields = toolbarColumns
    .filter((col) => col.visible)
    .map((col) => col.field);
  const visibleIndex = visibleFields.indexOf(field);
  if (visibleIndex === -1 || visibleFields.length <= 1) {
    return allFields;
  }

  const remaining = allFields.filter((item) => item !== field);
  if (direction === 'start') {
    return [field, ...remaining];
  }
  if (direction === 'end') {
    return [...remaining, field];
  }

  const neighborField =
    direction === 'left'
      ? visibleFields[visibleIndex - 1]
      : visibleFields[visibleIndex + 1];
  if (!neighborField) {
    return allFields;
  }
  const neighborIdx = remaining.indexOf(neighborField);
  if (neighborIdx === -1) {
    return allFields;
  }
  const insertAt = direction === 'left' ? neighborIdx : neighborIdx + 1;
  return [
    ...remaining.slice(0, insertAt),
    field,
    ...remaining.slice(insertAt),
  ];
}

/** Builds right-click header context menu actions (sort, pin, move, hide, reset). */
export function buildVxeHeaderContextActions<TRow extends Record<string, any>>(
  column: VxeTableDefines.ColumnInfo<TRow>,
  ctx: {
    columnFixed: Record<string, VxeColumnFixed>;
    hasCustomColumnOrder: boolean;
    onApplySort: (field: string, order: 'asc' | 'desc' | null) => void;
    onReorderColumns?: (nextOrder: string[]) => void;
    onResetColumns: () => void;
    onToggleColumn: (field: string, visible: boolean) => void;
    onToggleColumnFixed: (field: string, fixed: VxeColumnFixed) => void;
    toolbarColumns: readonly VxeShadcnColumnOption[];
  },
): TableRowActionGroup[] {
  const field = column.field;
  if (!field) {
    return [];
  }
  const colOption = ctx.toolbarColumns.find((col) => col.field === field);
  const currentFixed = ctx.columnFixed[field] ?? column.fixed ?? null;
  const visibleFields = ctx.toolbarColumns
    .filter((col) => col.visible)
    .map((col) => col.field);
  const visibleIndex = visibleFields.indexOf(field);
  const atStart = visibleIndex <= 0;
  const atEnd = visibleIndex === -1 || visibleIndex >= visibleFields.length - 1;
  const canHide = colOption
    ? colOption.hideable !== false && visibleFields.length > 1
    : false;
  const canResetColumns =
    ctx.hasCustomColumnOrder ||
    ctx.toolbarColumns.some((col) => !col.visible || Boolean(col.fixed));

  const groups: TableRowActionGroup[] = [];

  if (column.sortable) {
    groups.push({
      id: 'header-sort',
      items: [
        {
          disabled: column.order === 'asc',
          icon: ArrowUp,
          id: 'sort-asc',
          label: $t('common.table.asc'),
          onSelect: () => ctx.onApplySort(field, 'asc'),
        },
        {
          disabled: column.order === 'desc',
          icon: ArrowDown,
          id: 'sort-desc',
          label: $t('common.table.desc'),
          onSelect: () => ctx.onApplySort(field, 'desc'),
        },
      ],
    });
  }

  if (colOption) {
    groups.push({
      id: 'header-pin',
      items: [
        {
          disabled: currentFixed === 'left',
          icon: ArrowLeftToLine,
          id: 'pin-left',
          label: $t('common.table.pinLeft'),
          onSelect: () => ctx.onToggleColumnFixed(field, 'left'),
        },
        {
          disabled: currentFixed === 'right',
          icon: ArrowRightToLine,
          id: 'pin-right',
          label: $t('common.table.pinRight'),
          onSelect: () => ctx.onToggleColumnFixed(field, 'right'),
        },
        {
          hidden: !currentFixed,
          icon: X,
          id: 'unpin-column',
          label: $t('common.table.unpinColumn'),
          onSelect: () => ctx.onToggleColumnFixed(field, null),
        },
      ],
    });
  }

  if (colOption && ctx.onReorderColumns) {
    const applyMove = (direction: 'end' | 'left' | 'right' | 'start') => {
      ctx.onReorderColumns?.(
        moveVxeColumnField(ctx.toolbarColumns, field, direction),
      );
    };
    groups.push({
      id: 'header-move',
      items: [
        {
          disabled: atStart,
          icon: ArrowLeft,
          id: 'move-left',
          label: $t('common.table.moveLeft'),
          onSelect: () => applyMove('left'),
        },
        {
          disabled: atEnd,
          icon: ArrowRight,
          id: 'move-right',
          label: $t('common.table.moveRight'),
          onSelect: () => applyMove('right'),
        },
        {
          disabled: atStart,
          icon: ChevronFirst,
          id: 'move-start',
          label: $t('common.table.moveToStart'),
          onSelect: () => applyMove('start'),
        },
        {
          disabled: atEnd,
          icon: ChevronLast,
          id: 'move-end',
          label: $t('common.table.moveToEnd'),
          onSelect: () => applyMove('end'),
        },
      ],
    });
  }

  groups.push({
    id: 'header-visibility',
    items: [
      {
        disabled: !canHide,
        icon: EyeOff,
        id: 'hide-column',
        label: $t('common.table.hide'),
        onSelect: () => ctx.onToggleColumn(field, false),
      },
      {
        hidden: !canResetColumns,
        icon: RotateCcw,
        id: 'reset-columns',
        label: $t('common.table.resetColumns'),
        onSelect: ctx.onResetColumns,
      },
    ],
  });

  return groups;
}
