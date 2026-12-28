<script
  setup
  lang="ts"
  generic="TData extends Record<string, any> = Record<string, any>"
>
import type { VxeGridInstance, VxeGridProps, VxeTableDefines } from 'vxe-table';

import type { TableRowActionGroup } from '../table-actions';
import type { VxeViewMode } from './types';

import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useSlots,
  watch,
} from 'vue';

import { $t } from '@operon/locales';

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  Skeleton,
  Spinner,
} from '@operon-core/shadcn-ui';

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
    cardGridClass?: string;
    cardSkeletonCount?: number;
    cellSelectable?: boolean;
    hasMore?: boolean;
    initialLoading?: boolean;
    isRowSelected?: (row: TData) => boolean;
    loadingMore?: boolean;
    maximized?: boolean;
    onToggleRowSelection?: (row: TData) => void;
    options: VxeGridProps<TData>;
    resolveContextMenu?: (row: TData) => TableRowActionGroup[];
    resolveHeaderContextMenu?: (
      column: VxeTableDefines.ColumnInfo<TData>,
    ) => TableRowActionGroup[];
    responsiveCardDefault?: boolean;
    skeletonDelayMs?: number;
    skeletonRows?: number;
    viewMode?: VxeViewMode;
  }>(),
  {
    cardGridClass: 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3',
    cardSkeletonCount: 6,
    cellSelectable: true,
    hasMore: false,
    initialLoading: undefined,
    isRowSelected: undefined,
    loadingMore: false,
    maximized: false,
    onToggleRowSelection: undefined,
    resolveContextMenu: undefined,
    resolveHeaderContextMenu: undefined,
    responsiveCardDefault: true,
    skeletonDelayMs: 120,
    skeletonRows: 8,
    viewMode: undefined,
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
  loadMore: [];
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
const isNarrow = ref(
  globalThis.window !== undefined && typeof window.matchMedia === 'function'
    ? window.matchMedia('(max-width: 1023px)').matches
    : false,
);
let narrowMql: MediaQueryList | null = null;
const handleNarrowChange = (event: MediaQueryListEvent) => {
  isNarrow.value = event.matches;
};
let headerResizeObserver: null | ResizeObserver = null;
let layoutResizeObserver: null | ResizeObserver = null;
let headerRafId: null | number = null;
let layoutRafId: null | number = null;

const hasCardSlot = computed(() => Boolean(slots['card-item']));
const effectiveViewMode = computed<VxeViewMode>(() => {
  if (!hasCardSlot.value) {
    return 'table';
  }
  if (props.viewMode) {
    return props.viewMode;
  }
  return props.responsiveCardDefault && isNarrow.value ? 'card' : 'table';
});
const isCardMode = computed(() => effectiveViewMode.value === 'card');

function handleCardScroll(event: Event) {
  const el = event.target as HTMLElement | null;
  if (!el) return;
  if (el.scrollHeight - el.scrollTop - el.clientHeight <= 96) {
    emit('scrollBoundary', {
      isBottom: true,
      isLeft: false,
      isRight: false,
      isTop: false,
    } as VxeTableDefines.ScrollBoundaryEventParams<TData>);
  }
}

const isAutoHeight = computed(
  () =>
    !props.maximized &&
    !isCardMode.value &&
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
  if (
    globalThis.window !== undefined &&
    typeof window.matchMedia === 'function'
  ) {
    narrowMql = window.matchMedia('(max-width: 1023px)');
    isNarrow.value = narrowMql.matches;
    narrowMql.addEventListener('change', handleNarrowChange);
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
  narrowMql?.removeEventListener('change', handleNarrowChange);
  narrowMql = null;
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
      name !== 'card-item' &&
      name !== 'card-skeleton' &&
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
  effectiveViewMode,
  getGrid: () => gridRef.value,
  getSelectedCell: () => selectedCell.value,
  isCardMode,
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
    <slot
      name="toolbar"
      :is-card-mode="isCardMode"
      :view-mode="effectiveViewMode"
    ></slot>
    <div
      ref="surfaceRef"
      class="operon-vxe-grid--surface flex min-h-0 flex-col"
      :class="[
        isAutoHeight ? 'flex-initial' : 'flex-1',
        isCardMode && 'operon-vxe-grid--surface-cards',
      ]"
    >
      <div
        v-if="
          isCardMode &&
          !showInitialArea &&
          hasRows &&
          checkboxHeaderBinding &&
          onToggleRowSelection
        "
        class="bg-card border-border flex shrink-0 items-center gap-2 border-b px-3 py-2"
        data-testid="vxe-grid-card-selection-bar"
      >
        <OperonVxeCheckboxHeader :binding="checkboxHeaderBinding" />
        <Badge
          v-if="checkboxHeaderBinding.selectedCount.value > 0"
          variant="secondary"
          class="tabular-nums"
        >
          {{
            $t('common.table.selectedCount', {
              count: checkboxHeaderBinding.selectedCount.value,
            })
          }}
        </Badge>
      </div>

      <div
        v-if="isCardMode"
        class="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4"
        data-testid="vxe-grid-card-scroll"
        @scroll.passive="handleCardScroll"
      >
        <div v-if="showInitialArea" data-testid="vxe-grid-initial-loading">
          <slot
            v-if="showDelayedSkeleton && slots['card-skeleton']"
            name="card-skeleton"
            :count="cardSkeletonCount"
          ></slot>
          <div v-else-if="showDelayedSkeleton" :class="cardGridClass">
            <Card
              v-for="idx in cardSkeletonCount"
              :key="idx"
              class="gap-4 py-4"
            >
              <CardHeader class="px-4">
                <Skeleton class="h-5 w-2/3" />
                <Skeleton class="h-3.5 w-1/2" />
              </CardHeader>
              <CardContent class="px-4">
                <Skeleton class="h-9 w-full" />
              </CardContent>
              <CardFooter class="mt-auto border-t px-4 pt-3.5">
                <Skeleton class="h-9 w-full" />
              </CardFooter>
            </Card>
          </div>
        </div>

        <div
          v-else-if="!hasRows && slots.empty"
          class="bg-card border-border flex h-full min-h-[240px] flex-col items-center justify-center rounded-lg border p-5"
          data-testid="vxe-grid-empty"
        >
          <slot name="empty"></slot>
        </div>

        <div v-else class="flex flex-col gap-3">
          <div :class="cardGridClass" data-testid="vxe-grid-cards">
            <template
              v-for="(row, index) in options.data ?? []"
              :key="row.id ?? index"
            >
              <slot
                name="card-item"
                :density="options.size"
                :index="index"
                :row="row"
                :selected="isRowSelected?.(row) ?? false"
                :toggle-select="() => onToggleRowSelection?.(row)"
              ></slot>
            </template>
          </div>

          <div
            v-if="loadingMore || hasMore"
            class="flex justify-center py-2"
            data-testid="vxe-grid-card-load-more"
          >
            <Button
              variant="outline"
              size="sm"
              :disabled="loadingMore"
              @click="emit('loadMore')"
            >
              <Spinner v-if="loadingMore" data-icon="inline-start" />
              <span>{{ $t('common.table.loadMore') }}</span>
            </Button>
          </div>
        </div>
      </div>

      <div
        v-else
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
        class="text-muted-foreground flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t text-xs"
        :class="
          isCardMode
            ? 'border-border bg-card px-3 py-1.5'
            : 'border-border/80 bg-muted/25 px-2 py-0.5'
        "
        data-testid="vxe-grid-footer"
      >
        <slot name="footer"></slot>
      </div>
    </div>
    <slot name="pagination"></slot>
  </div>
</template>
