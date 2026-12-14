import type { Ref } from 'vue';

import type { OperonVxeGridExpose } from './types';
import type {
  VxePageFetchParams,
  VxePageFetchResult,
} from './use-operon-vxe-table';

import { computed, ref } from 'vue';

import { resolveClientVxeFetchAll } from './client-fetch';

export interface UseVxeSelectionOptions<TRow extends Record<string, any>> {
  fetchAll?: (
    params: Omit<VxePageFetchParams, 'page' | 'pageSize'>,
  ) => Promise<TRow[]>;
  fetchPage: (params: VxePageFetchParams) => Promise<VxePageFetchResult<TRow>>;
  getQueryParams: () => Omit<VxePageFetchParams, 'page' | 'pageSize'>;
  getRowKey: (row: TRow) => string;
  gridRef: Ref<null | OperonVxeGridExpose<TRow>>;
  rows: Ref<TRow[]>;
  totalRows: Ref<number>;
}

/**
 * Manages row checkbox selection across loaded pages and "select all matching"
 * header checkbox operations without coupling to pagination or column state.
 */
export function useVxeSelection<TRow extends Record<string, any>>(
  options: UseVxeSelectionOptions<TRow>,
) {
  const { getQueryParams, getRowKey, gridRef, rows, totalRows } = options;

  const selectedRows = ref<TRow[]>([]) as Ref<TRow[]>;
  const selectingAll = ref(false);
  let selectAllSeq = 0;

  const selectedCount = computed(() => selectedRows.value.length);
  const selectedKeys = computed(
    () => new Set(selectedRows.value.map((row) => getRowKey(row))),
  );
  const headerCheckboxState = computed<'indeterminate' | boolean>(() => {
    if (totalRows.value <= 0 || selectedRows.value.length === 0) {
      return false;
    }
    if (selectedRows.value.length >= totalRows.value) {
      return true;
    }
    return 'indeterminate';
  });

  function syncSelection(): number {
    const grid = gridRef.value?.getGrid();
    if (!grid) {
      selectedRows.value = [];
      return 0;
    }
    const loadedKeys = new Set(rows.value.map((row) => getRowKey(row)));
    const outsideLoaded = selectedRows.value.filter(
      (row) => !loadedKeys.has(getRowKey(row)),
    );
    const checkedLoaded = grid.getCheckboxRecords() as TRow[];
    selectedRows.value = [...outsideLoaded, ...checkedLoaded];
    return selectedRows.value.length;
  }

  async function applyGridCheckboxState(keys: Set<string>): Promise<void> {
    const grid = gridRef.value?.getGrid();
    if (!grid) {
      return;
    }
    await grid.clearCheckboxRow();
    if (keys.size === 0 || rows.value.length === 0) {
      return;
    }
    const toCheck = rows.value.filter((row) => keys.has(getRowKey(row)));
    if (toCheck.length > 0) {
      await grid.setCheckboxRow(toCheck, true);
    }
  }

  async function resolveAllMatchingRows(): Promise<TRow[]> {
    const queryParams = getQueryParams();
    if (options.fetchAll) {
      return options.fetchAll(queryParams);
    }
    const clientFetchAll = resolveClientVxeFetchAll(options.fetchPage);
    if (clientFetchAll) {
      return clientFetchAll(queryParams);
    }
    if (totalRows.value > 0 && rows.value.length >= totalRows.value) {
      return [...rows.value];
    }
    const result = await options.fetchPage({
      ...queryParams,
      page: 1,
      pageSize: Math.max(totalRows.value, rows.value.length, 1000),
    });
    return result.items;
  }

  async function selectAllMatching(): Promise<void> {
    const seq = ++selectAllSeq;
    selectingAll.value = true;
    try {
      const matched = await resolveAllMatchingRows();
      if (seq !== selectAllSeq) {
        return;
      }
      selectedRows.value = matched;
      await applyGridCheckboxState(
        new Set(matched.map((row) => getRowKey(row))),
      );
    } finally {
      if (seq === selectAllSeq) {
        selectingAll.value = false;
      }
    }
  }

  async function selectLoadedRows(): Promise<void> {
    ++selectAllSeq;
    selectingAll.value = false;
    selectedRows.value = [...rows.value];
    await applyGridCheckboxState(
      new Set(rows.value.map((row) => getRowKey(row))),
    );
  }

  async function invertLoadedSelection(): Promise<void> {
    ++selectAllSeq;
    selectingAll.value = false;
    const currentKeys = new Set(
      selectedRows.value.map((row) => getRowKey(row)),
    );
    const loadedKeys = new Set(rows.value.map((row) => getRowKey(row)));
    const outsideLoaded = selectedRows.value.filter(
      (row) => !loadedKeys.has(getRowKey(row)),
    );
    const toggledLoaded = rows.value.filter(
      (row) => !currentKeys.has(getRowKey(row)),
    );
    selectedRows.value = [...outsideLoaded, ...toggledLoaded];
    await applyGridCheckboxState(
      new Set(toggledLoaded.map((row) => getRowKey(row))),
    );
  }

  async function clearSelection() {
    ++selectAllSeq;
    selectingAll.value = false;
    const grid = gridRef.value?.getGrid();
    if (grid) {
      await grid.clearCheckboxRow();
    }
    selectedRows.value = [];
  }

  async function toggleHeaderCheckbox(nextChecked: boolean): Promise<void> {
    if (selectingAll.value) {
      return;
    }
    await (nextChecked ? selectAllMatching() : clearSelection());
  }

  function onCheckboxChange() {
    syncSelection();
  }

  return {
    clearSelection,
    headerCheckboxState,
    invertLoadedSelection,
    onCheckboxChange,
    selectAllMatching,
    selectedCount,
    selectedKeys,
    selectedRows,
    selectingAll,
    selectLoadedRows,
    syncSelection,
    toggleHeaderCheckbox,
  };
}
