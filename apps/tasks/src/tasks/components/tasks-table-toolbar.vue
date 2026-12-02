<script setup lang="ts">
import type { VueTable } from '@tanstack/vue-table';

import type {
  DataTableDensity,
  DataTableFeatures,
  DataTableFilterField,
} from '@operon/common-ui';

import type { LinkedBrowserOption } from '../../api/tasks';
import type { Task } from '../data/schema';

import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

import {
  DataTableActiveFilters,
  DataTableDensityToggle,
  DataTableFilterMenu,
  DataTableViewOptions,
} from '@operon/common-ui';

import {
  Button,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  Kbd,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import {
  CircleDot,
  Gauge,
  Globe,
  Search,
  Star,
  Tag,
  User,
  X,
} from '@lucide/vue';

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

const searchWrapperRef = ref<HTMLElement | null>(null);

const searchQuery = computed(
  () => (props.table.getColumn('title')?.getFilterValue() as string) ?? '',
);

function setSearch(value: number | string) {
  props.table.getColumn('title')?.setFilterValue(String(value) || undefined);
}

function handleGlobalSlash(e: KeyboardEvent) {
  if (
    e.key !== '/' ||
    e.metaKey ||
    e.ctrlKey ||
    e.altKey ||
    !searchWrapperRef.value?.offsetParent ||
    ['INPUT', 'SELECT', 'TEXTAREA'].includes(
      (e.target as HTMLElement | null)?.tagName ?? '',
    )
  ) {
    return;
  }
  e.preventDefault();
  searchWrapperRef.value.querySelector('input')?.focus();
}

onMounted(() => window.addEventListener('keydown', handleGlobalSlash));
onBeforeUnmount(() => window.removeEventListener('keydown', handleGlobalSlash));
</script>

<template>
  <div class="flex flex-col gap-2">
    <div
      class="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between"
    >
      <div class="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
        <div ref="searchWrapperRef" class="w-full sm:w-[230px] lg:w-[260px]">
          <InputGroup class="bg-background h-8">
            <InputGroupAddon align="inline-start" class="pointer-events-none">
              <Search class="size-3.5 opacity-70" />
            </InputGroupAddon>
            <InputGroupInput
              :model-value="searchQuery"
              :placeholder="$t('tasks.filter_placeholder')"
              class="h-full text-ui-input"
              @update:model-value="setSearch"
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                v-if="searchQuery"
                size="icon-xs"
                variant="ghost"
                :title="$t('tasks.clear_search')"
                @click="setSearch('')"
              >
                <X class="size-3.5" />
              </InputGroupButton>
              <Kbd v-else class="pointer-events-none text-ui-caption">/</Kbd>
            </InputGroupAddon>
          </InputGroup>
        </div>

        <DataTableFilterMenu :fields="filterFields" :table="table" />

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
            :class="
              favoritesOnly ? 'fill-amber-400 text-amber-400' : 'opacity-70'
            "
          />
          {{ $t('tasks.pinned') }}
        </Button>
      </div>

      <div class="flex shrink-0 items-center gap-2">
        <DataTableDensityToggle
          :model-value="density"
          @update:model-value="(val) => emit('update:density', val)"
        />

        <DataTableViewOptions :table="table" />
      </div>
    </div>

    <DataTableActiveFilters :fields="filterFields" :table="table" />
  </div>
</template>
