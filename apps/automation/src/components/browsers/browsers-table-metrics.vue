<script setup lang="ts">
import type { VueTable } from '@tanstack/vue-table';

import type { DataTableFeatures } from '@operon/common-ui';

import type { BrowserProfileRecord } from '../../api/browsers';

import { computed } from 'vue';

import { Card } from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { CheckCircle2, Globe, Shield, Wifi } from '@lucide/vue';

import { $t } from '../../locales';

interface Props {
  stats: {
    direct: number;
    proxied: number;
    running: number;
    total: number;
  };
  table: VueTable<DataTableFeatures, BrowserProfileRecord>;
}

const props = defineProps<Props>();

type PresetKey = 'all' | 'direct' | 'proxied' | 'running';

function sharePercent(count: number): number {
  return props.stats.total > 0
    ? Math.round((count / props.stats.total) * 100)
    : 0;
}

const cards = computed(() => [
  {
    key: 'all' as PresetKey,
    label: $t('automation.browsers.kpi_total'),
    icon: Globe,
    value: props.stats.total,
    subtext: `${props.stats.running}/${props.stats.total}`,
  },
  {
    key: 'running' as PresetKey,
    label: $t('automation.browsers.kpi_running'),
    icon: CheckCircle2,
    columnId: 'status',
    filterValue: 'online',
    value: props.stats.running,
    subtext: `${sharePercent(props.stats.running)}%`,
  },
  {
    key: 'proxied' as PresetKey,
    label: $t('automation.browsers.kpi_proxied'),
    icon: Shield,
    columnId: 'proxy',
    filterValue: 'proxied',
    value: props.stats.proxied,
    subtext: `${sharePercent(props.stats.proxied)}%`,
  },
  {
    key: 'direct' as PresetKey,
    label: $t('automation.browsers.kpi_direct'),
    icon: Wifi,
    columnId: 'proxy',
    filterValue: 'direct',
    value: props.stats.direct,
    subtext: `${sharePercent(props.stats.direct)}%`,
  },
]);

const activeKey = computed<string>(() => {
  const filters = props.table.atoms.columnFilters.get();
  if (filters.length === 0) return 'all';
  if (filters.length === 1 && filters[0]) {
    const first = filters[0];
    const val = Array.isArray(first.value) ? first.value : [];
    const matched = cards.value.find(
      (c) =>
        c.columnId === first.id && val.length === 1 && val[0] === c.filterValue,
    );
    if (matched) return matched.key;
  }
  return 'custom';
});

function applyPreset(card: (typeof cards.value)[number]) {
  const shouldClear = card.key === 'all' || activeKey.value === card.key;
  props.table.resetColumnFilters();
  if (!shouldClear && card.columnId && card.filterValue) {
    props.table.getColumn(card.columnId)?.setFilterValue([card.filterValue]);
  }
}
</script>

<template>
  <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
    <button
      v-for="card in cards"
      :key="card.key"
      type="button"
      class="focus-visible:ring-ring rounded-lg text-left focus-visible:ring-1 focus-visible:outline-none"
      :aria-pressed="activeKey === card.key"
      @click="applyPreset(card)"
    >
      <Card
        :class="
          cn(
            'relative gap-0 overflow-hidden px-4 py-3 shadow-none transition-colors',
            activeKey === card.key
              ? 'border-primary bg-accent/40 after:bg-primary after:absolute after:inset-x-0 after:bottom-0 after:h-0.5'
              : 'hover:border-border hover:bg-accent/20',
          )
        "
      >
        <div class="flex items-center justify-between">
          <span class="text-ui-caption font-medium text-muted-foreground">
            {{ card.label }}
          </span>
          <component
            :is="card.icon"
            :class="
              cn(
                'size-3.5',
                activeKey === card.key
                  ? 'text-primary'
                  : 'text-muted-foreground',
              )
            "
          />
        </div>
        <div class="mt-2 flex items-baseline justify-between gap-2">
          <span
            class="font-mono text-2xl font-semibold text-foreground tabular-nums"
          >
            {{ card.value }}
          </span>
          <span
            class="text-ui-caption font-mono text-muted-foreground tabular-nums"
          >
            {{ card.subtext }}
          </span>
        </div>
      </Card>
    </button>
  </div>
</template>
