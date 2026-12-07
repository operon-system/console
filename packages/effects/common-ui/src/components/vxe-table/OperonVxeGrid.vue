<script
  setup
  lang="ts"
  generic="TData extends Record<string, any> = Record<string, any>"
>
import type { VxeGridInstance, VxeGridProps, VxeTableDefines } from 'vxe-table';

import { computed, ref, useSlots } from 'vue';

import { Spinner } from '@operon-core/shadcn-ui';

import { VxeGrid } from 'vxe-table';

defineOptions({ name: 'OperonVxeGrid' });

const props = withDefaults(
  defineProps<{
    maximized?: boolean;
    options: VxeGridProps<TData>;
  }>(),
  {
    maximized: false,
  },
);

const emit = defineEmits<{
  cellClick: [params: VxeTableDefines.CellClickEventParams<TData>];
  checkboxChange: [];
  editClosed: [params: VxeTableDefines.EditClosedEventParams<TData>];
  keydownEnd: [];
  menuClick: [params: VxeTableDefines.MenuClickEventParams<TData>];
  scrollBoundary: [params: VxeTableDefines.ScrollBoundaryEventParams<TData>];
  sortChange: [params: VxeTableDefines.SortChangeEventParams<TData>];
}>();

const slots = useSlots();
const gridRef = ref<null | VxeGridInstance<TData>>(null);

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
      name !== 'loading' &&
      name !== 'metrics' &&
      name !== 'pagination' &&
      name !== 'toolbar',
  ),
);

function handleKeydownEnd(
  params: VxeTableDefines.KeydownEndEventParams<TData>,
) {
  const key = (params.$event as KeyboardEvent | undefined)?.key;
  if (key === 'Delete' || key === 'Backspace') {
    emit('keydownEnd');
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
      v-if="showEmptyState"
      class="operon-vxe-grid--surface flex min-h-0 flex-col"
      data-testid="vxe-grid-empty"
    >
      <slot name="empty"></slot>
    </div>
    <div v-else class="operon-vxe-grid--surface flex min-h-0 flex-1 flex-col">
      <VxeGrid
        ref="gridRef"
        v-bind="options"
        @cell-click="(params) => emit('cellClick', params)"
        @checkbox-all="emit('checkboxChange')"
        @checkbox-change="emit('checkboxChange')"
        @checkbox-range-end="emit('checkboxChange')"
        @edit-closed="(params) => emit('editClosed', params)"
        @keydown-end="handleKeydownEnd"
        @menu-click="(params) => emit('menuClick', params)"
        @scroll-boundary="(params) => emit('scrollBoundary', params)"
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
    <slot name="pagination"></slot>
  </div>
</template>
