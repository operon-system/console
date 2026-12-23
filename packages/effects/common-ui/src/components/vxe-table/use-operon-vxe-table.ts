import type { VxeGridProps } from 'vxe-table';

import type { ComputedRef, Ref } from 'vue';

import type { TableRowActionGroup } from '../table-actions';
import type { TableFilterField } from '../table-filter';
import type {
  OperonVxeGridExpose,
  VxeColumnFixed,
  VxeSortOption,
  VxeTableDensity,
  VxeViewMode,
} from './types';

import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue';

import { getNextFacetFilterValues } from '../table-filter';
import { attachVxeCheckboxHeaderBinding } from './use-vxe-checkbox-header';
import { useVxeColumns } from './use-vxe-columns';
import { useVxeContextMenu } from './use-vxe-context-menu';
import { useVxeEditing } from './use-vxe-editing';
import { useVxeSelection } from './use-vxe-selection';
import {
  normalizeVxeCheckboxColumns,
  projectVxeGridColumns,
  readPersistedVxeState,
  writePersistedVxeState,
} from './vxe-column-projection';
import {
  buildVxeBulkSelectionContextGroup,
  buildVxeHeaderContextActions,
  resolveVxeColumnTitle,
} from './vxe-header-actions';

export interface VxeColumnToggleConfig {
  field: string;
  hideable?: boolean;
  title: string;
}

