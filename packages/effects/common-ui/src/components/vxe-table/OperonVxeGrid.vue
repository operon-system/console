<script
  setup
  lang="ts"
  generic="TData extends Record<string, any> = Record<string, any>"
>
import type { VxeGridInstance, VxeGridProps, VxeTableDefines } from 'vxe-table';

import type { TableRowActionGroup } from '../table-actions';

import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useSlots,
  watch,
} from 'vue';

import { VxeGrid } from 'vxe-table';

import { useDelayedLoading } from '../../composables';
import OperonVxeCheckboxHeader from './OperonVxeCheckboxHeader.vue';
import OperonVxeContextMenu from './OperonVxeContextMenu.vue';
import OperonVxeTableSkeleton from './OperonVxeTableSkeleton.vue';
import { useVxeCellSelection } from './use-vxe-cell-selection';
import { resolveVxeCheckboxHeaderBinding } from './use-vxe-checkbox-header';
import { resolveVxeContextMenuBinding } from './use-vxe-context-menu';

defineOptions({ name: 'OperonVxeGrid' });

const props = withDefaults(
  defineProps<{
    cellSelectable?: boolean;
    initialLoading?: boolean;
    maximized?: boolean;
    options: VxeGridProps<TData>;
    resolveContextMenu?: (row: TData) => TableRowActionGroup[];
    resolveHeaderContextMenu?: (
      column: VxeTableDefines.ColumnInfo<TData>,
    ) => TableRowActionGroup[];
    skeletonDelayMs?: number;
    skeletonRows?: number;
  }>(),
  {
    cellSelectable: true,
    initialLoading: undefined,
    maximized: false,
    resolveContextMenu: undefined,
    resolveHeaderContextMenu: undefined,
    skeletonDelayMs: 120,
    skeletonRows: 8,
  },
);

const emit = defineEmits<{
  cellClick: [params: VxeTableDefines.CellClickEventParams<TData>];
  cellDblclick: [params: VxeTableDefines.CellDblclickEventParams<TData>];
  cellMenu: [params: VxeTableDefines.CellMenuEventParams<TData>];
  checkboxChange: [];
  editClosed: [params: VxeTableDefines.EditClosedEventParams<TData>];
  headerCellMenu: [params: VxeTableDefines.HeaderCellMenuEventParams<TData>];
  keydownEnd: [];
  scroll: [params: VxeTableDefines.ScrollEventParams<TData>];
  scrollBoundary: [params: VxeTableDefines.ScrollBoundaryEventParams<TData>];
  sortChange: [params: VxeTableDefines.SortChangeEventParams<TData>];
}>();

const slots = useSlots();
const rootRef = ref<HTMLElement | null>(null);
const surfaceRef = ref<HTMLElement | null>(null);
const gridRef = ref<null | VxeGridInstance<TData>>(null);
const gridWrapperRef = ref<HTMLElement | null>(null);
const footerRef = ref<HTMLElement | null>(null);
const headerOffsetPx = ref(37);
const availableMaxHeightPx = ref<number | undefined>(undefined);
let headerResizeObserver: null | ResizeObserver = null;
let layoutResizeObserver: null | ResizeObserver = null;
let headerRafId: null | number = null;
let layoutRafId: null | number = null;

const isAutoHeight = computed(
  () =>
    !props.maximized &&
    (props.options.height === undefined ||
      props.options.height === '100%' ||
      props.options.height === 'auto') &&
    props.options.maxHeight === undefined,
);

function syncHeaderOffset() {
  const headerEl = gridWrapperRef.value?.querySelector<HTMLElement>(
    '.vxe-table--header-wrapper',
  );
  if (headerEl && headerEl.offsetHeight > 0) {
    const next = headerEl.offsetHeight;
    if (next !== headerOffsetPx.value) {
      headerOffsetPx.value = next;
    }
  }
}

