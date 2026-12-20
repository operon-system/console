<script setup lang="ts">
import type { Component } from 'vue';

import { computed } from 'vue';

import { $t } from '@operon/locales';

import { Skeleton, Spinner } from '@operon-core/shadcn-ui';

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
    initialLoading?: boolean;
    items: FooterMetricItem[];
    loaded?: number;
    loading?: boolean;
    selectedFilters?: Record<string, string[]>;
    total?: number;
  }>(),
  {
    initialLoading: false,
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
  return `${$t('common.total')} ${props.total}`;
});

function isInteractive(item: FooterMetricItem): boolean {
  if (item.clickable === false) return false;
  return Boolean(
    item.onClick || item.key === 'all' || (item.columnId && item.filterValue),
  );
}

function resolveButtonClass(item: FooterMetricItem): string {
  const isSelectedFilter = activeKey.value === item.key && item.key !== 'all';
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
    class="flex w-full items-stretch sm:items-center sm:justify-between sm:gap-x-2"
    data-testid="operon-footer-metrics"
  >
    <div
      class="flex min-w-0 flex-1 items-stretch sm:flex-nowrap sm:items-center sm:gap-0.5 sm:overflow-x-auto sm:[scrollbar-width:none] sm:[&::-webkit-scrollbar]:hidden"
    >
      <component
        :is="isInteractive(item) ? 'button' : 'span'"
        v-for="item in items"
        :key="item.key"
        :type="isInteractive(item) ? 'button' : undefined"
        :aria-pressed="isInteractive(item) ? activeKey === item.key : undefined"
        :data-testid="`metric-footer-${item.key}`"
        :title="
          item.hint
            ? `${item.label}: ${item.value} (${item.hint})`
            : `${item.label}: ${item.value}`
        "
        :class="
          isInteractive(item)
            ? [
                'flex h-auto min-w-0 flex-1 cursor-pointer flex-col-reverse items-center justify-center gap-0.5 rounded-md border-l border-border/50 px-1 py-1.5 text-center leading-none transition-colors first:border-l-0 sm:h-5 sm:flex-none sm:flex-row sm:items-center sm:justify-start sm:gap-1 sm:border-0 sm:px-1.5 sm:py-0 sm:text-left',
                resolveButtonClass(item),
              ]
            : 'text-muted-foreground flex h-auto min-w-0 flex-1 flex-col-reverse items-center justify-center gap-0.5 border-l border-border/50 px-1 py-1.5 text-center leading-none sm:h-5 sm:flex-none sm:flex-row sm:items-center sm:justify-start sm:gap-1 sm:border-0 sm:px-1.5 sm:py-0 sm:text-left'
        "
        @click="isInteractive(item) && handleClick(item)"
      >
        <component
          :is="item.icon"
          v-if="item.icon"
          class="hidden size-3 shrink-0 sm:block"
          :class="item.iconClass"
        />
        <span
          class="text-[10.5px] leading-tight font-normal sm:text-[11px] sm:leading-none sm:whitespace-nowrap"
          >{{ item.label }}</span
        >
        <Skeleton
          v-if="initialLoading"
          class="h-3.5 w-6 rounded-xs sm:h-3 sm:w-5"
          :data-testid="`metric-footer-${item.key}-skeleton`"
        />
        <span
          v-else
          class="font-mono text-sm leading-none font-semibold tabular-nums sm:text-[11px] sm:font-medium"
          >{{ item.value }}</span
        >
      </component>
    </div>

    <div
      :class="
        $slots['extra-right']
          ? 'flex shrink-0 items-center gap-2 pl-2 whitespace-nowrap sm:pl-0'
          : 'hidden shrink-0 items-center gap-2 whitespace-nowrap sm:flex'
      "
    >
      <slot name="extra-right"></slot>
      <div
        v-if="loading || ratioText"
        class="text-muted-foreground hidden items-center gap-1.5 font-mono text-[11px] tabular-nums sm:flex"
        data-testid="footer-rows-ratio"
      >
        <Spinner v-if="loading" class="size-3" />
        <span v-if="ratioText">{{ ratioText }}</span>
      </div>
    </div>
  </div>
</template>
