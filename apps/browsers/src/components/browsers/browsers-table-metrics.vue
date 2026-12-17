<script setup lang="ts">
import type { FooterMetricItem } from '@operon/common-ui';

import { computed } from 'vue';

import { OperonVxeFooterMetrics } from '@operon/common-ui';

import { CheckCircle2, Globe, Shield, Wifi } from '@lucide/vue';

import { $t } from '../../locales';

interface Props {
  initialLoading?: boolean;
  loaded?: number;
  loading?: boolean;
  selectedFilters: Record<string, string[]>;
  stats: {
    direct: number;
    proxied: number;
    running: number;
    total: number;
  };
  total?: number;
}

const props = withDefaults(defineProps<Props>(), {
  initialLoading: false,
  loaded: undefined,
  loading: false,
  total: undefined,
});

const emit = defineEmits<{
  applyPreset: [columnId?: string, value?: string];
}>();

function sharePercent(count: number): number {
  return props.stats.total > 0
    ? Math.round((count / props.stats.total) * 100)
    : 0;
}

const items = computed<FooterMetricItem[]>(() => [
  {
    key: 'all',
    label: $t('browsers.kpi_total'),
    icon: Globe,
    iconClass: 'text-muted-foreground',
    value: props.stats.total,
  },
  {
    key: 'running',
    label: $t('browsers.kpi_running'),
    icon: CheckCircle2,
    iconClass: 'text-success',
    columnId: 'status',
    filterValue: 'running',
    value: props.stats.running,
    hint: `${sharePercent(props.stats.running)}%`,
  },
  {
    key: 'proxied',
    label: $t('browsers.kpi_proxied'),
    icon: Shield,
    iconClass: 'text-primary',
    columnId: 'proxy',
    filterValue: 'proxied',
    value: props.stats.proxied,
    hint: `${sharePercent(props.stats.proxied)}%`,
  },
  {
    key: 'direct',
    label: $t('browsers.kpi_direct'),
    icon: Wifi,
    iconClass: 'text-muted-foreground',
    columnId: 'proxy',
    filterValue: 'direct',
    value: props.stats.direct,
    hint: `${sharePercent(props.stats.direct)}%`,
  },
]);
</script>

<template>
  <OperonVxeFooterMetrics
    :initial-loading="initialLoading"
    :items="items"
    :loaded="loaded"
    :loading="loading"
    :selected-filters="selectedFilters"
    :total="total"
    data-testid="browsers-status-footer"
    @apply-preset="(col, val) => emit('applyPreset', col, val)"
  />
</template>
