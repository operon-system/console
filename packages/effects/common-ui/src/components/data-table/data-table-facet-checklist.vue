<script setup lang="ts" generic="TData extends RowData">
import type { Column, RowData } from '@tanstack/vue-table';

import type { DataTableFeatures } from './features';
import type { DataTableFacetOption } from './types';

import { computed } from 'vue';

import { $t } from '@operon/locales';

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { Check } from '@lucide/vue';

import { getColumnSelectedValues, toggleColumnFacetValue } from './facet-utils';

const props = defineProps<{
  column?: Column<DataTableFeatures, TData, any>;
  options: DataTableFacetOption[];
  placeholder?: string;
}>();

const facets = computed(() => props.column?.getFacetedUniqueValues());
const selectedValues = computed(() => getColumnSelectedValues(props.column));

function handleClear() {
  props.column?.setFilterValue(undefined);
}
</script>

<template>
  <Command>
    <slot name="header"></slot>
    <CommandInput :placeholder="placeholder" />
    <CommandList>
      <CommandEmpty>{{ $t('common.noMatchingRecords') }}</CommandEmpty>
      <CommandGroup>
        <CommandItem
          v-for="option in options"
          :key="option.value"
          :value="option.label"
          @select="toggleColumnFacetValue(column, option.value)"
        >
          <div
            :class="
              cn(
                'border-primary mr-2 flex size-4 items-center justify-center rounded-sm border',
                selectedValues.has(option.value)
                  ? 'bg-primary text-primary-foreground'
                  : 'opacity-50 [&_svg]:invisible',
              )
            "
          >
            <Check class="size-3.5" />
          </div>
          <component
            :is="option.icon"
            v-if="option.icon"
            class="text-muted-foreground mr-2 size-4"
          />
          <span>{{ option.label }}</span>
          <span
            v-if="facets?.get(option.value)"
            class="text-muted-foreground ml-auto flex size-4 items-center justify-center tabular-nums"
          >
            {{ facets.get(option.value) }}
          </span>
        </CommandItem>
      </CommandGroup>

      <template v-if="selectedValues.size > 0">
        <CommandSeparator />
        <CommandGroup>
          <CommandItem
            value="clear-filters"
            class="justify-center text-center"
            @select="handleClear"
          >
            {{ $t('common.table.clearFilters') }}
          </CommandItem>
        </CommandGroup>
      </template>
    </CommandList>
  </Command>
</template>
