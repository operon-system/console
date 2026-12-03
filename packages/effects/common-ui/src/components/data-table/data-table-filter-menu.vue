<script setup lang="ts" generic="TData extends RowData">
import type { RowData, VueTable } from '@tanstack/vue-table';

import type { DataTableFeatures } from './features';
import type { DataTableFilterField } from './types';

import { computed } from 'vue';

import { TableFilterMenu } from '../table-filter';
import { getColumnSelectedValues, toggleColumnFacetValue } from './facet-utils';

const props = defineProps<{
  fields: DataTableFilterField[];
  table: VueTable<DataTableFeatures, TData>;
}>();

const availableFields = computed(() =>
  props.fields.filter(
    (field) =>
      field.options.length > 0 &&
      Boolean(props.table.getColumn(field.columnId)),
  ),
);

const selectedFilters = computed<Record<string, string[]>>(() => {
  const result: Record<string, string[]> = {};
  for (const field of availableFields.value) {
    result[field.columnId] = [
      ...getColumnSelectedValues(props.table.getColumn(field.columnId)),
    ];
  }
  return result;
});

const facetCounts = computed<Record<string, Map<string, number>>>(() => {
  const result: Record<string, Map<string, number>> = {};
  for (const field of availableFields.value) {
    const map = props.table.getColumn(field.columnId)?.getFacetedUniqueValues();
    if (map) {
      result[field.columnId] = map;
    }
  }
  return result;
});

function handleToggle(columnId: string, value: string) {
  toggleColumnFacetValue(props.table.getColumn(columnId), value);
}

function handleClearField(columnId: string) {
  props.table.getColumn(columnId)?.setFilterValue(undefined);
}
</script>

<template>
  <TableFilterMenu
    :facet-counts="facetCounts"
    :fields="availableFields"
    :selected-filters="selectedFilters"
    @clear-field="handleClearField"
    @toggle="handleToggle"
  />
</template>
