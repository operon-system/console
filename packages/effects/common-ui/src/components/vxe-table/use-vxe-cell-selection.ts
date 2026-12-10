import type { Ref } from 'vue';
import type { VxeGridInstance, VxeGridProps, VxeTableDefines } from 'vxe-table';

import { nextTick, ref } from 'vue';

export interface VxeSelectedCell {
  columnId: string;
  field: string;
  rowKey: string;
}

export interface UseVxeCellSelectionOptions<
  TData extends Record<string, any> = Record<string, any>,
> {
  enabled: Ref<boolean>;
  gridRef: Ref<null | VxeGridInstance<TData>>;
  onActivateCell?: (
    params: VxeTableDefines.CellDblclickEventParams<TData>,
  ) => void;
  options: Ref<VxeGridProps<TData>>;
  wrapperRef: Ref<HTMLElement | null>;
}

const INTERACTIVE_TARGET_SELECTOR =
  'button, a, input, select, textarea, [contenteditable="true"], [role="button"], .vxe-cell--checkbox';

/**
 * Returns true when a cell event targets a non-inspectable control or inline-editable cell.
 */
export function isInteractiveVxeCellTarget(params: {
  $event?: Event;
  column?: null | {
    editRender?: unknown;
    field?: null | string;
    type?: null | string;
  };
}): boolean {
  if (
    params.column?.type === 'checkbox' ||
    params.column?.type === 'radio' ||
    params.column?.field === 'actions' ||
    Boolean(params.column?.editRender)
  ) {
    return true;
  }
  const target = params.$event?.target as HTMLElement | null | undefined;
  return Boolean(target?.closest(INTERACTIVE_TARGET_SELECTOR));
}

function isSelectableColumn<TData extends Record<string, any>>(
  column: null | undefined | VxeTableDefines.ColumnInfo<TData>,
): column is VxeTableDefines.ColumnInfo<TData> {
  if (!column) {
    return false;
  }
  return (
    column.visible !== false &&
    column.type !== 'checkbox' &&
    column.type !== 'radio' &&
    column.field !== 'actions'
  );
}

function escapeSelectorValue(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return value.replaceAll('"', String.raw`\"`);
}

function resolveRowKey<TData extends Record<string, any>>(
  row: TData | null | undefined,
  grid: null | VxeGridInstance<TData>,
  keyField: string,
): string {
  if (!row) {
    return '';
  }
  const byGrid = grid?.getRowid?.(row);
  if (byGrid !== undefined && byGrid !== null && String(byGrid) !== '') {
    return String(byGrid);
  }
  const raw = row[keyField];
  return raw === undefined || raw === null ? '' : String(raw);
}

/**
 * Provides lightweight Excel-like active-cell selection, arrow navigation, Enter activation,
 * and Ctrl/Cmd+C clipboard copy across both read-only and editable OperonVxeGrid tables.
 */
export function useVxeCellSelection<
  TData extends Record<string, any> = Record<string, any>,
