<script setup lang="ts">
import type { VueTable } from '@tanstack/vue-table';

import type {
  DataTableDensity,
  DataTableFeatures,
  DataTableFilterField,
} from '@operon/common-ui';

import type { LinkedBrowserOption } from '../../api/tasks';
import type { Task } from '../data/schema';

import { computed } from 'vue';

import { DataTableToolbar } from '@operon/common-ui';

import { Button } from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { CircleDot, Gauge, Globe, Star, Tag, User } from '@lucide/vue';

import { $t } from '../../locales';
import {
  assignees,
  getLabelText,
  getPriorityText,
  getStatusText,
  labels,
  priorities,
  statuses,
} from '../data/data';

interface TasksTableToolbarProps {
  browsers?: LinkedBrowserOption[];
  density: DataTableDensity;
  favoritesOnly: boolean;
  isFiltered: boolean;
  onExportCsv?: () => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  table: VueTable<DataTableFeatures, Task>;
}

const props = defineProps<TasksTableToolbarProps>();

const emit = defineEmits<{
  reset: [];
  'update:density': [value: DataTableDensity];
  'update:favoritesOnly': [value: boolean];
}>();

const browserFilterOptions = computed(() => [
  { icon: Globe, label: $t('tasks.unassigned'), value: '__unassigned__' },
  ...(props.browsers ?? []).map((b) => ({
    icon: Globe,
    label: b.name,
    value: b.id,
  })),
]);

const filterFields = computed<DataTableFilterField[]>(() => {
  const fields: DataTableFilterField[] = [
    {
      columnId: 'status',
      icon: CircleDot,
      options: statuses.map((s) => ({
        ...s,
        label: getStatusText(s.value, s.label),
      })),
      title: $t('tasks.col_status'),
    },
    {
      columnId: 'priority',
      icon: Gauge,
      options: priorities.map((p) => ({
        ...p,
        label: getPriorityText(p.value, p.label),
      })),
      title: $t('tasks.col_priority'),
    },
    {
      columnId: 'label',
      icon: Tag,
      options: labels.map((l) => ({
        ...l,
        label: getLabelText(l.value, l.label),
      })),
      title: $t('tasks.col_label'),
    },
    {
      columnId: 'assignee',
      icon: User,
      options: assignees,
      title: $t('tasks.col_assignee'),
    },
  ];
  if (browserFilterOptions.value.length > 1) {
    fields.push({
      columnId: 'browserId',
      icon: Globe,
      options: browserFilterOptions.value,
      title: $t('tasks.col_browser'),
    });
  }
  return fields;
});
</script>

<template>
  <DataTableToolbar
    :clear-search-label="$t('tasks.clear_search')"
    :density="density"
    :export-label="$t('tasks.export_csv')"
    :fields="filterFields"
    :has-extra-filters="favoritesOnly"
    :on-export-csv="onExportCsv"
    :on-refresh="onRefresh"
    :refreshing="refreshing"
    search-column-id="title"
    :search-placeholder="$t('tasks.filter_placeholder')"
    :table="table"
    @reset="emit('reset')"
    @update:density="(val) => emit('update:density', val)"
  >
    <template #filters-extra>
      <Button
        variant="outline"
        size="sm"
        :class="
          cn(
            'h-8 border-dashed text-xs font-normal transition-colors',
          favoritesOnly
            ? 'border-warning/40 bg-warning/10 font-medium text-warning'
            : 'border-border/80 text-muted-foreground hover:text-foreground',
        )
      "
      @click="emit('update:favoritesOnly', !favoritesOnly)"
    >
      <Star
        data-icon="inline-start"
        :class="cn(favoritesOnly ? 'fill-warning text-warning' : 'opacity-70')"
      />
        {{ $t('tasks.pinned') }}
      </Button>
    </template>
  </DataTableToolbar>
</template>
