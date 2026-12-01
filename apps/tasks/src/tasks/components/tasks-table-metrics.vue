<script setup lang="ts">
import type { VueTable } from '@tanstack/vue-table';

import type { Component } from 'vue';

import type { DataTableFeatures, MetricCardTone } from '@operon/common-ui';

import type { Task } from '../data/schema';

import { computed } from 'vue';

import {
  MetricCard,
  resolveTableMetricPresetKey,
  toggleTableMetricPreset,
} from '@operon/common-ui';

import { Progress } from '@operon-core/shadcn-ui';

import { CheckCircle2, Flame, Layers, Timer } from '@lucide/vue';

import { $t } from '../../locales';

interface TasksTableMetricsProps {
  metrics: {
    completionRate: number;
    done: number;
    highPriority: number;
    inProgress: number;
    total: number;
  };
  table: VueTable<DataTableFeatures, Task>;
}

interface MetricCardConfig {
  columnId?: 'priority' | 'status';
  filterValue?: string;
  icon: Component;
  iconClass: string;
  key: 'all' | 'done' | 'high' | 'in-progress';
  label: string;
  showProgress?: boolean;
  subtext: string;
  tone: MetricCardTone;
  value: number | string;
}

const props = defineProps<TasksTableMetricsProps>();

function sharePercent(count: number): number {
  return props.metrics.total > 0
    ? Math.round((count / props.metrics.total) * 100)
    : 0;
}

const metricCards = computed<MetricCardConfig[]>(() => [
  {
    key: 'all',
    label: $t('tasks.metric_all_label'),
    icon: Layers,
    iconClass: 'text-muted-foreground',
    tone: 'neutral',
    value: props.metrics.total,
    subtext: $t('tasks.metric_all_sub'),
  },
  {
    key: 'in-progress',
    label: $t('tasks.metric_in_progress_label'),
    icon: Timer,
    iconClass: 'text-sky-600 dark:text-sky-400',
    tone: 'sky',
    columnId: 'status',
    filterValue: 'in progress',
    value: props.metrics.inProgress,
    subtext: $t('tasks.metric_in_progress_sub', {
      percent: sharePercent(props.metrics.inProgress),
    }),
  },
  {
    key: 'high',
    label: $t('tasks.metric_high_label'),
    icon: Flame,
    iconClass: 'text-rose-600 dark:text-rose-400',
    tone: 'rose',
    columnId: 'priority',
    filterValue: 'high',
    value: props.metrics.highPriority,
    subtext: $t('tasks.metric_high_sub', {
      percent: sharePercent(props.metrics.highPriority),
    }),
  },
  {
    key: 'done',
    label: $t('tasks.metric_done_label'),
    icon: CheckCircle2,
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    tone: 'emerald',
    columnId: 'status',
    filterValue: 'done',
    showProgress: true,
    value: `${props.metrics.completionRate}%`,
    subtext: `${props.metrics.done}/${props.metrics.total}`,
  },
]);

const activeFilterKey = computed(() =>
  resolveTableMetricPresetKey(props.table, metricCards.value),
);
</script>

<template>
  <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
    <MetricCard
      v-for="card in metricCards"
      :key="card.key"
      interactive
      :active="activeFilterKey === card.key"
      :icon="card.icon"
      :icon-class="card.iconClass"
      :label="card.label"
      :subtext="card.subtext"
      :tone="card.tone"
      :value="card.value"
      @click="toggleTableMetricPreset(props.table, card, activeFilterKey)"
    >
      <template v-if="card.showProgress" #trailing>
        <div class="flex flex-1 items-center justify-end gap-2">
          <Progress
            :model-value="metrics.completionRate"
            class="h-1.5 max-w-16"
          />
          <span
            class="font-mono text-ui-caption whitespace-nowrap text-muted-foreground tabular-nums"
          >
            {{ card.subtext }}
          </span>
        </div>
      </template>
    </MetricCard>
  </div>
</template>
