<script lang="ts" setup>
import type { FooterMetricItem } from '@operon/common-ui';

import type { PackRow } from '../../db';
import type { HubDownloadPeriod, HubPackSummary } from '../../quiz-repo';

import { computed } from 'vue';

import { OperonVxeFooterMetrics } from '@operon/common-ui';

import {
  CheckCircle2,
  CloudDownload,
  Download,
  Layers,
  RefreshCw,
} from '@lucide/vue';

import { $t } from '../../locales';
import {
  formatDownloadCount,
  getPackDownloads,
  resolveHubPackState,
} from './columns';

const props = withDefaults(
  defineProps<{
    downloadPeriod?: HubDownloadPeriod;
    initialLoading?: boolean;
    installedMap: Record<string, PackRow>;
    loaded?: number;
    loading?: boolean;
    packs: readonly HubPackSummary[];
    selectedFilters: Record<string, string[]>;
    total?: number;
  }>(),
  {
    downloadPeriod: 'total',
    initialLoading: false,
    loaded: undefined,
    loading: false,
    total: undefined,
  },
);

const emit = defineEmits<{
  applyPreset: [columnId?: string, value?: string];
}>();

const stats = computed(() => {
  let available = 0;
  let downloads = 0;
  let installed = 0;
  let update = 0;
  for (const pack of props.packs) {
    const state = resolveHubPackState(pack, props.installedMap);
    if (state === 'available') available += 1;
    else if (state === 'installed') installed += 1;
    else update += 1;
    downloads += getPackDownloads(pack, props.downloadPeriod);
  }
  return {
    available,
    downloads,
    installed,
    totalPacks: props.packs.length,
    update,
  };
});

const items = computed<FooterMetricItem[]>(() => {
  const list: FooterMetricItem[] = [
    {
      icon: Layers,
      key: 'all',
      label: $t('quiz.allLabel'),
      value: stats.value.totalPacks,
    },
    {
      columnId: 'state',
      filterValue: 'available',
      icon: CloudDownload,
      iconClass: 'text-primary',
      key: 'available',
      label: $t('quiz.statusAvailable'),
      value: stats.value.available,
    },
    {
      columnId: 'state',
      filterValue: 'installed',
      icon: CheckCircle2,
      iconClass: 'text-success',
      key: 'installed',
      label: $t('quiz.hubInstalled'),
      value: stats.value.installed,
    },
  ];
  if (stats.value.update > 0) {
    list.push({
      columnId: 'state',
      filterValue: 'update',
      icon: RefreshCw,
      iconClass: 'text-warning',
      key: 'update',
      label: $t('quiz.statusUpdateAvailable'),
      value: stats.value.update,
    });
  }
  if (stats.value.downloads > 0) {
    list.push({
      icon: Download,
      key: 'downloads',
      label: $t('quiz.hubColDownloads'),
      value: formatDownloadCount(stats.value.downloads),
    });
  }
  return list;
});
</script>

<template>
  <OperonVxeFooterMetrics
    :initial-loading="initialLoading"
    :items="items"
    :loaded="loaded"
    :loading="loading"
    :selected-filters="selectedFilters"
    :total="total"
    data-testid="quiz-hub-footer-metrics"
    @apply-preset="(col, val) => emit('applyPreset', col, val)"
  />
</template>
