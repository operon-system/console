<script setup lang="ts">
import type { TableFilterField } from './types';

import { computed } from 'vue';

import { $t } from '@operon/locales';

import {
  Badge,
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@operon-core/shadcn-ui';

import { RotateCcw, X } from '@lucide/vue';

import TableFacetChecklist from './TableFacetChecklist.vue';

const props = withDefaults(
  defineProps<{
    facetCounts?: Record<string, Map<string, number>>;
    fields: TableFilterField[];
    hasExtraFilters?: boolean;
    selectedFilters: Record<string, string[]>;
  }>(),
  {
    facetCounts: undefined,
    hasExtraFilters: false,
  },
);

const emit = defineEmits<{
  clearAll: [];
  clearField: [columnId: string];
  toggle: [columnId: string, value: string];
}>();

const activeEntries = computed(() => {
  return props.fields.flatMap((field) => {
    const values = props.selectedFilters[field.columnId] ?? [];
    if (values.length === 0) return [];
    const selected = new Set(values);
    const matchedLabels = field.options
      .filter((opt) => selected.has(opt.value))
      .map((opt) => opt.label);
    const unmatchedLabels = values.filter(
      (val) => !field.options.some((opt) => opt.value === val),
    );
    const selectedLabels = [...matchedLabels, ...unmatchedLabels];
    return [
      {
        displayLabel: selectedLabels.slice(0, 2).join(', '),
        field,
        fullLabel: selectedLabels.join(', '),
        overflowCount: Math.max(0, selectedLabels.length - 2),
        selectedValues: values,
      },
    ];
  });
});

const hasAnyActive = computed(
  () => activeEntries.value.length > 0 || Boolean(props.hasExtraFilters),
);

const showBulkClear = computed(
  () =>
    activeEntries.value.length > 1 ||
    (activeEntries.value.length > 0 && Boolean(props.hasExtraFilters)),
);
</script>

<template>
  <div
    v-if="hasAnyActive"
    data-testid="data-table-active-filters"
    class="flex flex-wrap items-center gap-1.5"
  >
    <div
      v-for="entry in activeEntries"
      :key="entry.field.columnId"
      class="border-border bg-card inline-flex h-7 items-center overflow-hidden rounded-md border text-xs"
    >
      <Popover>
        <PopoverTrigger as-child>
          <button
            type="button"
            :title="entry.overflowCount > 0 ? entry.fullLabel : undefined"
            class="hover:bg-accent inline-flex h-full cursor-pointer items-center gap-1.5 px-2 transition-colors"
          >
            <component
              :is="entry.field.icon"
              v-if="entry.field.icon"
              class="text-muted-foreground size-3.5 shrink-0"
            />
            <span class="text-muted-foreground">{{ entry.field.title }}:</span>
            <span class="text-foreground font-medium">
              {{ entry.displayLabel }}
            </span>
            <Badge
              v-if="entry.overflowCount > 0"
              variant="secondary"
              class="rounded-sm px-1 font-mono text-ui-caption font-normal tabular-nums"
            >
              +{{ entry.overflowCount }}
            </Badge>
          </button>
        </PopoverTrigger>
        <PopoverContent class="w-[210px] p-0" align="start">
          <TableFacetChecklist
            :facets="facetCounts?.[entry.field.columnId]"
            :options="entry.field.options"
            :placeholder="entry.field.title"
            :selected-values="entry.selectedValues"
            @clear="emit('clearField', entry.field.columnId)"
            @toggle="(val) => emit('toggle', entry.field.columnId, val)"
          />
        </PopoverContent>
      </Popover>

      <button
        type="button"
        data-testid="active-filter-clear"
        class="border-border text-muted-foreground hover:bg-accent hover:text-foreground inline-flex h-full cursor-pointer items-center border-l px-1.5 transition-colors"
        :aria-label="$t('common.table.clearFilters')"
        @click="emit('clearField', entry.field.columnId)"
      >
        <X class="size-3" />
      </button>
    </div>

    <slot name="chips"></slot>

    <Button
      v-if="showBulkClear"
      variant="outline"
      size="sm"
      data-testid="active-filters-clear"
      :title="$t('common.table.clearFilters')"
      :aria-label="$t('common.table.clearFilters')"
      class="border-border/80 text-muted-foreground hover:text-foreground size-7 border-dashed p-0 text-xs font-normal sm:w-auto sm:gap-1.5 sm:px-2"
      @click="emit('clearAll')"
    >
      <RotateCcw data-icon="inline-start" />
      <span class="sr-only sm:not-sr-only">{{ $t('common.clear') }}</span>
    </Button>
  </div>
</template>
