import type { VxeGridInstance, VxeGridProps, VxeTableDefines } from 'vxe-table';

import type { Ref } from 'vue';

import { nextTick, onBeforeUnmount, ref } from 'vue';

import { $t } from '@operon/locales';

import { useClipboard } from '../../composables';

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

export function isSelectableColumn<TData extends Record<string, any>>(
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

/**
 * Extracts normalized copyable text from a table cell DOM node or row record.
 * Treats empty placeholder dashes (`—`) as empty when underlying data is missing.
 */
export function readVxeCellText<TData extends Record<string, any>>(params: {
  cellEl?: HTMLElement | null;
  column?: null | VxeTableDefines.ColumnInfo<TData>;
  row?: null | TData;
}): string {
  if (!isSelectableColumn(params.column)) {
    return '';
  }
  const field = params.column.field || params.column.id;
  const raw = field && params.row ? params.row[field] : undefined;
  if (Array.isArray(raw)) {
    return raw.length > 0 ? raw.map(String).join(', ') : '';
  }
  const rawDom =
    params.cellEl?.innerText?.trim() ||
    params.cellEl?.textContent?.trim() ||
    '';
  const domText = rawDom.replaceAll(/\s+/g, ' ').trim();
  if (domText) {
    if (
      (domText === '—' || domText === '-') &&
      (raw === null || raw === undefined || raw === '')
    ) {
      return '';
    }
    return domText;
  }
  if (raw === null || raw === undefined) {
    return '';
  }
  return String(raw);
}

function escapeSelectorValue(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return value.replaceAll('"', String.raw`\"`);
}

function resolveRowKey<TData extends Record<string, any>>(
  row: null | TData | undefined,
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
  const { copyToClipboard } = useClipboard();
  let hasDomSelection = false;
  let scrollSyncRaf: null | number = null;

  function getKeyField(): string {
    return String(opts.options.value.rowConfig?.keyField ?? 'id');
  }

  function isCellSelected(
    row: null | TData | undefined,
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
    const base = typeof caller === 'function' ? caller(params) : (caller ?? '');
    if (!isCellSelected(params.row, params.column)) {
      return base ? String(base) : '';
    }
    return [base, 'col--selected', 'operon-cell--selected']
      .filter(Boolean)
      .join(' ');
  }

  function syncDomSelection() {
    const active = selectedCell.value;
    if (!opts.enabled.value || !active) {
      if (!hasDomSelection) {
        return;
      }
      const root = opts.wrapperRef.value;
      if (root) {
        for (const el of root.querySelectorAll('td.operon-cell--selected')) {
          el.classList.remove('col--selected', 'operon-cell--selected');
        }
      }
      hasDomSelection = false;
      return;
    }
    const root = opts.wrapperRef.value;
    if (!root) {
      return;
    }
    if (hasDomSelection) {
      for (const el of root.querySelectorAll('td.operon-cell--selected')) {
        el.classList.remove('col--selected', 'operon-cell--selected');
      }
    }
    const rowSel = `tr.vxe-body--row[rowid="${escapeSelectorValue(active.rowKey)}"]`;
    const colSel = `td.vxe-body--column[colid="${escapeSelectorValue(active.columnId)}"]`;
    const cells = root.querySelectorAll(`${rowSel} ${colSel}`);
    for (const cell of cells) {
      cell.classList.add('col--selected', 'operon-cell--selected');
    }
    hasDomSelection = cells.length > 0;
  }

  function scheduleSyncDomSelection() {
    if (!selectedCell.value && !hasDomSelection) {
      return;
    }
    if (typeof requestAnimationFrame !== 'function') {
      syncDomSelection();
      return;
    }
    if (scrollSyncRaf !== null) {
      return;
    }
    scrollSyncRaf = requestAnimationFrame(() => {
      scrollSyncRaf = null;
      syncDomSelection();
    });
  }

  onBeforeUnmount(() => {
    if (scrollSyncRaf !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(scrollSyncRaf);
      scrollSyncRaf = null;
    }
  });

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

  function readSelectedCellText(
    row: TData,
    active: VxeSelectedCell,
    column?: VxeTableDefines.ColumnInfo<TData>,
  ): string {
    const root = opts.wrapperRef.value;
    let cellEl: HTMLElement | null = null;
    if (root) {
      const rowSel = `tr.vxe-body--row[rowid="${escapeSelectorValue(active.rowKey)}"]`;
      const colSel = `td.vxe-body--column[colid="${escapeSelectorValue(active.columnId)}"]`;
      cellEl = root.querySelector<HTMLElement>(`${rowSel} ${colSel}`);
    }
    return readVxeCellText({
      cellEl,
      column:
        column ??
        ({
          field: active.field,
          id: active.columnId,
          visible: true,
        } as VxeTableDefines.ColumnInfo<TData>),
      row,
    });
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
        const activeCol = cols[colIdx];
        const text = readSelectedCellText(activeRow, active, activeCol);
        if (text) {
          const label =
            (activeCol?.title ? String(activeCol.title).trim() : '') ||
            $t('common.content');
          void copyToClipboard(text, label);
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
    scheduleSyncDomSelection,
    selectCellFromEvent,
    selectedCell,
    syncDomSelection,
  };
}
