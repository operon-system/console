<script
  setup
  lang="ts"
  generic="TData extends Record<string, any> = Record<string, any>"
>
import type { VxeGridInstance, VxeGridProps, VxeTableDefines } from 'vxe-table';

import type { TableRowActionGroup } from '../table-actions';

import { computed, ref, useSlots, watch } from 'vue';

import { Spinner } from '@operon-core/shadcn-ui';

import { VxeGrid } from 'vxe-table';

import OperonVxeContextMenu from './OperonVxeContextMenu.vue';
import { resolveVxeContextMenuBinding } from './use-vxe-context-menu';

defineOptions({ name: 'OperonVxeGrid' });

const props = withDefaults(
  defineProps<{
    maximized?: boolean;
    options: VxeGridProps<TData>;
    resolveContextMenu?: (row: TData) => TableRowActionGroup[];
  }>(),
  {
    maximized: false,
    resolveContextMenu: undefined,
  },
);

const emit = defineEmits<{
  cellClick: [params: VxeTableDefines.CellClickEventParams<TData>];
  cellMenu: [params: VxeTableDefines.CellMenuEventParams<TData>];
  checkboxChange: [];
  editClosed: [params: VxeTableDefines.EditClosedEventParams<TData>];
  keydownEnd: [];
  scroll: [params: VxeTableDefines.ScrollEventParams<TData>];
  scrollBoundary: [params: VxeTableDefines.ScrollBoundaryEventParams<TData>];
  sortChange: [params: VxeTableDefines.SortChangeEventParams<TData>];
}>();

const slots = useSlots();
const gridRef = ref<null | VxeGridInstance<TData>>(null);

interface ContextMenuHandle {
  close: () => void;
  openAtCell: (
    params: VxeTableDefines.CellMenuEventParams<TData>,
  ) => Promise<void>;
}

const contextMenuRef = ref<ContextMenuHandle | null>(null);

/**
 * vxe-table measures its container and writes an inline pixel height, so an
 * empty grid always stretches to the full viewport and leaves a large blank
 * panel. When there is nothing to show we render the `empty` slot on its own
 * instead, which keeps the surface at content height.
 */
const showEmptyState = computed(
  () =>
    Boolean(slots.empty) &&
    !props.options.loading &&
    (props.options.data?.length ?? 0) === 0,
);

const passthroughSlotNames = computed(() =>
  Object.keys(slots).filter(
    (name) =>
      name !== 'empty' &&
      name !== 'footer' &&
      name !== 'loading' &&
      name !== 'metrics' &&
      name !== 'pagination' &&
      name !== 'toolbar',
  ),
);

const contextMenuBinding = computed(() =>
  resolveVxeContextMenuBinding<TData>(props.options.menuConfig),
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

const effectiveGridOptions = computed<VxeGridProps<TData>>(() => {
  if (!props.resolveContextMenu || props.options.menuConfig) {
    return props.options;
  }
  return {
    ...props.options,
    menuConfig: { enabled: true },
  };
});

watch(showEmptyState, (isEmpty) => {
  if (isEmpty) {
    contextMenuRef.value?.close();
  }
});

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
  if (contextMenuResolver.value) {
    void contextMenuRef.value?.openAtCell(params);
  }
}

defineExpose({
  getGrid: () => gridRef.value,
});
</script>

<template>
  <div
    class="operon-vxe-grid flex min-h-0 flex-1 flex-col gap-3"
    :class="maximized && 'operon-vxe-grid--maximized'"
  >
    <slot name="metrics"></slot>
    <slot name="toolbar"></slot>
    <div
      class="operon-vxe-grid--surface flex min-h-0 flex-col"
      :class="!showEmptyState && 'flex-1'"
    >
      <div
        v-if="showEmptyState"
        class="flex min-h-0 flex-col"
        data-testid="vxe-grid-empty"
      >
        <slot name="empty"></slot>
      </div>
      <div v-else class="flex min-h-0 flex-1 flex-col">
        <OperonVxeContextMenu
          v-if="contextMenuResolver"
          ref="contextMenuRef"
          :resolve-actions="contextMenuResolver"
          :resolve-header-label="contextMenuHeaderResolver"
        />
        <VxeGrid
          ref="gridRef"
          v-bind="effectiveGridOptions"
          @cell-click="(params) => emit('cellClick', params)"
          @cell-menu="handleCellMenu"
          @checkbox-all="emit('checkboxChange')"
          @checkbox-change="emit('checkboxChange')"
          @checkbox-range-end="emit('checkboxChange')"
          @edit-closed="(params) => emit('editClosed', params)"
          @keydown-end="handleKeydownEnd"
          @scroll="
            (params) => {
              contextMenuRef?.close();
              emit('scroll', params);
            }
          "
          @scroll-boundary="
            (params) => {
              contextMenuRef?.close();
              emit('scrollBoundary', params);
            }
          "
          @sort-change="(params) => emit('sortChange', params)"
        >
          <template #loading="slotProps">
            <slot
              v-if="slots.loading"
              name="loading"
              v-bind="slotProps ?? {}"
            ></slot>
            <div
              v-else
              data-testid="vxe-grid-loading"
              class="flex items-center justify-center"
            >
              <Spinner class="text-primary size-6" />
            </div>
          </template>
          <template
            v-for="slotName in passthroughSlotNames"
            :key="slotName"
            #[slotName]="slotProps"
          >
            <slot :name="slotName" v-bind="slotProps ?? {}"></slot>
          </template>
        </VxeGrid>
      </div>
      <div
        v-if="slots.footer"
        class="border-border/80 bg-muted/25 text-muted-foreground flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t px-2 py-0.5 text-xs"
        data-testid="vxe-grid-footer"
      >
        <slot name="footer"></slot>
      </div>
    </div>
    <slot name="pagination"></slot>
  </div>
</template>