function syncAvailableGridMaxHeight() {
  const rootEl = rootRef.value;
  const surfaceEl = surfaceRef.value;
  if (!rootEl || !surfaceEl || !isAutoHeight.value) {
    if (availableMaxHeightPx.value !== undefined) {
      availableMaxHeightPx.value = undefined;
    }
    return;
  }
  const rootHeight = rootEl.clientHeight;
  if (rootHeight <= 0) {
    return;
  }
  const rowGap = Number.parseFloat(getComputedStyle(rootEl).rowGap || '0') || 0;
  let occupied = 0;
  let visibleChildren = 0;
  for (const child of Array.from(rootEl.children)) {
    if (!(child instanceof HTMLElement)) {
      continue;
    }
    if (child.offsetHeight > 0 || child === surfaceEl) {
      visibleChildren += 1;
    }
    if (child !== surfaceEl) {
      occupied += child.offsetHeight;
    }
  }
  const totalGaps = Math.max(0, visibleChildren - 1) * rowGap;
  const footerHeight = footerRef.value?.offsetHeight ?? 0;
  const surfaceBorders = 2;
  const ceiling = Math.floor(
    rootHeight - occupied - totalGaps - footerHeight - surfaceBorders,
  );
  if (ceiling > 0) {
    const next = Math.max(160, ceiling);
    if (next !== availableMaxHeightPx.value) {
      availableMaxHeightPx.value = next;
    }
  }
}

function scheduleHeaderSync() {
  if (typeof requestAnimationFrame === 'undefined') {
    syncHeaderOffset();
    return;
  }
  if (headerRafId !== null) return;
  headerRafId = requestAnimationFrame(() => {
    headerRafId = null;
    syncHeaderOffset();
  });
}

function scheduleLayoutSync() {
  if (typeof requestAnimationFrame === 'undefined') {
    syncAvailableGridMaxHeight();
    return;
  }
  if (layoutRafId !== null) return;
  layoutRafId = requestAnimationFrame(() => {
    layoutRafId = null;
    syncAvailableGridMaxHeight();
  });
}

function observeLayoutSiblings() {
  if (!layoutResizeObserver || !rootRef.value) {
    return;
  }
  layoutResizeObserver.disconnect();
  layoutResizeObserver.observe(rootRef.value);
  for (const child of Array.from(rootRef.value.children)) {
    if (child instanceof HTMLElement && child !== surfaceRef.value) {
      layoutResizeObserver.observe(child);
    }
  }
  if (footerRef.value) {
    layoutResizeObserver.observe(footerRef.value);
  }
}

onMounted(() => {
  syncHeaderOffset();
  syncAvailableGridMaxHeight();
  const headerEl = gridWrapperRef.value?.querySelector<HTMLElement>(
    '.vxe-table--header-wrapper',
  );
  if (headerEl && typeof ResizeObserver !== 'undefined') {
    headerResizeObserver = new ResizeObserver(scheduleHeaderSync);
    headerResizeObserver.observe(headerEl);
  }
  if (typeof ResizeObserver !== 'undefined') {
    layoutResizeObserver = new ResizeObserver(scheduleLayoutSync);
    observeLayoutSiblings();
  }
});

onBeforeUnmount(() => {
  if (headerRafId !== null && typeof cancelAnimationFrame !== 'undefined') {
    cancelAnimationFrame(headerRafId);
    headerRafId = null;
  }
  if (layoutRafId !== null && typeof cancelAnimationFrame !== 'undefined') {
    cancelAnimationFrame(layoutRafId);
    layoutRafId = null;
  }
  headerResizeObserver?.disconnect();
  headerResizeObserver = null;
  layoutResizeObserver?.disconnect();
  layoutResizeObserver = null;
});

const {
  clearSelectedCell,
  handleWrapperKeydown,
  resolveCellClassName,
  scheduleSyncDomSelection,
  selectCellFromEvent,
  selectedCell,
  syncDomSelection,
} = useVxeCellSelection<TData>({
  enabled: computed(() => props.cellSelectable),
  gridRef,
  onActivateCell: (params) => emit('cellDblclick', params),
  options: computed(() => props.options),
  wrapperRef: gridWrapperRef,
});

