import type { VxeGridProps } from 'vxe-table';

import type { VxeColumnFixed, VxeTableDensity, VxeViewMode } from './types';

export interface PersistedVxeState {
  columnFixed?: Record<string, VxeColumnFixed>;
  columnOrder?: string[];
  columnVisibility?: Record<string, boolean>;
  contextMenu?: boolean;
  density?: VxeTableDensity;
  infiniteScroll?: boolean;
  pageSize?: number;
  viewMode?: VxeViewMode;
}

export function readPersistedVxeState(key?: string): null | PersistedVxeState {
  if (!key || typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as PersistedVxeState;
    if (
      parsed.viewMode !== undefined &&
      parsed.viewMode !== 'card' &&
      parsed.viewMode !== 'table'
    ) {
      delete parsed.viewMode;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writePersistedVxeState(
  key: string | undefined,
  payload: PersistedVxeState,
) {
  if (!key || typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function normalizeVxeCheckboxColumns<TRow extends Record<string, any>>(
  baseColumns: VxeGridProps<TRow>['columns'],
): NonNullable<VxeGridProps<TRow>['columns']> {
  const cols = baseColumns ?? [];
  const hasCheckboxCol = cols.some((col) => col.type === 'checkbox');
  const list = hasCheckboxCol
    ? cols
    : [
        {
          align: 'center',
          fixed: 'left',
          headerAlign: 'center',
          resizable: false,
          type: 'checkbox',
          width: 62,
        } as NonNullable<VxeGridProps<TRow>['columns']>[number],
        ...cols,
      ];

  return list.map((col) => {
    if (col.type !== 'checkbox') {
      return col;
    }
    const numericWidth = typeof col.width === 'number' ? col.width : 44;
    return {
      ...col,
      align: col.align ?? 'center',
      fixed: col.fixed ?? 'left',
      headerAlign: col.headerAlign ?? 'center',
      resizable: col.resizable ?? false,
      slots: {
        ...col.slots,
        header: col.slots?.header ?? 'operon-checkbox-header',
      },
      width: Math.max(numericWidth, 62),
    };
  });
}

export function projectVxeGridColumns<TRow extends Record<string, any>>(
  baseColumns: VxeGridProps<TRow>['columns'],
  orderedFields: ReadonlyArray<{ field: string }>,
  columnVisibility: Record<string, boolean>,
  columnFixed: Record<string, VxeColumnFixed>,
): VxeGridProps<TRow>['columns'] {
  if (!baseColumns || baseColumns.length === 0) {
    return baseColumns;
  }
  const orderIndex = new Map<string, number>();
  orderedFields.forEach((col, idx) => orderIndex.set(col.field, idx));

  const mapped = baseColumns.map((col, rawIndex) => {
    const field = col.field;
    if (!field) {
      return { col, order: -1000 + rawIndex };
    }
    const visible =
      field in columnVisibility
        ? columnVisibility[field] !== false
        : col.visible !== false;
    const fixed =
      field in columnFixed ? (columnFixed[field] ?? undefined) : col.fixed;
    return {
      col: {
        ...col,
        ...(fixed ? { fixed } : { fixed: undefined }),
        visible,
      },
      order: orderIndex.get(field) ?? 1000 + rawIndex,
    };
  });

  const managedIndices: number[] = [];
  const managedItems: typeof mapped = [];
  mapped.forEach((entry, idx) => {
    if (entry.col.field && orderIndex.has(entry.col.field)) {
      managedIndices.push(idx);
      managedItems.push(entry);
    }
  });
  managedItems.sort((a, b) => a.order - b.order);
  const result = mapped.map((entry) => entry.col);
  managedIndices.forEach((targetIdx, i) => {
    const item = managedItems[i];
    if (item) {
      result[targetIdx] = item.col;
    }
  });

  // When every remaining visible data column has a fixed pixel width (e.g. user hid
  // all fluid columns or left a single column), promote one to fluid minWidth so
  // the table still spans 100% of its container instead of truncating abruptly.
  const hasFlexVisibleCol = result.some(
    (col) =>
      col.visible !== false && Boolean(col.field) && col.width === undefined,
  );
  if (!hasFlexVisibleCol) {
    const visibleContentIdx = result.findIndex(
      (col) =>
        col.visible !== false && Boolean(col.field) && col.field !== 'actions',
    );
    const fallbackIdx =
      visibleContentIdx === -1
        ? result.findIndex((col) => col.visible !== false && Boolean(col.field))
        : visibleContentIdx;
    const target = result[fallbackIdx];
    if (target) {
      result[fallbackIdx] = {
        ...target,
        minWidth: target.minWidth ?? target.width,
        width: undefined,
      };
    }
  }

  return result;
}
