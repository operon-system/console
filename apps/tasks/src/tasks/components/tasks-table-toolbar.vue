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
    :fields="filterFields"
    :has-extra-filters="favoritesOnly"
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
              ? 'border-amber-500/40 bg-amber-500/8 font-medium text-amber-600 dark:text-amber-400'
              : 'border-border/80 text-muted-foreground hover:text-foreground',
          )
        "
        @click="emit('update:favoritesOnly', !favoritesOnly)"
      >
        <Star
          class="mr-1.5 size-3.5"
          :class="favoritesOnly ? 'fill-amber-400 text-amber-400' : 'opacity-70'"
        />
        {{ $t('tasks.pinned') }}
      </Button>
    </template>
  </DataTableToolbar>
</template>