interface ContextMenuHandle {
  close: () => void;
  openAtCell: (
    params: VxeTableDefines.CellMenuEventParams<TData>,
  ) => Promise<void>;
  openAtHeader: (params: {
    $event?: Event;
    cell?: HTMLElement;
    column?: VxeTableDefines.ColumnInfo<TData>;
  }) => Promise<void>;
}

const contextMenuRef = ref<ContextMenuHandle | null>(null);
const handledHeaderContextEvents = new WeakSet<Event>();

const hasRows = computed(() => (props.options.data?.length ?? 0) > 0);
const isInitialPending = computed(
  () => Boolean(props.initialLoading) && !hasRows.value,
);
const showDelayedSkeleton = useDelayedLoading(isInitialPending, {
  delayMs: props.skeletonDelayMs,
  minDurationMs: 180,
});
const showInitialArea = computed(
  () => !hasRows.value && (isInitialPending.value || showDelayedSkeleton.value),
);

const passthroughSlotNames = computed(() =>
  Object.keys(slots).filter(
    (name) =>
      name !== 'empty' &&
      name !== 'footer' &&
      name !== 'metrics' &&
      name !== 'pagination' &&
      name !== 'skeleton' &&
      name !== 'toolbar',
  ),
);

const contextMenuBinding = computed(() =>
  resolveVxeContextMenuBinding<TData>(props.options.menuConfig),
);
const checkboxHeaderBinding = computed(() =>
  resolveVxeCheckboxHeaderBinding<TData>(props.options.checkboxConfig),
);

const contextMenuResolver = computed(() => {
  if (props.resolveContextMenu && props.options.menuConfig?.enabled !== false) {
    return props.resolveContextMenu;
  }
  const binding = contextMenuBinding.value;
  return binding?.enabled.value ? binding.resolveActions : undefined;
});

const contextMenuHeaderResolver = computed(() => {
  if (props.resolveContextMenu && props.options.menuConfig?.enabled !== false) {
    return undefined;
  }
  const binding = contextMenuBinding.value;
  return binding?.enabled.value ? binding.resolveHeaderLabel : undefined;
});

const headerContextMenuResolver = computed(
  () =>
    props.resolveHeaderContextMenu ??
    contextMenuBinding.value?.resolveHeaderActions,
);

const headerContextMenuTitleResolver = computed(() =>
  props.resolveHeaderContextMenu
    ? undefined
    : contextMenuBinding.value?.resolveHeaderTitle,
);

const effectiveGridOptions = computed<VxeGridProps<TData>>(() => {
  // Keep refreshes silent (no overlay) unless the caller provides a custom #loading slot,
  // and blank VxeGrid's fallback text when our single #empty / skeleton overlay is active.
  const suppressLoading = Boolean(props.options.loading && !slots.loading);
  const suppressEmptyText =
    !hasRows.value && (showInitialArea.value || Boolean(slots.empty));
  const baseCols = props.options.columns;
  const normalizedColumns = baseCols?.some(
    (col) => col.type === 'checkbox' && (!col.align || !col.headerAlign),
  )
    ? baseCols.map((col) =>
        col.type === 'checkbox'
          ? {
              ...col,
              align: col.align ?? 'center',
              headerAlign: col.headerAlign ?? 'center',
            }
          : col,
      )
    : undefined;
  const needsSelectionClass =
    props.cellSelectable &&
    (selectedCell.value !== null || Boolean(props.options.cellClassName));
  const baseOptions: VxeGridProps<TData> =
    suppressLoading ||
    suppressEmptyText ||
    needsSelectionClass ||
    normalizedColumns ||
    isAutoHeight.value
      ? {
          ...props.options,
          ...(isAutoHeight.value
            ? {
                height: undefined,
                maxHeight: availableMaxHeightPx.value ?? '100%',
              }
            : {}),
          ...(normalizedColumns ? { columns: normalizedColumns } : {}),
          ...(needsSelectionClass
            ? { cellClassName: resolveCellClassName }
            : {}),
          ...(suppressLoading ? { loading: false } : {}),
          ...(suppressEmptyText ? { emptyText: '' } : {}),
        }
      : props.options;
  const shouldAutoEnableMenu =
    Boolean(props.resolveContextMenu) || props.cellSelectable;
  if (!shouldAutoEnableMenu || baseOptions.menuConfig) {
    return baseOptions;
  }
  return {
    ...baseOptions,
    menuConfig: { enabled: true },
  };
});