>(opts: UseVxeCellSelectionOptions<TData>) {
  const selectedCell = ref<null | VxeSelectedCell>(null);

  function getKeyField(): string {
    return String(opts.options.value.rowConfig?.keyField ?? 'id');
  }

  function isCellSelected(
    row: TData | null | undefined,
    column: null | undefined | VxeTableDefines.ColumnInfo<TData>,
  ): boolean {
    const active = selectedCell.value;
    if (!opts.enabled.value || !active || !row || !column) {
      return false;
    }
    const rowKey = resolveRowKey(row, opts.gridRef.value, getKeyField());
    const colField = column.field || column.id;
    return active.rowKey === rowKey && active.field === colField;
  }

  function resolveCellClassName(
    params: Parameters<
      Extract<
        NonNullable<VxeGridProps<TData>['cellClassName']>,
        (...args: any[]) => any
      >
    >[0],
  ): string {
    const caller = opts.options.value.cellClassName;
    const base =
      typeof caller === 'function' ? caller(params) : (caller ?? '');
    if (!isCellSelected(params.row, params.column)) {
      return base ? String(base) : '';
    }
    return [base, 'col--selected', 'operon-cell--selected']
      .filter(Boolean)
      .join(' ');
  }

  function syncDomSelection() {
    const root = opts.wrapperRef.value;
    if (!root) {
      return;
    }
    for (const el of root.querySelectorAll('td.operon-cell--selected')) {
      el.classList.remove('col--selected', 'operon-cell--selected');
    }
    const active = selectedCell.value;
    if (!opts.enabled.value || !active) {
      return;
    }
    const rowSel = `tr.vxe-body--row[rowid="${escapeSelectorValue(active.rowKey)}"]`;
    const colSel = `td.vxe-body--column[colid="${escapeSelectorValue(active.columnId)}"]`;
    for (const cell of root.querySelectorAll(`${rowSel} ${colSel}`)) {
      cell.classList.add('col--selected', 'operon-cell--selected');
    }
  }

  function selectCellFromEvent(
    params: VxeTableDefines.CellClickEventParams<TData>,
  ) {
    if (!opts.enabled.value || !isSelectableColumn(params.column)) {
      return;
    }
    const rowKey = resolveRowKey(params.row, opts.gridRef.value, getKeyField());
    if (!rowKey) {
      return;
    }
    selectedCell.value = {
      columnId: params.column.id,
      field: params.column.field || params.column.id,
      rowKey,
    };
    void nextTick().then(syncDomSelection);
  }

  function clearSelectedCell() {
    if (!selectedCell.value) {
      return;
    }
    selectedCell.value = null;
    syncDomSelection();
  }

  function getSelectableColumns() {
    return (opts.gridRef.value?.getColumns() ?? []).filter((col) =>
      isSelectableColumn(col),
    );
  }

  function getVisibleRows(): TData[] {
    const tableData = opts.gridRef.value?.getTableData?.();
    if (tableData?.visibleData) {
      return tableData.visibleData;
    }
    return opts.options.value.data ?? [];
  }

  function readSelectedCellText(row: TData, active: VxeSelectedCell): string {
    const root = opts.wrapperRef.value;
    if (root) {
      const rowSel = `tr.vxe-body--row[rowid="${escapeSelectorValue(active.rowKey)}"]`;
      const colSel = `td.vxe-body--column[colid="${escapeSelectorValue(active.columnId)}"]`;
      const cellEl = root.querySelector<HTMLElement>(`${rowSel} ${colSel}`);
      const text = cellEl?.textContent?.trim();
      if (text) {
        return text;
      }
    }
    const raw = row[active.field];
    if (raw === null || raw === undefined) {
      return '';
    }
    return Array.isArray(raw) ? raw.join(', ') : String(raw);
  }

  function handleWrapperKeydown(event: KeyboardEvent) {
    if (!opts.enabled.value || !selectedCell.value) {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (
      target?.closest(
        'input, select, textarea, [contenteditable="true"], [role="dialog"]',
      )
    ) {
      return;
    }
    const grid = opts.gridRef.value;
    const rows = getVisibleRows();
    const cols = getSelectableColumns();
    if (rows.length === 0 || cols.length === 0) {
      return;
    }

    const active = selectedCell.value;
    const keyField = getKeyField();
    const rowIdx = rows.findIndex(
      (row) => resolveRowKey(row, grid, keyField) === active.rowKey,
    );
    const colIdx = cols.findIndex(
      (col) => (col.field || col.id) === active.field,
    );

    if (event.key === 'Escape') {
      clearSelectedCell();
      return;
    }

    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
      if (event.key.toLowerCase() === 'c') {
        const currentTextSelection = window.getSelection?.()?.toString();
        if (currentTextSelection) {
          return;
        }
        const activeRow = rows[rowIdx];
        if (!activeRow) {
          return;
        }
        const text = readSelectedCellText(activeRow, active);
        if (text) {
          void navigator.clipboard?.writeText(text)?.catch(() => {});
        }
      }
      return;
    }

    if (event.key === 'Enter' && rowIdx !== -1 && colIdx !== -1) {
      if (target?.closest('button, a, [role="button"]')) {
        return;
      }
      const activeRow = rows[rowIdx];
      const activeCol = cols[colIdx];
      if (activeRow && activeCol && opts.onActivateCell) {
        event.preventDefault();
        opts.onActivateCell({
          $event: event,
          column: activeCol,
          row: activeRow,
        } as unknown as VxeTableDefines.CellDblclickEventParams<TData>);
      }
      return;
    }

    let nextRowIdx = Math.max(rowIdx, 0);
    let nextColIdx = Math.max(colIdx, 0);
    switch (event.key) {
      case 'ArrowDown': {
        nextRowIdx = Math.min(rows.length - 1, nextRowIdx + 1);
        break;
      }
      case 'ArrowLeft': {
        nextColIdx = Math.max(0, nextColIdx - 1);
        break;
      }
      case 'ArrowRight': {
        nextColIdx = Math.min(cols.length - 1, nextColIdx + 1);
        break;
      }
      case 'ArrowUp': {
        nextRowIdx = Math.max(0, nextRowIdx - 1);
        break;
      }
      case 'Tab': {
        nextColIdx = event.shiftKey ? nextColIdx - 1 : nextColIdx + 1;
        if (nextColIdx < 0) {
          if (nextRowIdx > 0) {
            nextRowIdx -= 1;
            nextColIdx = cols.length - 1;
          } else {
            return;
          }
        } else if (nextColIdx >= cols.length) {
          if (nextRowIdx < rows.length - 1) {
            nextRowIdx += 1;
            nextColIdx = 0;
          } else {
            return;
          }
        }
        break;
      }
      default: {
        return;
      }
    }

    const targetRow = rows[nextRowIdx];
    const targetCol = cols[nextColIdx];
    if (!targetRow || !targetCol) {
      return;
    }
    const targetRowKey = resolveRowKey(targetRow, grid, keyField);
    if (!targetRowKey) {
      return;
    }

    event.preventDefault();
    selectedCell.value = {
      columnId: targetCol.id,
      field: targetCol.field || targetCol.id,
      rowKey: targetRowKey,
    };
    void grid?.scrollToRow?.(targetRow);
    void grid?.scrollToColumn?.(targetCol);
    void nextTick().then(syncDomSelection);
  }

  return {
    clearSelectedCell,
    handleWrapperKeydown,
    resolveCellClassName,
    selectCellFromEvent,
    selectedCell,
    syncDomSelection,
  };
}