export interface VxePageFetchParams {
  filters: Record<string, string[]>;
  keyword: string;
  page: number;
  pageSize: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface VxePageFetchResult<TRow> {
  facetCounts?: Record<string, Map<string, number>>;
  items: TRow[];
  total: number;
}

export interface VxeRowActionContext<
  TRow extends Record<string, any> = Record<string, any>,
> {
  isRowDirty: (row: TRow) => boolean;
  onDeleteRow: (row: TRow) => void;
  onRevertRow: (row: TRow) => void;
  onSaveRow: (row: TRow) => void;
  row: TRow;
}

export interface VxeBulkActionContext<
  TRow extends Record<string, any> = Record<string, any>,
> {
  batchUpdate: (updater: (row: TRow) => TRow) => Promise<boolean>;
  clearSelection: () => Promise<void>;
  deleteSelected: () => Promise<boolean>;
  selectedRows: TRow[];
}

export interface UseOperonVxeTableOptions<
  TRow extends Record<string, any> = Record<string, any>,
> {
  autoFetch?: boolean;
  bulkActions?:
    | ((ctx: VxeBulkActionContext<TRow>) => TableRowActionGroup[])
    | ComputedRef<TableRowActionGroup[]>
    | TableRowActionGroup[];
  columns: ComputedRef<VxeColumnToggleConfig[]> | VxeColumnToggleConfig[];
  createGridOptions: (ctx: {
    data: TRow[];
    density: VxeTableDensity;
    isRowDirty: (row: TRow) => boolean;
    loading: boolean;
    onCellChange: () => void;
    onDeleteRow: (row: TRow) => void;
    onRevertRow: (row: TRow) => void;
    onSaveRow: (row: TRow) => void;
  }) => VxeGridProps<TRow>;
  defaultColumnFixed?: Record<string, VxeColumnFixed>;
  defaultColumnVisibility?: Record<string, boolean>;
  defaultContextMenu?: boolean;
  defaultDensity?: VxeTableDensity;
  defaultInfiniteScroll?: boolean;
  defaultPageSize?: number;
  defaultViewMode?: VxeViewMode;
  deleteBatch?: (rows: TRow[]) => Promise<void>;
  deleteRow?: (row: TRow) => Promise<void>;
  exportFilename?: string;
  fetchAll?: (
    params: Omit<VxePageFetchParams, 'page' | 'pageSize'>,
  ) => Promise<TRow[]>;
  fetchPage: (params: VxePageFetchParams) => Promise<VxePageFetchResult<TRow>>;
  filterFields?: ComputedRef<TableFilterField[]> | TableFilterField[];
  gridRef: Ref<null | OperonVxeGridExpose<TRow>>;
  resolveRowActions?: (ctx: VxeRowActionContext<TRow>) => TableRowActionGroup[];
  rowKey?: keyof TRow & string;
  saveBatch?: (rows: TRow[]) => Promise<TRow[]>;
  saveRow?: (row: TRow) => Promise<TRow>;
  storageKey?: string;
}

export function useOperonVxeTable<
  TRow extends Record<string, any> = Record<string, any>,
>(options: UseOperonVxeTableOptions<TRow>) {
  const rowKey = options.rowKey ?? ('id' as keyof TRow & string);
  const savedState = readPersistedVxeState(options.storageKey);

  const rows = ref<TRow[]>([]) as Ref<TRow[]>;
  const searchQuery = ref('');
  const currentPage = ref(1);
  const pageSize = ref(savedState?.pageSize ?? options.defaultPageSize ?? 50);
  const totalRows = ref(0);
  const loading = ref(false);
  const loadingMore = ref(false);
  const maximized = ref(false);
  const sortField = ref<string | undefined>();
  const sortOrder = ref<'asc' | 'desc' | undefined>();
  let fetchSeq = 0;
  let hasAppliedInitialColumnState = false;
  let lastGridInstance: unknown = null;
  const infiniteScroll = ref(
    savedState?.infiniteScroll ?? options.defaultInfiniteScroll ?? true,
  );
  const density = ref<VxeTableDensity>(
    savedState?.density ?? options.defaultDensity ?? 'normal',
  );
  const explicitViewMode = ref<null | VxeViewMode>(
    savedState?.viewMode === 'card' || savedState?.viewMode === 'table'
      ? savedState.viewMode
      : null,
  );
  const viewMode = ref<VxeViewMode>(
    explicitViewMode.value ?? options.defaultViewMode ?? 'table',
  );
  const facetCounts = ref<Record<string, Map<string, number>>>({});
  const selectedFilters = reactive<Record<string, string[]>>({});

  const {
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
  } = useVxeColumns<TRow>({
    columns: options.columns,
    defaultColumnFixed: options.defaultColumnFixed,
    defaultColumnVisibility: options.defaultColumnVisibility,
    gridRef: options.gridRef,
    savedState,
  });

  const resolvedFilterFields = computed<TableFilterField[]>(() => {
    const src = options.filterFields;
    if (!src) {
      return [];
    }
    return Array.isArray(src) ? src : src.value;
  });

  const loadedCount = computed(() => rows.value.length);

  function getRowKey(row: TRow): string {
    return String(row[rowKey] ?? '');
  }

  function getQueryParams(): Omit<VxePageFetchParams, 'page' | 'pageSize'> {
    return {
      filters: { ...selectedFilters },
      keyword: searchQuery.value,
      sortBy: sortField.value,
      sortOrder: sortOrder.value,
    };
  }

  const {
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
    toggleHeaderCheckbox,
  } = useVxeSelection<TRow>({
    fetchAll: options.fetchAll,
    fetchPage: options.fetchPage,
    getQueryParams,
    getRowKey,
    gridRef: options.gridRef,
    rows,
    totalRows,
  });

  const {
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
  } = useVxeEditing<TRow>({
    clearSelection,
    deleteBatch: options.deleteBatch,
    deleteRow: options.deleteRow,
    getRowKey,
    gridRef: options.gridRef,
    infiniteScroll,
    loading,
    reloadFirstPage: () => loadPage(),
    saveBatch: options.saveBatch,
    saveRow: options.saveRow,
    selectedRows,
    setFirstPage: () => {
      currentPage.value = 1;
    },
  });

  async function applyHeaderSort(
    field: string,
    order: 'asc' | 'desc' | null,
  ): Promise<void> {
    const grid = options.gridRef.value?.getGrid();
    if (grid) {
      await (order ? grid.sort(field, order) : grid.clearSort());
    }
    onSortChange({ field, order });
  }

  const contextMenu = useVxeContextMenu<TRow>({
    enabled: savedState?.contextMenu ?? options.defaultContextMenu ?? true,
    resolveActions: (row) => {
      const rowGroups = options.resolveRowActions
        ? options.resolveRowActions({
            isRowDirty,
            onDeleteRow: (target) => void handleDeleteRow(target),
            onRevertRow: (target) => void handleRevertRow(target),
            onSaveRow: (target) => void handleSaveRow(target),
            row,
          })
        : [];
      const selectionGroup = options.bulkActions
        ? buildVxeBulkSelectionContextGroup({
            bulkActions: bulkActions.value,
            onClearSelection: () => void clearSelection(),
            selectedCount: selectedRows.value.length,
          })
        : null;
      return selectionGroup ? [selectionGroup, ...rowGroups] : rowGroups;
    },
    resolveHeaderActions: (column) =>
      buildVxeHeaderContextActions(column, {
        columnFixed,
        hasCustomColumnOrder: hasCustomColumnOrder.value,
        onApplySort: (field, order) => void applyHeaderSort(field, order),
        onReorderColumns: reorderColumns,
        onResetColumns: () => void resetColumns(),
        onToggleColumn: (field, visible) => void toggleColumn(field, visible),
        onToggleColumnFixed: (field, fixed) =>
          void toggleColumnFixed(field, fixed),
        toolbarColumns: toolbarColumns.value,
      }),
    resolveHeaderTitle: (column) =>
      resolveVxeColumnTitle(column, toolbarColumns.value),
  });

  watch(
    [
      contextMenu.enabled,
      density,
      explicitViewMode,
      infiniteScroll,
      pageSize,
      columnOrder,
      () => ({ ...columnFixed }),
      () => ({ ...columnVisibility }),
    ],
    ([
      nextContextMenu,
      nextDensity,
      nextExplicitViewMode,
      nextInfiniteScroll,
      nextPageSize,
      nextOrder,
      nextFixed,
      nextVisibility,
    ]) => {
      writePersistedVxeState(options.storageKey, {
        columnFixed: nextFixed,
        columnOrder: nextOrder,
        columnVisibility: nextVisibility,
        contextMenu: nextContextMenu,
        density: nextDensity,
        infiniteScroll: nextInfiniteScroll,
        pageSize: nextPageSize,
        ...(nextExplicitViewMode ? { viewMode: nextExplicitViewMode } : {}),
      });
    },
  );

  async function loadPage(
    silent = false,
    preserveSelection = silent,
  ): Promise<void> {
    const seq = ++fetchSeq;
    if (!silent) {
      loading.value = true;
    }
    loadingMore.value = false;
    const preserveInfiniteWindow = silent && infiniteScroll.value;
    const requestPage = preserveInfiniteWindow ? 1 : currentPage.value;
    const requestPageSize = preserveInfiniteWindow
      ? currentPage.value * pageSize.value
      : pageSize.value;
    try {
      const result = await options.fetchPage({
        filters: { ...selectedFilters },
        keyword: searchQuery.value,
        page: requestPage,
        pageSize: requestPageSize,
        sortBy: sortField.value,
        sortOrder: sortOrder.value,
      });
      if (seq !== fetchSeq) {
        return;
      }
      const maxPage = Math.max(
        1,
        Math.ceil(result.total / Math.max(1, pageSize.value)),
      );
      if (!infiniteScroll.value && currentPage.value > maxPage) {
        currentPage.value = maxPage;
        if (result.items.length === 0 && result.total > 0) {
          return loadPage(silent, preserveSelection);
        }
      }
      rows.value = result.items;
      totalRows.value = result.total;
      if (result.facetCounts) {
        facetCounts.value = result.facetCounts;
      }
      await nextTick();
      if (seq !== fetchSeq) {
        return;
      }
      const grid = options.gridRef.value?.getGrid();
      if (grid) {
        if (grid !== lastGridInstance) {
          lastGridInstance = grid;
          hasAppliedInitialColumnState = false;
        }
        await grid.reloadData(result.items);
        if (seq !== fetchSeq) {
          return;
        }
        if (!silent && !hasAppliedInitialColumnState) {
          hasAppliedInitialColumnState = true;
          await applyPersistedColumnState();
          if (seq !== fetchSeq) {
            return;
          }
        }
        if (preserveSelection && selectedRows.value.length > 0) {
          const retainedKeys = new Set(
            selectedRows.value.map((item) => getRowKey(item)),
          );
          const resultByKey = new Map(
            result.items.map((item) => [getRowKey(item), item]),
          );
          const allLoaded = result.items.length >= result.total;
          const retainedRows = allLoaded
            ? result.items.filter((item) => retainedKeys.has(getRowKey(item)))
            : selectedRows.value.map(
                (item) => resultByKey.get(getRowKey(item)) ?? item,
              );
          const retainedInView = result.items.filter((item) =>
            retainedKeys.has(getRowKey(item)),
          );
          if (retainedInView.length > 0) {
            await grid.setCheckboxRow(retainedInView, true);
            if (seq !== fetchSeq) {
              return;
            }
          }
          selectedRows.value = retainedRows;
        } else {
          selectedRows.value = [];
        }
      } else if (!preserveSelection) {
        selectedRows.value = [];
      }
      syncDirtyState();
    } finally {
      if (seq === fetchSeq) {
        loading.value = false;
      }
    }
    void fillViewport();
  }

  /**
   * Keep the scroll body overflowing so infinite scroll stays reachable.
   *
   * `loadMore` is driven by the table's bottom-boundary event, which can only
   * fire when the body actually scrolls. If the first page is shorter than the
   * viewport there is no scrollbar, so the event never fires and every row past
   * the first page is unreachable. Pull pages until the body overflows.
   */
  async function fillViewport(maxRounds = 10): Promise<void> {
    if (!infiniteScroll.value) {
      return;
    }
    for (let round = 0; round < maxRounds; round += 1) {
      if (rows.value.length >= totalRows.value) {
        return;
      }
      const body = getScrollBody();
      if (!body) {
        return;
      }
      // A zero-height body means layout is not available yet (hidden tab,
      // detached DOM, jsdom). Measuring it would always look "not overflowing"
      // and pull every page, so bail out and let the boundary event drive.
      if (body.clientHeight <= 0) {
        return;
      }
      if (body.scrollHeight > body.clientHeight + 1) {
        return;
      }
      const before = rows.value.length;
      await loadMore();
      if (rows.value.length === before) {
        return;
      }
    }
  }

  function getScrollBody(): HTMLElement | null {
    const root = options.gridRef.value?.getGrid()?.getEl();
    return (
      root?.querySelector<HTMLElement>('.vxe-table--body-inner-wrapper') ?? null
    );
  }

  function refresh() {
    if (infiniteScroll.value) {
      currentPage.value = 1;
    }
    return loadPage();
  }

  async function loadMore(): Promise<void> {
    if (
      !infiniteScroll.value ||
      loading.value ||
      loadingMore.value ||
      saving.value ||
      rows.value.length >= totalRows.value
    ) {
      return;
    }
    const seq = fetchSeq;
    loadingMore.value = true;
    const nextPage = currentPage.value + 1;
    try {
      const result = await options.fetchPage({
        filters: { ...selectedFilters },
        keyword: searchQuery.value,
        page: nextPage,
        pageSize: pageSize.value,
        sortBy: sortField.value,
        sortOrder: sortOrder.value,
      });
      if (seq !== fetchSeq) {
        return;
      }
      if (result.items.length === 0) {
        totalRows.value = rows.value.length;
        return;
      }
      currentPage.value = nextPage;
      totalRows.value = result.total;
      if (result.facetCounts) {
        facetCounts.value = result.facetCounts;
      }
      const existingKeys = new Set(rows.value.map((item) => getRowKey(item)));
      const merged = [
        ...rows.value,
        ...result.items.filter((item) => !existingKeys.has(getRowKey(item))),
      ];
      rows.value = merged;
      await nextTick();
      if (seq !== fetchSeq) {
        return;
      }
      syncDirtyState();
      const grid = options.gridRef.value?.getGrid();
      if (grid && selectedKeys.value.size > 0) {
        const resultByKey = new Map(
          result.items.map((item) => [getRowKey(item), item]),
        );
        selectedRows.value = selectedRows.value.map(
          (item) => resultByKey.get(getRowKey(item)) ?? item,
        );
        const retainedInView = merged.filter((item) =>
          selectedKeys.value.has(getRowKey(item)),
        );
        if (retainedInView.length > 0) {
          await grid.setCheckboxRow(retainedInView, true);
        }
      }
    } finally {
      if (seq === fetchSeq) {
        loadingMore.value = false;
      }
    }
  }

  function onScrollBoundary(params: { isBottom?: boolean }) {
    if (params.isBottom) {
      void loadMore();
    }
  }

  function setSearchQuery(value: string) {
    searchQuery.value = value;
    currentPage.value = 1;
    void loadPage();
  }

  function toggleFilter(columnId: string, value: string) {
    selectedFilters[columnId] = getNextFacetFilterValues(
      selectedFilters[columnId],
      value,
    );
    currentPage.value = 1;
    void loadPage();
  }

  function clearFilterField(columnId: string) {
    selectedFilters[columnId] = [];
    currentPage.value = 1;
    void loadPage();
  }

  function onSortChange(params: {
    field?: string;
    order?: '' | 'asc' | 'desc' | null;
  }) {
    const nextOrder =
      params.order === 'asc' || params.order === 'desc'
        ? params.order
        : undefined;
    sortField.value = nextOrder ? params.field : undefined;
    sortOrder.value = nextOrder;
    currentPage.value = 1;
    void loadPage(false, true);
  }

  function applyFacetPreset(columnId?: string, value?: string) {
    for (const key of Object.keys(selectedFilters)) {
      selectedFilters[key] = [];
    }
    if (columnId && value) {
      selectedFilters[columnId] = [value];
    }
    currentPage.value = 1;
    void loadPage();
  }

  function clearAllFilters() {
    searchQuery.value = '';
    for (const key of Object.keys(selectedFilters)) {
      selectedFilters[key] = [];
    }
    currentPage.value = 1;
    void loadPage();
  }

  function setCurrentPage(page: number) {
    currentPage.value = page;
    void loadPage(false, true);
  }

  function setPageSize(size: number) {
    pageSize.value = size;
    currentPage.value = 1;
    void loadPage(false, true);
  }

  async function exportCsv() {
    const grid = options.gridRef.value?.getGrid();
    if (!grid) {
      return;
    }
    await grid.exportData({
      filename: options.exportFilename ?? 'export',
      type: 'csv',
    });
  }

  function toggleMaximize() {
    maximized.value = !maximized.value;
  }

  function toggleInfiniteScroll() {
    infiniteScroll.value = !infiniteScroll.value;
    currentPage.value = 1;
    void loadPage();
  }

  function setDensity(nextDensity: VxeTableDensity) {
    density.value = nextDensity;
  }

  function setViewMode(nextMode: VxeViewMode) {
    explicitViewMode.value = nextMode;
    viewMode.value = nextMode;
  }

  function toggleViewMode() {
    setViewMode(viewMode.value === 'card' ? 'table' : 'card');
  }

  function isRowSelected(row: TRow): boolean {
    return selectedKeys.value.has(getRowKey(row));
  }

  async function toggleRowSelection(row: TRow): Promise<void> {
    const key = getRowKey(row);
    const exists = selectedKeys.value.has(key);
    selectedRows.value = exists
      ? selectedRows.value.filter((item) => getRowKey(item) !== key)
      : [...selectedRows.value, row];
    const grid = options.gridRef.value?.getGrid();
    if (grid) {
      await grid.setCheckboxRow(row, !exists);
    }
  }

  watch(
    () => options.gridRef.value?.getGrid(),
    (grid) => {
      if (!grid || grid === lastGridInstance) {
        return;
      }
      lastGridInstance = grid;
      hasAppliedInitialColumnState = false;
      void nextTick().then(async () => {
        const current = options.gridRef.value?.getGrid();
        if (!current || current !== grid) {
          return;
        }
        hasAppliedInitialColumnState = true;
        await applyPersistedColumnState();
        if (
          sortField.value &&
          sortOrder.value &&
          typeof current.sort === 'function'
        ) {
          await current.sort(sortField.value, sortOrder.value);
        }
        if (
          selectedKeys.value.size > 0 &&
          rows.value.length > 0 &&
          typeof current.setCheckboxRow === 'function'
        ) {
          const retained = rows.value.filter((item) =>
            selectedKeys.value.has(getRowKey(item)),
          );
          if (retained.length > 0) {
            await current.setCheckboxRow(retained, true);
          }
        }
      });
    },
  );

  if (options.autoFetch !== false) {
    onMounted(() => {
      void loadPage();
    });
  }

  const EMPTY_DATA = [] as TRow[];

  const gridStructure = computed(() => {
    const baseOptions = options.createGridOptions({
      data: EMPTY_DATA,
      density: density.value,
      isRowDirty,
      loading: false,
      onCellChange,
      onDeleteRow: (row) => void handleDeleteRow(row),
      onRevertRow: (row) => void handleRevertRow(row),
      onSaveRow: (row) => void handleSaveRow(row),
    });
    const columnsWithCheckbox = normalizeVxeCheckboxColumns(
      baseOptions.columns,
    );
    const hasRowMenu = Boolean(
      options.resolveRowActions || options.bulkActions,
    );
    const defaultMenuConfig = hasRowMenu
      ? contextMenu.menuConfig.value
      : {
          ...contextMenu.menuConfig.value,
          enabled: false,
        };
    const checkboxConfig = attachVxeCheckboxHeaderBinding(
      {
        highlight: true,
        isShiftKey: true,
        range: true,
        ...baseOptions.checkboxConfig,
      },
      {
        clearSelection,
        headerCheckboxState,
        invertLoadedSelection,
        loadedCount,
        selectAllMatching,
        selectedCount,
        selectingAll,
        selectLoadedRows,
        toggleHeaderCheckbox,
        totalRows,
      },
    );
    return {
      baseOptions,
      checkboxConfig,
      columns: projectVxeGridColumns(
        columnsWithCheckbox,
        orderedResolvedColumns.value,
        columnVisibility,
        columnFixed,
      ),
      menuConfig: baseOptions.menuConfig ?? defaultMenuConfig,
      virtualYConfig: {
        enabled: true,
        gt: 50,
        ...baseOptions.virtualYConfig,
      },
    };
  });

  const gridOptions = computed(() => {
    const struct = gridStructure.value;
    const next: VxeGridProps<TRow> = {
      ...struct.baseOptions,
      checkboxConfig: struct.checkboxConfig,
      columns: struct.columns,
      data: rows.value,
      loading: loading.value || saving.value,
      virtualYConfig: struct.virtualYConfig,
    };
    if (struct.menuConfig) {
      next.menuConfig = struct.menuConfig;
    }
    return next;
  });

  const bulkActions = computed<TableRowActionGroup[]>(() => {
    const src = options.bulkActions;
    if (!src) {
      return [];
    }
    if (typeof src === 'function') {
      return src({
        batchUpdate,
        clearSelection,
        deleteSelected,
        selectedRows: selectedRows.value,
      });
    }
    return Array.isArray(src) ? src : src.value;
  });

  const sortOptions = computed<VxeSortOption[]>(() =>
    (gridStructure.value.columns ?? []).flatMap((col) => {
      if (!('sortable' in col) || !col.sortable || !col.field) {
        return [];
      }
      const field = String(col.field);
      return [
        {
          field,
          title:
            resolveVxeColumnTitle(
              { field, title: col.title } as Parameters<
                typeof resolveVxeColumnTitle
              >[0],
              toolbarColumns.value,
            ) || field,
        },
      ];
    }),
  );

  const hasMore = computed(() => loadedCount.value < totalRows.value);

  const isFiltered = computed(
    () =>
      Boolean(searchQuery.value.trim()) ||
      Object.values(selectedFilters).some((vals) => vals.length > 0),
  );

  return {
    applyFacetPreset,
    batchUpdate,
    bulkActions,
    clearAllFilters,
    clearFilterField,
    clearSelection,
    columnFixed,
    columnOrder,
    columnVisibility,
    contextMenuEnabled: contextMenu.enabled,
    currentPage,
    deleteRow: handleDeleteRow,
    deleteSelected,
    density,
    dirtyCount,
    discardChanges,
    exportCsv,
    explicitViewMode,
    facetCounts,
    filterFields: resolvedFilterFields,
    gridOptions,
    hasCustomColumnOrder,
    hasExtraFilters: computed(() => Boolean(searchQuery.value.trim())),
    hasMore,
    headerCheckboxState,
    infiniteScroll,
    invertLoadedSelection,
    isFiltered,
    isRowDirty,
    isRowSelected,
    loadedCount,
    loading: computed(() => loading.value || saving.value),
    loadingMore,
    loadMore,
    loadPage,
    maximized,
    onCellChange,
    onCheckboxChange,
    onEditClosed,
    onScrollBoundary,
    onSortChange,
    pageSize,
    refresh,
    reorderColumns,
    resetColumns,
    revertRow: handleRevertRow,
    saveChanges,
    saveRow: handleSaveRow,
    saving,
    searchQuery,
    selectAllMatching,
    selectedCount,
    selectedFilters,
    selectedRows,
    selectingAll,
    selectLoadedRows,
    setCurrentPage,
    setDensity,
    setPageSize,
    setSearchQuery,
    setViewMode,
    silentRefresh: (resetPage = false) => {
      if (resetPage) {
        currentPage.value = 1;
      }
      return loadPage(true);
    },
    sortField,
    sortOptions,
    sortOrder,
    syncDirtyState,
    toggleColumn,
    toggleColumnFixed,
    toggleContextMenu: contextMenu.toggle,
    toggleFilter,
    toggleHeaderCheckbox,
    toggleInfiniteScroll,
    toggleMaximize,
    toggleRowSelection,
    toggleViewMode,
    toolbarColumns,
    totalRows,
    viewMode,
  };
}