watch(
  () => [
    isAutoHeight.value,
    hasRows.value,
    Boolean(slots.footer),
    Boolean(slots.pagination),
  ],
  () => {
    void nextTick().then(() => {
      observeLayoutSiblings();
      syncAvailableGridMaxHeight();
    });
  },
);

watch(
  () => props.options.data,
  () => {
    if (selectedCell.value) {
      void nextTick().then(syncDomSelection);
    }
  },
);

watch(
  () => showInitialArea.value || !hasRows.value,
  (emptyOrLoading) => {
    if (emptyOrLoading) {
      contextMenuRef.value?.close();
    }
  },
);

function handleKeydownEnd(
  params: VxeTableDefines.KeydownEndEventParams<TData>,
) {
  const key = (params.$event as KeyboardEvent | undefined)?.key;
  if (key === 'Delete' || key === 'Backspace') {
    emit('keydownEnd');
  }
}

function handleCellMenu(params: VxeTableDefines.CellMenuEventParams<TData>) {
  emit('cellMenu', params);
  if (props.cellSelectable) {
    selectCellFromEvent(
      params as unknown as VxeTableDefines.CellClickEventParams<TData>,
    );
  }
  if (
    contextMenuResolver.value ||
    (props.cellSelectable && props.options.menuConfig?.enabled !== false)
  ) {
    void contextMenuRef.value?.openAtCell(params);
  }
}

function openHeaderContextMenu(params: {
  $event?: Event;
  cell?: HTMLElement;
  column?: VxeTableDefines.ColumnInfo<TData>;
}) {
  if (!headerContextMenuResolver.value || !params.column) {
    return;
  }
  if (params.$event) {
    if (handledHeaderContextEvents.has(params.$event)) {
      return;
    }
    handledHeaderContextEvents.add(params.$event);
  }
  void contextMenuRef.value?.openAtHeader(params);
}

/* cspell:ignore colid */
function handleHeaderCellMenu(
  params: VxeTableDefines.HeaderCellMenuEventParams<TData>,
) {
  emit('headerCellMenu', params);
  const targetCell =
    (params as { cell?: HTMLElement }).cell ??
    ((params.$event?.target as HTMLElement | null)?.closest<HTMLElement>(
      'th.vxe-header--column',
    ) ||
      undefined);
  openHeaderContextMenu({
    $event: params.$event,
    cell: targetCell,
    column: params.column,
  });
}

function handleWrapperContextMenu(event: MouseEvent) {
  if (!headerContextMenuResolver.value) {
    return;
  }
  const target = event.target as HTMLElement | null;
  const headerCell = target?.closest<HTMLElement>(
    'th.vxe-header--column[colid]',
  );
  if (!headerCell) {
    return;
  }
  const colId = headerCell.getAttribute('colid');
  const column = colId
    ? (gridRef.value?.getColumnById(colId) ??
      gridRef.value?.getColumns().find((col) => col.id === colId))
    : undefined;
  if (!column) {
    return;
  }
  openHeaderContextMenu({
    $event: event,
    cell: headerCell,
    column,
  });
}

defineExpose({
  clearSelectedCell,
  getGrid: () => gridRef.value,
  getSelectedCell: () => selectedCell.value,
});
</script>

