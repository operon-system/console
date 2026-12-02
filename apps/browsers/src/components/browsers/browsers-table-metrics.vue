<script setup lang="ts">
import type { VueTable } from '@tanstack/vue-table';

import type { DataTableFeatures } from '@operon/common-ui';

import type { BrowserProfileRecord } from '../../api/browsers';

import { computed } from 'vue';

import {
  MetricCard,
  resolveTableMetricPresetKey,
  toggleTableMetricPreset,
} from '@operon/common-ui';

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

function sharePercent(count: number): number {
  return props.stats.total > 0
    ? Math.round((count / props.stats.total) * 100)
    : 0;
}

const cards = computed(() => [
  {
    key: 'all',
    label: $t('browsers.kpi_total'),
    icon: Globe,
    iconClass: 'text-muted-foreground',
    tone: 'neutral' as const,
    value: props.stats.total,
    subtext: `${props.stats.running}/${props.stats.total}`,
  },
  {
    key: 'running',
    label: $t('browsers.kpi_running'),
    icon: CheckCircle2,
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    columnId: 'status',
    filterValue: 'online',
    tone: 'emerald' as const,
    value: props.stats.running,
    subtext: `${sharePercent(props.stats.running)}%`,
  },
  {
    key: 'proxied',
    label: $t('browsers.kpi_proxied'),
    icon: Shield,
    iconClass: 'text-sky-600 dark:text-sky-400',
    columnId: 'proxy',
    filterValue: 'proxied',
    tone: 'sky' as const,
    value: props.stats.proxied,
    subtext: `${sharePercent(props.stats.proxied)}%`,
  },
  {
    key: 'direct',
    label: $t('browsers.kpi_direct'),
    icon: Wifi,
    iconClass: 'text-muted-foreground',
    columnId: 'proxy',
    filterValue: 'direct',
    tone: 'neutral' as const,
    value: props.stats.direct,
    subtext: `${sharePercent(props.stats.direct)}%`,
  },
]);

const activeKey = computed(() =>
  resolveTableMetricPresetKey(props.table, cards.value),
);
</script>

<template>
  <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
    <MetricCard
      v-for="card in cards"
      :key="card.key"
      interactive
      :active="activeKey === card.key"
      :icon="card.icon"
      :icon-class="card.iconClass"
      :label="card.label"
      :subtext="card.subtext"
      :tone="card.tone"
      :value="card.value"
      @click="toggleTableMetricPreset(props.table, card, activeKey)"
    />
  </div>
</template>
