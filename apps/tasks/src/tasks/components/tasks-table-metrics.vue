<script setup lang="ts">
import type { FooterMetricItem } from '@operon/common-ui';

import { computed } from 'vue';

import { OperonVxeFooterMetrics } from '@operon/common-ui';

import { CheckCircle2, Flame, Layers, Timer } from '@lucide/vue';

import { $t } from '../../locales';

interface TasksTableMetricsProps {
  loaded?: number;
  loading?: boolean;
  metrics: {
    completionRate: number;
    done: number;
    highPriority: number;
    inProgress: number;
    total: number;
  };
  selectedFilters: Record<string, string[]>;
  total?: number;
}

const props = withDefaults(defineProps<TasksTableMetricsProps>(), {
  loaded: undefined,
  loading: false,
  total: undefined,
});

const emit = defineEmits<{
  applyPreset: [columnId?: string, value?: string];
}>();

function sharePercent(count: number): number {
  return props.metrics.total > 0
    ? Math.round((count / props.metrics.total) * 100)
    : 0;
}

const items = computed<FooterMetricItem[]>(() => [
  {
    key: 'all',
    label: $t('tasks.metric_all_label'),
    icon: Layers,
    iconClass: 'text-muted-foreground',
    value: props.metrics.total,
    hint: $t('tasks.metric_all_sub'),
  },
  {
    key: 'in-progress',
    label: $t('tasks.metric_in_progress_label'),
    icon: Timer,
    iconClass: 'text-primary',
    columnId: 'status',
    filterValue: 'in progress',
    value: props.metrics.inProgress,
    hint: $t('tasks.metric_in_progress_sub', {
      percent: sharePercent(props.metrics.inProgress),
    }),
  },
  {
    key: 'high',
    label: $t('tasks.metric_high_label'),
    icon: Flame,
    iconClass: 'text-destructive',
    columnId: 'priority',
    filterValue: 'high',
    value: props.metrics.highPriority,
    hint: $t('tasks.metric_high_sub', {
      percent: sharePercent(props.metrics.highPriority),
    }),
  },
  {
    key: 'done',
    label: $t('tasks.metric_done_label'),
    icon: CheckCircle2,
    iconClass: 'text-success',
    columnId: 'status',
    filterValue: 'done',
    value: `${props.metrics.completionRate}%`,
    hint: `${props.metrics.done}/${props.metrics.total}`,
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
    data-testid="tasks-status-footer"
    @apply-preset="(col, val) => emit('applyPreset', col, val)"
  />
</template>
