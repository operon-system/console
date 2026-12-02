<script setup lang="ts">
import type { VueTable } from '@tanstack/vue-table';

import type { DataTableFeatures } from '@operon/common-ui';

import type { DriverReleaseItem } from '../../api/browsers';

import { computed } from 'vue';

import {
  MetricCard,
  resolveTableMetricPresetKey,
  toggleTableMetricPreset,
} from '@operon/common-ui';

import { CheckCircle2, Cpu, Download, ShieldCheck } from '@lucide/vue';

import { $t } from '../../locales';

interface Props {
  drivers: DriverReleaseItem[];
  table: VueTable<DataTableFeatures, DriverReleaseItem>;
}

const props = defineProps<Props>();

const stats = computed(() => {
  const total = props.drivers.length;
  const installed = props.drivers.filter((d) => d.installed).length;
  const available = total - installed;
  const lts = props.drivers.filter(
    (d) => d.channel.toLowerCase() === 'lts',
  ).length;
  return { available, installed, lts, total };
});

function sharePercent(count: number): number {
  return stats.value.total > 0
    ? Math.round((count / stats.value.total) * 100)
    : 0;
}

const cards = computed(() => [
  {
    key: 'all',
    label: $t('browsers.drivers_kpi_total'),
    icon: Cpu,
    iconClass: 'text-muted-foreground',
    tone: 'neutral' as const,
    value: stats.value.total,
    subtext: `${stats.value.installed}/${stats.value.total}`,
  },
  {
    key: 'installed',
    label: $t('browsers.drivers_kpi_installed'),
    icon: CheckCircle2,
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    columnId: 'installed',
    filterValue: 'installed',
    tone: 'emerald' as const,
    value: stats.value.installed,
    subtext: `${sharePercent(stats.value.installed)}%`,
  },
  {
    key: 'available',
    label: $t('browsers.drivers_kpi_available'),
    icon: Download,
    iconClass: 'text-sky-600 dark:text-sky-400',
    columnId: 'installed',
    filterValue: 'available',
    tone: 'sky' as const,
    value: stats.value.available,
    subtext: `${sharePercent(stats.value.available)}%`,
  },
  {
    key: 'lts',
    label: $t('browsers.drivers_kpi_lts'),
    icon: ShieldCheck,
    iconClass: 'text-amber-600 dark:text-amber-400',
    columnId: 'channel',
    filterValue: 'lts',
    tone: 'amber' as const,
    value: stats.value.lts,
    subtext: `${sharePercent(stats.value.lts)}%`,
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
