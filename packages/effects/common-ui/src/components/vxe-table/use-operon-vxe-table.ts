import type { VxeGridProps, VxeTableDefines } from 'vxe-table';

import type { ComputedRef, Ref } from 'vue';

import type { TableRowActionGroup } from '../table-actions';
import type { TableFilterField } from '../table-filter';
import type {
  OperonVxeGridExpose,
  VxeColumnFixed,
  VxeShadcnColumnOption,
  VxeTableDensity,
} from './types';

import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue';

import { $t } from '@operon/locales';

import {
  ArrowDown,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUp,
  EyeOff,
  ListChecks,
  RotateCcw,
  X,
} from '@lucide/vue';

import { filterVisibleActionGroups } from '../table-actions';
import { getNextFacetFilterValues } from '../table-filter';
import { resolveClientVxeFetchAll } from './client-fetch';
import { attachVxeCheckboxHeaderBinding } from './use-vxe-checkbox-header';
import { useVxeContextMenu } from './use-vxe-context-menu';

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

interface PersistedVxeState {
  columnFixed?: Record<string, VxeColumnFixed>;
  columnOrder?: string[];
  columnVisibility?: Record<string, boolean>;
  contextMenu?: boolean;
  density?: VxeTableDensity;
  infiniteScroll?: boolean;
  pageSize?: number;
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

function readPersistedVxeState(key?: string): null | PersistedVxeState {
  if (!key || typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as PersistedVxeState) : null;
  } catch {
    return null;
  }
}

