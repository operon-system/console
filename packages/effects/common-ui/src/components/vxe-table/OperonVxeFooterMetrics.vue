<script setup lang="ts">
import type { Component } from 'vue';

import { computed } from 'vue';

import { Spinner } from '@operon-core/shadcn-ui';

import {
  resolveFilterMetricPresetKey,
  toggleFilterMetricPreset,
} from '../metric-card';

export interface FooterMetricItem {
  clickable?: boolean;
  columnId?: string;
  filterValue?: string;
  hint?: string;
  icon?: Component;
  iconClass?: string;
  key: string;
  label: string;
  onClick?: () => void;
  value: number | string;
}

const props = withDefaults(
  defineProps<{
    items: FooterMetricItem[];
    loaded?: number;
    loading?: boolean;
    selectedFilters?: Record<string, string[]>;
    total?: number;
  }>(),
  {
    loaded: undefined,
    loading: false,
    selectedFilters: () => ({}),
    total: undefined,
  },
);

const emit = defineEmits<{
  applyPreset: [columnId?: string, value?: string];
}>();

const presetItems = computed(() =>
  props.items.filter(
    (item) => item.key === 'all' || (item.columnId && item.filterValue),
  ),
);

const activeKey = computed(() =>
  resolveFilterMetricPresetKey(props.selectedFilters, presetItems.value),
);

const allSourceTotal = computed(() => {
  const allItem = props.items.find((item) => item.key === 'all');
  return typeof allItem?.value === 'number' ? allItem.value : undefined;
});

const ratioText = computed(() => {
  if (props.total === undefined) return '';
  if (props.loaded !== undefined && props.loaded < props.total) {
    return `${props.loaded} / ${props.total}`;
  }
  if (
    allSourceTotal.value !== undefined &&
    props.total !== allSourceTotal.value
  ) {
    return `${props.total} / ${allSourceTotal.value}`;
  }
  return '';
});

function isInteractive(item: FooterMetricItem): boolean {
  if (item.clickable === false) return false;
  return Boolean(
    item.onClick || item.key === 'all' || (item.columnId && item.filterValue),
  );
}

function resolveButtonClass(item: FooterMetricItem): string {
  const isSelectedFilter =
    activeKey.value === item.key && item.key !== 'all';
  if (isSelectedFilter) {
    return 'bg-primary/15 text-foreground font-medium ring-1 ring-primary/25';
  }
  if (item.key === 'all' && activeKey.value === 'all') {
    return 'text-foreground font-medium hover:bg-muted/80';
  }
  return 'text-muted-foreground hover:bg-muted/80 hover:text-foreground';
}

function handleClick(item: FooterMetricItem) {
  if (!isInteractive(item)) return;
  if (item.onClick) {
    item.onClick();
    return;
  }
  toggleFilterMetricPreset(item, activeKey.value, (col, val) =>
    emit('applyPreset', col, val),
  );
}
</script>

<template>
  <div
    class="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-0.5"
    data-testid="operon-footer-metrics"
  >
    <div class="flex flex-wrap items-center gap-0.5">
      <template v-for="item in items" :key="item.key">
        <button
          v-if="isInteractive(item)"
          type="button"
          :aria-pressed="activeKey === item.key"
          :data-testid="`metric-footer-${item.key}`"
          :title="
            item.hint
              ? `${item.label}: ${item.value} (${item.hint})`
              : `${item.label}: ${item.value}`
          "
          class="inline-flex h-5 cursor-pointer items-center gap-1 rounded-xs px-1.5 text-[11px] leading-none whitespace-nowrap tabular-nums transition-colors"
          :class="resolveButtonClass(item)"
          @click="handleClick(item)"
        >
          <component
            :is="item.icon"
            v-if="item.icon"
            class="size-3 shrink-0"
            :class="item.iconClass"
          />
          <span>{{ item.label }}</span>
          <span class="font-mono font-medium">{{ item.value }}</span>
        </button>

        <span
          v-else
          :data-testid="`metric-footer-${item.key}`"
          :title="
            item.hint
              ? `${item.label}: ${item.value} (${item.hint})`
              : `${item.label}: ${item.value}`
          "
          class="text-muted-foreground inline-flex h-5 items-center gap-1 px-1.5 text-[11px] leading-none whitespace-nowrap tabular-nums"
        >
          <component
            :is="item.icon"
            v-if="item.icon"
            class="size-3 shrink-0"
            :class="item.iconClass"
          />
          <span>{{ item.label }}</span>
          <span class="font-mono font-medium">{{ item.value }}</span>
        </span>
      </template>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <slot name="extra-right"></slot>
      <div
        v-if="loading || ratioText"
        class="text-muted-foreground flex items-center gap-1.5 font-mono text-[11px] tabular-nums"
        data-testid="footer-rows-ratio"
      >
        <Spinner v-if="loading" class="size-3" />
        <span v-if="ratioText">{{ ratioText }}</span>
      </div>
    </div>
  </div>
</template>
