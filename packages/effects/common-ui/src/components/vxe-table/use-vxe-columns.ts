import type { ComputedRef, Ref } from 'vue';

import type {
  OperonVxeGridExpose,
  VxeColumnFixed,
  VxeShadcnColumnOption,
} from './types';
import type { VxeColumnToggleConfig } from './use-operon-vxe-table';
import type { PersistedVxeState } from './vxe-column-projection';

import { computed, reactive, ref, watch } from 'vue';

export interface UseVxeColumnsOptions<TRow extends Record<string, any>> {
  columns: ComputedRef<VxeColumnToggleConfig[]> | VxeColumnToggleConfig[];
  defaultColumnFixed?: Record<string, VxeColumnFixed>;
  defaultColumnVisibility?: Record<string, boolean>;
  gridRef: Ref<null | OperonVxeGridExpose<TRow>>;
  savedState?: null | PersistedVxeState;
}

/**
 * Manages column visibility, left/right pinning, custom drag/drop ordering,
 * and synchronization with VxeGrid instance methods.
 */
export function useVxeColumns<TRow extends Record<string, any>>(
  options: UseVxeColumnsOptions<TRow>,
) {
  const columnOrder = ref<string[]>(options.savedState?.columnOrder ?? []);
  const columnFixed = reactive<Record<string, VxeColumnFixed>>({
    ...options.defaultColumnFixed,
    ...options.savedState?.columnFixed,
  });
  const columnVisibility = reactive<Record<string, boolean>>({
    ...options.defaultColumnVisibility,
    ...options.savedState?.columnVisibility,
  });

  const resolvedColumns = computed<VxeColumnToggleConfig[]>(() =>
    Array.isArray(options.columns) ? options.columns : options.columns.value,
  );

  const orderedResolvedColumns = computed<VxeColumnToggleConfig[]>(() => {
    const cols = resolvedColumns.value;
    if (columnOrder.value.length === 0) {
      return cols;
    }
    const byField = new Map(cols.map((col) => [col.field, col]));
    const ordered: VxeColumnToggleConfig[] = [];
    const seen = new Set<string>();
    for (const field of columnOrder.value) {
      const col = byField.get(field);
      if (col && !seen.has(field)) {
        ordered.push(col);
        seen.add(field);
      }
    }
    for (const col of cols) {
      if (!seen.has(col.field)) {
        ordered.push(col);
      }
    }
    return ordered;
  });

  const toolbarColumns = computed<VxeShadcnColumnOption[]>(() =>
    orderedResolvedColumns.value.map((col) => ({
      field: col.field,
      fixed: columnFixed[col.field] ?? null,
      hideable: col.hideable,
      title: col.title,
      visible: columnVisibility[col.field] !== false,
    })),
  );

  const hasCustomColumnOrder = computed(() => {
    if (columnOrder.value.length === 0) {
      return false;
    }
    const defaultFields = resolvedColumns.value.map((c) => c.field);
    const currentFields = orderedResolvedColumns.value.map((c) => c.field);
    return defaultFields.some((field, idx) => currentFields[idx] !== field);
  });

  async function applyPersistedColumnState() {
    const grid = options.gridRef.value?.getGrid();
    if (!grid) {
      return;
    }
    const hiddenFields = resolvedColumns.value
      .map((col) => col.field)
      .filter((field) => columnVisibility[field] === false);
    if (hiddenFields.length > 0) {
      await grid.hideColumn(hiddenFields);
    }
    const leftFixedFields = resolvedColumns.value
      .map((col) => col.field)
      .filter((field) => columnFixed[field] === 'left');
    const rightFixedFields = resolvedColumns.value
      .map((col) => col.field)
      .filter((field) => columnFixed[field] === 'right');
    if (leftFixedFields.length > 0) {
      await grid.setColumnFixed(leftFixedFields, 'left');
    }
    if (rightFixedFields.length > 0) {
      await grid.setColumnFixed(rightFixedFields, 'right');
    }
  }

  async function toggleColumn(field: string, visible: boolean) {
    columnVisibility[field] = visible;
    const grid = options.gridRef.value?.getGrid();
    if (!grid) {
      return;
    }
    await (visible ? grid.showColumn(field) : grid.hideColumn(field));
  }

  async function toggleColumnFixed(field: string, fixed: VxeColumnFixed) {
    columnFixed[field] = fixed;
    const grid = options.gridRef.value?.getGrid();
    if (!grid) {
      return;
    }
    await (fixed
      ? grid.setColumnFixed(field, fixed)
      : grid.clearColumnFixed(field));
  }

  function reorderColumns(nextOrder: string[]) {
    columnOrder.value = [...nextOrder];
  }

  async function resetColumns() {
    columnOrder.value = [];
    for (const col of resolvedColumns.value) {
      columnVisibility[col.field] =
        options.defaultColumnVisibility?.[col.field] ?? true;
      columnFixed[col.field] = options.defaultColumnFixed?.[col.field] ?? null;
    }
    const grid = options.gridRef.value?.getGrid();
    if (!grid) {
      return;
    }
    await grid.resetCustom({
      fixed: true,
      order: true,
      resizable: true,
      visible: true,
    });
    await applyPersistedColumnState();
  }

  watch(
    () => options.gridRef.value?.getGrid(),
    (grid) => {
      if (grid) {
        void applyPersistedColumnState();
      }
    },
  );

  return {
    applyPersistedColumnState,
    columnFixed,
    columnOrder,
    columnVisibility,
    hasCustomColumnOrder,
    orderedResolvedColumns,
    reorderColumns,
    resetColumns,
    toggleColumn,
    toggleColumnFixed,
    toolbarColumns,
  };
}
