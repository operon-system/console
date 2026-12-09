<script setup lang="ts">
import type { FooterMetricItem } from '@operon/common-ui';

import { computed } from 'vue';

import { OperonVxeFooterMetrics } from '@operon/common-ui';

import { Archive, Building2, CheckCircle2 } from '@lucide/vue';

import { $t } from '../locales';

interface Props {
  activeWorkspaceName: string;
  activeWorkspaceSlug: string;
  loaded?: number;
  loading?: boolean;
  selectedFilters: Record<string, string[]>;
  stats: {
    active: number;
    inactive: number;
    total: number;
  };
  total?: number;
}

const props = withDefaults(defineProps<Props>(), {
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
    label: $t('workspaces.kpi_total'),
    icon: Building2,
    iconClass: 'text-muted-foreground',
    value: props.stats.total,
    hint: `${props.stats.active}/${props.stats.total}`,
  },
  {
    key: 'active',
    label: $t('workspaces.kpi_status_active'),
    icon: CheckCircle2,
    iconClass: 'text-success',
    columnId: 'status',
    filterValue: 'active',
    value: props.stats.active,
    hint: `${sharePercent(props.stats.active)}%`,
  },
  {
    key: 'archived',
    label: $t('workspaces.kpi_archived'),
    icon: Archive,
    iconClass: 'text-muted-foreground',
    columnId: 'status',
    filterValue: 'archived',
    value: props.stats.inactive,
    hint: `${sharePercent(props.stats.inactive)}%`,
  },
]);
</script>

<template>
  <OperonVxeFooterMetrics
    :items="items"
    :loaded="loaded"
    :loading="loading"
    :selected-filters="selectedFilters"
    :total="total"
    data-testid="workspaces-status-footer"
    @apply-preset="(col, val) => emit('applyPreset', col, val)"
  />
</template>
