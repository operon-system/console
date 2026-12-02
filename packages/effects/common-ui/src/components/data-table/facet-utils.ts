import type { Column, RowData } from '@tanstack/vue-table';

import type { DataTableFeatures } from './features';

/**
 * Returns the active string filter values for a faceted TanStack Table column.
 */
export function getColumnSelectedValues<TData extends RowData>(
  column?: Column<DataTableFeatures, TData, any>,
): Set<string> {
  return new Set(column?.getFilterValue() as string[] | undefined);
}

/**
 * Toggles a single option value inside a faceted column filter array.
 */
export function toggleColumnFacetValue<TData extends RowData>(
  column: Column<DataTableFeatures, TData, any> | undefined,
  value: string,
): void {
  if (!column) return;
  const next = getColumnSelectedValues(column);
  if (next.has(value)) {
    next.delete(value);
  } else {
    next.add(value);
  }
  const filterValues = [...next];
  column.setFilterValue(filterValues.length > 0 ? filterValues : undefined);
}
