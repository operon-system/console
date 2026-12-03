<script setup lang="ts" generic="TData extends RowData">
import type { Column, RowData } from '@tanstack/vue-table';

import type { DataTableFeatures } from './features';
import type { DataTableFacetOption } from './types';

import { computed } from 'vue';

import { TableFacetChecklist } from '../table-filter';
import { getColumnSelectedValues, toggleColumnFacetValue } from './facet-utils';

const props = defineProps<{
  column?: Column<DataTableFeatures, TData, any>;
  options: DataTableFacetOption[];
  placeholder?: string;
}>();

const facets = computed(() => props.column?.getFacetedUniqueValues());
const selectedValues = computed(() => [
  ...getColumnSelectedValues(props.column),
]);
</script>

<template>
  <TableFacetChecklist
    :facets="facets"
    :options="options"
    :placeholder="placeholder"
    :selected-values="selectedValues"
    @clear="props.column?.setFilterValue(undefined)"
    @toggle="(val) => toggleColumnFacetValue(props.column, val)"
  >
    <template v-if="$slots.header" #header>
      <slot name="header"></slot>
    </template>
  </TableFacetChecklist>
</template>
