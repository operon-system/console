<script setup lang="ts" generic="TData extends RowData">
import type { RowData, VueTable } from '@tanstack/vue-table';

import type { DataTableFeatures } from './features';
import type { DataTableFilterField } from './types';

import { computed } from 'vue';

import { TableActiveFilters } from '../table-filter';
import { getColumnSelectedValues, toggleColumnFacetValue } from './facet-utils';

const props = defineProps<{
  fields: DataTableFilterField[];
  hasExtraFilters?: boolean;
  table: VueTable<DataTableFeatures, TData>;
}>();

const emit = defineEmits<{
  reset: [];
}>();

const availableFields = computed(() =>
  props.fields.filter((field) =>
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

function handleClearField(columnId: string) {
  props.table.getColumn(columnId)?.setFilterValue(undefined);
}

function handleClearAll() {
  for (const field of availableFields.value) {
    props.table.getColumn(field.columnId)?.setFilterValue(undefined);
  }
  if (props.hasExtraFilters) {
    emit('reset');
  }
}
</script>

<template>
  <TableActiveFilters
    :facet-counts="facetCounts"
    :fields="availableFields"
    :has-extra-filters="hasExtraFilters"
    :selected-filters="selectedFilters"
    @clear-all="handleClearAll"
    @clear-field="handleClearField"
    @toggle="
      (columnId, val) =>
        toggleColumnFacetValue(props.table.getColumn(columnId), val)
    "
  >
    <template v-if="$slots.chips" #chips>
      <slot name="chips"></slot>
    </template>
  </TableActiveFilters>
</template>
