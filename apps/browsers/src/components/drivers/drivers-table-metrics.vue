<script setup lang="ts">
import type { FooterMetricItem } from '@operon/common-ui';

import type { DriverReleaseItem } from '../../api/browsers';

import { computed } from 'vue';

import { OperonVxeFooterMetrics } from '@operon/common-ui';

import { CheckCircle2, Download, ShieldCheck } from '@lucide/vue';

import { $t } from '../../locales';

interface Props {
  drivers: DriverReleaseItem[];
  initialLoading?: boolean;
  loaded?: number;
  loading?: boolean;
  selectedFilters: Record<string, string[]>;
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

const items = computed<FooterMetricItem[]>(() => [
  {
    key: 'installed',
    label: $t('browsers.drivers_kpi_installed'),
    icon: CheckCircle2,
    iconClass: 'text-success',
    columnId: 'installed',
    filterValue: 'installed',
    value: stats.value.installed,
    hint: `${sharePercent(stats.value.installed)}%`,
  },
  {
    key: 'available',
    label: $t('browsers.drivers_kpi_available'),
    icon: Download,
    iconClass: 'text-primary',
    columnId: 'installed',
    filterValue: 'available',
    value: stats.value.available,
    hint: `${sharePercent(stats.value.available)}%`,
  },
  {
    key: 'lts',
    label: $t('browsers.drivers_kpi_lts'),
    icon: ShieldCheck,
    iconClass: 'text-warning',
    columnId: 'channel',
    filterValue: 'lts',
    value: stats.value.lts,
    hint: `${sharePercent(stats.value.lts)}%`,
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
    data-testid="drivers-status-footer"
    @apply-preset="(col, val) => emit('applyPreset', col, val)"
  />
</template>
