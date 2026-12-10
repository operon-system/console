<script setup lang="ts">
import type { CSSProperties } from 'vue';
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table';

import { computed } from 'vue';

import { Skeleton } from '@operon-core/shadcn-ui';

defineOptions({ name: 'OperonVxeTableSkeleton' });

const props = withDefaults(
  defineProps<{
    columns?: VxeGridPropTypes.Columns<any>;
    rows?: number;
    showHeader?: boolean;
    size?: VxeGridProps['size'];
  }>(),
  {
    columns: () => [],
    rows: 8,
    showHeader: true,
    size: undefined,
  },
);

const ROW_HEIGHT_CLASS: Record<string, string> = {
    default: 'h-[44px]',
    medium: 'h-[52px]',
    mini: 'h-[38px]',
    small: 'h-[46px]',
  };

const PILL_FIELDS = new Set(['actions', 'extensions', 'isDefault', 'status']);
const WIDTH_PATTERN = ['w-3/5', 'w-4/5', 'w-2/3', 'w-1/2', 'w-3/4'] as const;

const visibleColumns = computed(() =>
  (props.columns ?? []).filter((col) => col.visible !== false),
);

const rowHeightClass = computed(() => {
  const key = props.size;
  return (key ? ROW_HEIGHT_CLASS[key] : undefined) ?? ROW_HEIGHT_CLASS.default;
});

function parsePx(value: number | string | undefined): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string') {
    const num = Number.parseFloat(value);
    if (Number.isFinite(num)) {
      return num;
    }
  }
  return undefined;
}

function resolveColStyle(col: VxeGridPropTypes.Column<any>): CSSProperties {
  const fixedWidth = parsePx(col.width);
  if (fixedWidth !== undefined) {
    return {
      flex: `0 0 ${fixedWidth}px`,
      width: `${fixedWidth}px`,
    };
  }
  const minWidth = parsePx(col.minWidth) ?? 120;
  return {
    flex: '1 1 0%',
    minWidth: `${minWidth}px`,
  };
}

function isPillField(col: VxeGridPropTypes.Column<any>): boolean {
  return Boolean(col.field && PILL_FIELDS.has(col.field));
}

function resolveCellBarClass(
  col: VxeGridPropTypes.Column<any>,
  rowIdx: number,
  colIdx: number,
): string {
  if (col.field === 'actions') {
    return 'ml-auto h-6 w-16 rounded-md';
  }
  if (isPillField(col)) {
    return 'h-5 w-16 rounded-full';
  }
  if (col.field === 'cpuCores' || col.field === 'memoryGb') {
    return 'h-3.5 w-10 rounded-sm';
  }
  const idx = (rowIdx + colIdx) % WIDTH_PATTERN.length;
  return `h-3.5 ${WIDTH_PATTERN[idx] ?? 'w-2/3'} rounded-sm`;
}
</script>

<template>
  <div
    aria-busy="true"
    class="flex min-h-0 flex-1 flex-col overflow-hidden select-none"
    data-testid="vxe-grid-skeleton"
    role="status"
  >
    <div
      v-if="showHeader && visibleColumns.length > 0"
      class="border-border bg-muted/35 flex h-9 shrink-0 items-center overflow-hidden border-b"
    >
      <div
        v-for="(col, colIdx) in visibleColumns"
        :key="col.field || `${col.type || 'col'}-${colIdx}`"
        :style="resolveColStyle(col)"
        class="flex h-full items-center px-3"
        :class="col.headerAlign === 'right' && 'justify-end'"
      >
        <div
          v-if="col.type === 'checkbox'"
          class="border-border/80 bg-background/60 size-3.5 rounded-[3px] border"
        ></div>
        <span
          v-else
          class="text-muted-foreground truncate text-xs font-medium"
        >
          {{ col.title || '' }}
        </span>
      </div>
    </div>

    <div class="divide-border/60 flex min-h-0 flex-1 flex-col divide-y overflow-hidden">
      <div
        v-for="rowIdx in rows"
        :key="rowIdx"
        :class="rowHeightClass"
        class="flex shrink-0 items-center overflow-hidden"
      >
        <template v-if="visibleColumns.length > 0">
          <div
            v-for="(col, colIdx) in visibleColumns"
            :key="col.field || `${col.type || 'col'}-${colIdx}`"
            :style="resolveColStyle(col)"
            class="flex items-center px-3"
            :class="col.align === 'center' && 'justify-center'"
          >
            <Skeleton
              v-if="col.type === 'checkbox'"
              class="size-3.5 rounded-[3px]"
            />
            <Skeleton
              v-else
              :class="resolveCellBarClass(col, rowIdx, colIdx)"
            />
          </div>
        </template>
        <div v-else class="flex w-full items-center gap-4 px-3">
          <Skeleton class="size-3.5 shrink-0 rounded-[3px]" />
          <Skeleton class="h-3.5 w-36 rounded-sm" />
          <Skeleton class="h-5 w-16 rounded-full" />
          <Skeleton class="h-3.5 flex-1 rounded-sm" />
          <Skeleton class="h-6 w-16 shrink-0 rounded-md" />
        </div>
      </div>
    </div>
  </div>
</template>