<template>
  <div
    ref="rootRef"
    class="operon-vxe-grid flex min-h-0 flex-1 flex-col gap-3"
    :class="[
      maximized && 'operon-vxe-grid--maximized',
      isAutoHeight && 'operon-vxe-grid--auto-height',
    ]"
  >
    <slot name="metrics"></slot>
    <slot name="toolbar"></slot>
    <div
      ref="surfaceRef"
      class="operon-vxe-grid--surface flex min-h-0 flex-col"
      :class="isAutoHeight ? 'flex-initial' : 'flex-1'"
    >
      <div
        ref="gridWrapperRef"
        tabindex="0"
        class="relative flex min-h-0 flex-col outline-none"
        :class="[
          isAutoHeight ? 'flex-initial' : 'flex-1',
          isAutoHeight && !hasRows && 'min-h-[260px]',
        ]"
        @contextmenu="handleWrapperContextMenu"
        @keydown="handleWrapperKeydown"
      >
        <OperonVxeContextMenu
          v-if="
            contextMenuResolver ||
            headerContextMenuResolver ||
            (props.cellSelectable &&
              props.options.menuConfig?.enabled !== false)
          "
          ref="contextMenuRef"
          :cell-copy-enabled="props.cellSelectable"
          :resolve-actions="contextMenuResolver"
          :resolve-header-actions="headerContextMenuResolver"
          :resolve-header-label="contextMenuHeaderResolver"
          :resolve-header-title="headerContextMenuTitleResolver"
        />
        <VxeGrid
          ref="gridRef"
          v-bind="effectiveGridOptions"
          @cell-click="
            (params) => {
              selectCellFromEvent(params);
              emit('cellClick', params);
            }
          "
          @cell-dblclick="(params) => emit('cellDblclick', params)"
          @cell-menu="handleCellMenu"
          @checkbox-all="emit('checkboxChange')"
          @checkbox-change="emit('checkboxChange')"
          @checkbox-range-end="emit('checkboxChange')"
          @edit-closed="(params) => emit('editClosed', params)"
          @header-cell-menu="handleHeaderCellMenu"
          @keydown-end="handleKeydownEnd"
          @scroll="
            (params) => {
              contextMenuRef?.close();
              scheduleSyncDomSelection();
              emit('scroll', params);
            }
          "
          @scroll-boundary="
            (params) => {
              contextMenuRef?.close();
              scheduleSyncDomSelection();
              emit('scrollBoundary', params);
            }
          "
          @sort-change="
            (params) => {
              syncDomSelection();
              emit('sortChange', params);
            }
          "
        >
          <template
            v-for="slotName in passthroughSlotNames"
            :key="slotName"
            #[slotName]="slotProps"
          >
            <slot :name="slotName" v-bind="slotProps ?? {}"></slot>
          </template>
          <template
            v-if="checkboxHeaderBinding && !slots['operon-checkbox-header']"
            #operon-checkbox-header
          >
            <OperonVxeCheckboxHeader :binding="checkboxHeaderBinding" />
          </template>
        </VxeGrid>

        <div
          v-if="showInitialArea"
          :style="{ top: `${headerOffsetPx}px` }"
          class="bg-card absolute inset-x-0 bottom-0 z-10 flex flex-col overflow-hidden"
          data-testid="vxe-grid-initial-loading"
        >
          <slot
            v-if="showDelayedSkeleton && slots.skeleton"
            name="skeleton"
          ></slot>
          <OperonVxeTableSkeleton
            v-else-if="showDelayedSkeleton"
            :columns="options.columns"
            :rows="skeletonRows"
            :show-header="false"
            :size="options.size ?? undefined"
          />
        </div>
        <div
          v-else-if="!hasRows && slots.empty"
          :style="{ top: `${headerOffsetPx}px` }"
          class="bg-card absolute inset-x-0 bottom-0 z-10 flex flex-col items-center justify-center overflow-hidden"
          data-testid="vxe-grid-empty"
        >
          <slot name="empty"></slot>
        </div>
      </div>
      <div
        v-if="slots.footer"
        ref="footerRef"
        class="border-border/80 bg-muted/25 text-muted-foreground flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t px-2 py-0.5 text-xs"
        data-testid="vxe-grid-footer"
      >
        <slot name="footer"></slot>
      </div>
    </div>
    <slot name="pagination"></slot>
  </div>
</template>