function writePersistedVxeState(
  key: string | undefined,
  payload: PersistedVxeState,
): void {
  if (!key || typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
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
  const saving = ref(false);
  const selectingAll = ref(false);
  const maximized = ref(false);
  const sortField = ref<string | undefined>();
  const sortOrder = ref<'asc' | 'desc' | undefined>();
  let fetchSeq = 0;
  let selectAllSeq = 0;
  const infiniteScroll = ref(
    savedState?.infiniteScroll ?? options.defaultInfiniteScroll ?? true,
  );
  const density = ref<VxeTableDensity>(
    savedState?.density ?? options.defaultDensity ?? 'normal',
  );
  const dirtyRowKeys = ref<Set<string>>(new Set());
  const selectedRows = ref<TRow[]>([]) as Ref<TRow[]>;
  const facetCounts = ref<Record<string, Map<string, number>>>({});
  const selectedFilters = reactive<Record<string, string[]>>({});
  const columnOrder = ref<string[]>(savedState?.columnOrder ?? []);
  const columnFixed = reactive<Record<string, VxeColumnFixed>>({
    ...options.defaultColumnFixed,
    ...savedState?.columnFixed,
  });
  const columnVisibility = reactive<Record<string, boolean>>({
    ...options.defaultColumnVisibility,
    ...savedState?.columnVisibility,
  });

  const resolvedFilterFields = computed<TableFilterField[]>(() => {
    const src = options.filterFields;
    if (!src) {
      return [];
    }
    return Array.isArray(src) ? src : src.value;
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

  const dirtyCount = computed(() => dirtyRowKeys.value.size);
  const loadedCount = computed(() => rows.value.length);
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

  function buildBulkSelectionGroup(): null | TableRowActionGroup {
    if (selectedRows.value.length === 0 || !options.bulkActions) {
      return null;
    }
    const visibleBulkGroups = filterVisibleActionGroups(bulkActions.value);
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
                  onSelect: () => void clearSelection(),
                },
              ],
            },
          ],
          icon: ListChecks,
          id: 'bulk-selection',
          label: $t('common.table.selectedCount', {
            count: selectedRows.value.length,
          }),
        },
      ],
    };
  }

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

  function resolveColumnTitle(
    column: VxeTableDefines.ColumnInfo<TRow>,
  ): string | undefined {
    const rawTitle = column.title ? String(column.title) : undefined;
    const field = column.field;
    if (!field) {
      return rawTitle;
    }
    return (
      toolbarColumns.value.find((col) => col.field === field)?.title ||
      rawTitle ||
      field
    );
  }

  function buildHeaderContextActions(
    column: VxeTableDefines.ColumnInfo<TRow>,
  ): TableRowActionGroup[] {
    const field = column.field;
    if (!field) {
      return [];
    }
    const colOption = toolbarColumns.value.find((col) => col.field === field);
    const currentFixed = columnFixed[field] ?? column.fixed ?? null;
    const visibleDataCols = toolbarColumns.value.filter(
      (col) => col.visible,
    ).length;
    const canHide = colOption
      ? colOption.hideable !== false && visibleDataCols > 1
      : false;
    const canResetColumns =
      hasCustomColumnOrder.value ||
      toolbarColumns.value.some((col) => !col.visible || Boolean(col.fixed));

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
            onSelect: () => void applyHeaderSort(field, 'asc'),
          },
          {
            disabled: column.order === 'desc',
            icon: ArrowDown,
            id: 'sort-desc',
            label: $t('common.table.desc'),
            onSelect: () => void applyHeaderSort(field, 'desc'),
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
            onSelect: () => void toggleColumnFixed(field, 'left'),
          },
          {
            disabled: currentFixed === 'right',
            icon: ArrowRightToLine,
            id: 'pin-right',
            label: $t('common.table.pinRight'),
            onSelect: () => void toggleColumnFixed(field, 'right'),
          },
          {
            hidden: !currentFixed,
            icon: X,
            id: 'unpin-column',
            label: $t('common.table.unpinColumn'),
            onSelect: () => void toggleColumnFixed(field, null),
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
          onSelect: () => void toggleColumn(field, false),
        },
        {
          hidden: !canResetColumns,
          icon: RotateCcw,
          id: 'reset-columns',
          label: $t('common.table.resetColumns'),
          onSelect: () => void resetColumns(),
        },
      ],
    });

    return groups;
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
      const selectionGroup = buildBulkSelectionGroup();
      return selectionGroup ? [selectionGroup, ...rowGroups] : rowGroups;
    },
    resolveHeaderActions: buildHeaderContextActions,
    resolveHeaderTitle: resolveColumnTitle,
  });

  watch(
    [
      contextMenu.enabled,
      density,
      infiniteScroll,
      pageSize,
      columnOrder,
      () => ({ ...columnFixed }),
      () => ({ ...columnVisibility }),
    ],
    ([
      nextContextMenu,
      nextDensity,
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
      });
    },
    { deep: true },
  );

  function getRowKey(row: TRow): string {
    return String(row[rowKey] ?? '');
  }

  function syncDirtyState(): number {
    const grid = options.gridRef.value?.getGrid();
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
    return Boolean(options.gridRef.value?.getGrid()?.isUpdateByRow(row));
  }

  function syncSelection(): number {
    const grid = options.gridRef.value?.getGrid();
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
    const grid = options.gridRef.value?.getGrid();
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
    const queryParams: Omit<VxePageFetchParams, 'page' | 'pageSize'> = {
      filters: { ...selectedFilters },
      keyword: searchQuery.value,
      sortBy: sortField.value,
      sortOrder: sortOrder.value,
    };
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

  async function toggleHeaderCheckbox(nextChecked: boolean): Promise<void> {
    if (selectingAll.value) {
      return;
    }
    await (nextChecked ? selectAllMatching() : clearSelection());
  }

  function onCheckboxChange() {
    syncSelection();
  }

  async function clearSelection() {
    ++selectAllSeq;
    selectingAll.value = false;
    const grid = options.gridRef.value?.getGrid();
    if (grid) {
      await grid.clearCheckboxRow();
    }
    selectedRows.value = [];
  }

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
        await grid.reloadData(result.items);
        if (seq !== fetchSeq) {
          return;
        }
        if (!silent) {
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

  function onCellChange() {
    void nextTick().then(() => {
      syncDirtyState();
    });
  }

  function onEditClosed() {
    syncDirtyState();
  }

  async function handleSaveRow(row: TRow): Promise<boolean> {
    const grid = options.gridRef.value?.getGrid();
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

  async function saveChanges(): Promise<boolean> {
    const grid = options.gridRef.value?.getGrid();
    if (!options.saveBatch || !grid) {
      return false;
    }
    const dirtyRows = grid.getUpdateRecords() as TRow[];
    if (dirtyRows.length === 0) {
      syncDirtyState();
      return false;
    }
    const errMap = await grid.validate(dirtyRows);
    if (errMap) {
      return false;
    }
    saving.value = true;
    try {
      const savedRows = await options.saveBatch(dirtyRows);
      const savedByKey = new Map(
        savedRows.map((item) => [getRowKey(item), item]),
      );
      for (const row of dirtyRows) {
        const saved = savedByKey.get(getRowKey(row)) ?? row;
        await grid.reloadRow(row, saved);
      }
      syncDirtyState();
      return true;
    } finally {
      saving.value = false;
    }
  }

  async function handleRevertRow(row: TRow) {
    const grid = options.gridRef.value?.getGrid();
    if (!grid || !grid.isUpdateByRow(row)) {
      return;
    }
    await grid.revertData(row);
    syncDirtyState();
  }

  async function discardChanges() {
    const grid = options.gridRef.value?.getGrid();
    if (!grid) {
      return;
    }
    await grid.revertData();
    syncDirtyState();
  }

  async function handleDeleteRow(row: TRow) {
    if (!options.deleteRow) {
      return;
    }
    loading.value = true;
    try {
      await options.deleteRow(row);
    } finally {
      loading.value = false;
    }
    if (infiniteScroll.value) {
      currentPage.value = 1;
    }
    await loadPage();
  }

  async function batchUpdate(updater: (row: TRow) => TRow): Promise<boolean> {
    const grid = options.gridRef.value?.getGrid();
    const targets = selectedRows.value;
    if (!options.saveBatch || !grid || targets.length === 0) {
      return false;
    }
    const errMap = await grid.validate(targets);
    if (errMap) {
      return false;
    }
    saving.value = true;
    try {
      const updatedTargets = targets.map((row) => updater(row));
      const savedRows = await options.saveBatch(updatedTargets);
      const savedByKey = new Map(
        savedRows.map((item) => [getRowKey(item), item]),
      );
      for (const [index, origRow] of targets.entries()) {
        const saved =
          savedByKey.get(getRowKey(origRow)) ??
          updatedTargets[index] ??
          origRow;
        await grid.reloadRow(origRow, saved);
      }
      await clearSelection();
      syncDirtyState();
      return true;
    } finally {
      saving.value = false;
    }
  }

  async function deleteSelected(): Promise<boolean> {
    const targets = selectedRows.value;
    if (!options.deleteBatch || targets.length === 0) {
      return false;
    }
    loading.value = true;
    try {
      await options.deleteBatch(targets);
    } finally {
      loading.value = false;
    }
    if (infiniteScroll.value) {
      currentPage.value = 1;
    }
    await loadPage();
    return true;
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

  watch(
    () => options.gridRef.value?.getGrid(),
    (grid) => {
      if (grid) {
        void applyPersistedColumnState();
      }
    },
  );

  if (options.autoFetch !== false) {
    onMounted(() => {
      void loadPage();
    });
  }

  function projectGridColumns(
    baseColumns: VxeGridProps<TRow>['columns'],
  ): VxeGridProps<TRow>['columns'] {
    if (!baseColumns || baseColumns.length === 0) {
      return baseColumns;
    }
    const orderIndex = new Map<string, number>();
    orderedResolvedColumns.value.forEach((col, idx) =>
      orderIndex.set(col.field, idx),
    );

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
          col.visible !== false &&
          Boolean(col.field) &&
          col.field !== 'actions',
      );
      const fallbackIdx =
        visibleContentIdx === -1
          ? result.findIndex(
              (col) => col.visible !== false && Boolean(col.field),
            )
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

  const EMPTY_DATA = [] as TRow[];

  const gridStructure = computed(() => {
    const baseOptions = options.createGridOptions({
      data: EMPTY_DATA,
      density: density.value,
      isRowDirty,
      loading: loading.value || saving.value,
      onCellChange,
      onDeleteRow: (row) => void handleDeleteRow(row),
      onRevertRow: (row) => void handleRevertRow(row),
      onSaveRow: (row) => void handleSaveRow(row),
    });
    const baseColumns = baseOptions.columns ?? [];
    const hasCheckboxCol = baseColumns.some((col) => col.type === 'checkbox');
    const columnsWithCheckbox = (
      hasCheckboxCol
        ? baseColumns
        : [
            {
              align: 'center',
              fixed: 'left',
              headerAlign: 'center',
              resizable: false,
              type: 'checkbox',
              width: 62,
            } as NonNullable<VxeGridProps<TRow>['columns']>[number],
            ...baseColumns,
          ]
    ).map((col) => {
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
      columns: projectGridColumns(columnsWithCheckbox),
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
    facetCounts,
    filterFields: resolvedFilterFields,
    gridOptions,
    hasCustomColumnOrder,
    hasExtraFilters: computed(() => Boolean(searchQuery.value.trim())),
    headerCheckboxState,
    infiniteScroll,
    invertLoadedSelection,
    isFiltered,
    isRowDirty,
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
    silentRefresh: (resetPage = false) => {
      if (resetPage) {
        currentPage.value = 1;
      }
      return loadPage(true);
    },
    syncDirtyState,
    toggleColumn,
    toggleColumnFixed,
    toggleContextMenu: contextMenu.toggle,
    toggleFilter,
    toggleHeaderCheckbox,
    toggleInfiniteScroll,
    toggleMaximize,
    toolbarColumns,
    totalRows,
  };
}
