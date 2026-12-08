<script setup lang="ts">
import { computed } from 'vue';

import {
  MetricCard,
  resolveFilterMetricPresetKey,
  toggleFilterMetricPreset,
} from '@operon/common-ui';

import { CheckCircle2, Globe, Shield, Wifi } from '@lucide/vue';

import { $t } from '../../locales';

interface Props {
  selectedFilters: Record<string, string[]>;
  stats: {
    direct: number;
    proxied: number;
    running: number;
    total: number;
  };
}

const props = defineProps<Props>();

const emit = defineEmits<{
  applyPreset: [columnId?: string, value?: string];
}>();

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
    iconClass: 'text-success',
    columnId: 'status',
    filterValue: 'running',
    tone: 'emerald' as const,
    value: props.stats.running,
    subtext: `${sharePercent(props.stats.running)}%`,
  },
  {
    key: 'proxied',
    label: $t('browsers.kpi_proxied'),
    icon: Shield,
    iconClass: 'text-primary',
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
  resolveFilterMetricPresetKey(props.selectedFilters, cards.value),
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
      @click="
        toggleFilterMetricPreset(card, activeKey, (col, val) =>
          emit('applyPreset', col, val),
        )
      "
    />
  </div>
</template>
