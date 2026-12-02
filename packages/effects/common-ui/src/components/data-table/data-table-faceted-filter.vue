<script setup lang="ts" generic="TData extends RowData">
import type { Column, RowData } from '@tanstack/vue-table';

import type { DataTableFeatures } from './features';
import type { DataTableFacetOption } from './types';

import { computed } from 'vue';

import {
  Badge,
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Separator,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { PlusCircle } from '@lucide/vue';

import DataTableFacetChecklist from './data-table-facet-checklist.vue';
import { getColumnSelectedValues } from './facet-utils';

interface DataTableFacetedFilterProps {
  column?: Column<DataTableFeatures, TData, any>;
  options: DataTableFacetOption[];
  title?: string;
}

const props = defineProps<DataTableFacetedFilterProps>();

const selectedValues = computed(() => getColumnSelectedValues(props.column));
</script>

<template>
  <Popover>
    <PopoverTrigger as-child>
      <Button
        variant="outline"
        size="sm"
        :class="
          cn(
            'h-8 border-dashed font-normal transition-colors',
            selectedValues.size > 0
              ? 'border-primary/40 bg-primary/5 text-foreground font-medium'
              : 'border-border/80 text-muted-foreground hover:text-foreground',
          )
        "
      >
        <PlusCircle class="mr-1.5 size-3.5 opacity-70" />
        {{ title }}
        <template v-if="selectedValues.size > 0">
          <Separator orientation="vertical" class="mx-2 h-3.5" />
          <Badge
            variant="secondary"
            class="rounded-sm px-1 font-mono text-ui-caption font-normal tabular-nums lg:hidden"
          >
            {{ selectedValues.size }}
          </Badge>
          <div class="hidden items-center gap-1 lg:flex">
            <Badge
              v-if="selectedValues.size > 2"
              variant="secondary"
              class="rounded-sm px-1 text-ui-caption font-normal"
            >
              {{ selectedValues.size }} selected
            </Badge>

            <template v-else>
              <Badge
                v-for="option in options.filter((opt) =>
                  selectedValues.has(opt.value),
                )"
                :key="option.value"
                variant="secondary"
                class="rounded-sm px-1.5 text-ui-caption font-normal"
              >
                {{ option.label }}
              </Badge>
            </template>
          </div>
        </template>
      </Button>
    </PopoverTrigger>
    <PopoverContent class="w-[210px] p-0" align="start">
      <DataTableFacetChecklist
        :column="column"
        :options="options"
        :placeholder="title"
      />
    </PopoverContent>
  </Popover>
</template>
