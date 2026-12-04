<script setup lang="ts">
import { computed } from 'vue';

import {
  MetricCard,
  resolveFilterMetricPresetKey,
  toggleFilterMetricPreset,
} from '@operon/common-ui';

import { Archive, Building2, CheckCircle2, Shield } from '@lucide/vue';

import { $t } from '../locales';

interface Props {
  activeWorkspaceName: string;
  activeWorkspaceSlug: string;
  selectedFilters: Record<string, string[]>;
  stats: {
    active: number;
    inactive: number;
    local: number;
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
    label: $t('workspaces.kpi_total'),
    icon: Building2,
    iconClass: 'text-muted-foreground',
    tone: 'neutral' as const,
    value: props.stats.total,
    subtext: `${props.stats.active}/${props.stats.total}`,
  },
  {
    key: 'active',
    label: $t('workspaces.kpi_status_active'),
    icon: CheckCircle2,
    iconClass: 'text-success',
    columnId: 'status',
    filterValue: 'active',
    tone: 'emerald' as const,
    value: props.stats.active,
    subtext: `${sharePercent(props.stats.active)}%`,
  },
  {
    key: 'archived',
    label: $t('workspaces.kpi_archived'),
    icon: Archive,
    iconClass: 'text-muted-foreground',
    columnId: 'status',
    filterValue: 'archived',
    tone: 'neutral' as const,
    value: props.stats.inactive,
    subtext: `${sharePercent(props.stats.inactive)}%`,
  },
  {
    key: 'current',
    label: $t('workspaces.kpi_active_ws'),
    icon: Shield,
    iconClass: 'text-primary',
    columnId: 'plan',
    filterValue: 'local',
    tone: 'sky' as const,
    value: props.activeWorkspaceName || '-',
    subtext: props.activeWorkspaceSlug || '',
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
