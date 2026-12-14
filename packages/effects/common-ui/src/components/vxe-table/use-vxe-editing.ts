import type { Ref } from 'vue';

import type { OperonVxeGridExpose } from './types';

import { computed, nextTick, ref } from 'vue';

export interface UseVxeEditingOptions<TRow extends Record<string, any>> {
  clearSelection: () => Promise<void>;
  deleteBatch?: (rows: TRow[]) => Promise<void>;
  deleteRow?: (row: TRow) => Promise<void>;
  getRowKey: (row: TRow) => string;
  gridRef: Ref<null | OperonVxeGridExpose<TRow>>;
  infiniteScroll: Ref<boolean>;
  loading: Ref<boolean>;
  reloadFirstPage: () => Promise<void>;
  saveBatch?: (rows: TRow[]) => Promise<TRow[]>;
  saveRow?: (row: TRow) => Promise<TRow>;
  selectedRows: Ref<TRow[]>;
  setFirstPage: () => void;
}

/**
 * Owns inline dirty tracking, row validation, single/batch save, revert, and delete mutations.
 */
export function useVxeEditing<TRow extends Record<string, any>>(
  options: UseVxeEditingOptions<TRow>,
) {
  const {
    clearSelection,
    getRowKey,
    gridRef,
    infiniteScroll,
    loading,
    reloadFirstPage,
    selectedRows,
    setFirstPage,
  } = options;

  const saving = ref(false);
  const dirtyRowKeys = ref<Set<string>>(new Set());
  const dirtyCount = computed(() => dirtyRowKeys.value.size);

  function syncDirtyState(): number {
    const grid = gridRef.value?.getGrid();
    if (!grid) {
      dirtyRowKeys.value = new Set();
      return 0;
    }
    const updateRecords = grid.getUpdateRecords() as TRow[];
    const nextKeys = new Set(updateRecords.map((item) => getRowKey(item)));
    dirtyRowKeys.value = nextKeys;
    return nextKeys.size;
  }

  function isRowDirty(row: TRow): boolean {
    if (dirtyRowKeys.value.has(getRowKey(row))) {
      return true;
    }
    return Boolean(gridRef.value?.getGrid()?.isUpdateByRow(row));
  }

  function onCellChange() {
    void nextTick().then(() => {
      syncDirtyState();
    });
  }

  function onEditClosed() {
    syncDirtyState();
  }

  async function handleSaveRow(row: TRow): Promise<boolean> {
    const grid = gridRef.value?.getGrid();
    if (!options.saveRow || !grid || !grid.isUpdateByRow(row)) {
      return false;
    }
    const errMap = await grid.validate(row);
    if (errMap) {
      return false;
    }
    saving.value = true;
    try {
      const saved = await options.saveRow(row);
      await grid.reloadRow(row, saved);
      syncDirtyState();
      return true;
    } finally {
      saving.value = false;
    }
  }

  async function persistBatchRows(
    targetRows: TRow[],
    payloadRows: TRow[],
    clearSelectedAfterSave = false,
  ): Promise<boolean> {
    const grid = gridRef.value?.getGrid();
    if (!options.saveBatch || !grid || targetRows.length === 0) {
      return false;
    }
    const errMap = await grid.validate(targetRows);
    if (errMap) {
      return false;
    }
    saving.value = true;
    try {
      const savedRows = await options.saveBatch(payloadRows);
      const savedByKey = new Map(
        savedRows.map((item) => [getRowKey(item), item]),
      );
      for (const [index, origRow] of targetRows.entries()) {
        const fallback = payloadRows[index] ?? origRow;
        const saved = savedByKey.get(getRowKey(origRow)) ?? fallback;
        await grid.reloadRow(origRow, saved);
      }
      if (clearSelectedAfterSave) {
        await clearSelection();
      }
      syncDirtyState();
      return true;
    } finally {
      saving.value = false;
    }
  }

  async function saveChanges(): Promise<boolean> {
    const grid = gridRef.value?.getGrid();
    if (!options.saveBatch || !grid) {
      return false;
    }
    const dirtyRows = grid.getUpdateRecords() as TRow[];
    if (dirtyRows.length === 0) {
      syncDirtyState();
      return false;
    }
    return persistBatchRows(dirtyRows, dirtyRows);
  }

  async function handleRevertRow(row: TRow) {
    const grid = gridRef.value?.getGrid();
    if (!grid || !grid.isUpdateByRow(row)) {
      return;
    }
    await grid.revertData(row);
    syncDirtyState();
  }

  async function discardChanges() {
    const grid = gridRef.value?.getGrid();
    if (!grid) {
      return;
    }
    await grid.revertData();
    syncDirtyState();
  }

  async function runDeleteAndReload(task: () => Promise<void>) {
    loading.value = true;
    try {
      await task();
    } finally {
      loading.value = false;
    }
    if (infiniteScroll.value) {
      setFirstPage();
    }
    await reloadFirstPage();
  }

  async function handleDeleteRow(row: TRow) {
    const deleteRow = options.deleteRow;
    if (!deleteRow) {
      return;
    }
    await runDeleteAndReload(() => deleteRow(row));
  }

  async function batchUpdate(updater: (row: TRow) => TRow): Promise<boolean> {
    const targets = selectedRows.value;
    if (
      !options.saveBatch ||
      !gridRef.value?.getGrid() ||
      targets.length === 0
    ) {
      return false;
    }
    return persistBatchRows(
      targets,
      targets.map((row) => updater(row)),
      true,
    );
  }

  async function deleteSelected(): Promise<boolean> {
    const deleteBatch = options.deleteBatch;
    const targets = selectedRows.value;
    if (!deleteBatch || targets.length === 0) {
      return false;
    }
    await runDeleteAndReload(() => deleteBatch(targets));
    return true;
  }

  return {
    batchUpdate,
    deleteSelected,
    dirtyCount,
    discardChanges,
    handleDeleteRow,
    handleRevertRow,
    handleSaveRow,
    isRowDirty,
    onCellChange,
    onEditClosed,
    saveChanges,
    saving,
    syncDirtyState,
  };
}
