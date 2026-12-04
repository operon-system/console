import type { RowData, VueTable } from '@tanstack/vue-table';

import type { DataTableFeatures } from '../data-table/features';

export {
  default as MetricCard,
  type MetricCardProps,
  type MetricCardTone,
} from './MetricCard.vue';

export interface TableMetricPreset {
  columnId?: string;
  filterValue?: string;
  key: string;
}

export function resolveFilterMetricPresetKey(
  selectedFilters: Record<string, string[]>,
  presets: readonly TableMetricPreset[],
): string {
  const activeEntries = Object.entries(selectedFilters).filter(
    ([, values]) => values.length > 0,
  );
  if (activeEntries.length === 0) return 'all';
  if (activeEntries.length === 1 && activeEntries[0]) {
    const [columnId, values] = activeEntries[0];
    const matched = presets.find(
      (c) =>
        c.columnId === columnId &&
        values.length === 1 &&
        values[0] === c.filterValue,
    );
    if (matched) return matched.key;
  }
  return 'custom';
}

export function toggleFilterMetricPreset(
  preset: TableMetricPreset,
  currentActiveKey: string,
  applyPreset: (columnId?: string, value?: string) => void,
): void {
  const shouldClear = preset.key === 'all' || currentActiveKey === preset.key;
  if (shouldClear || !preset.columnId || !preset.filterValue) {
    applyPreset();
    return;
  }
  applyPreset(preset.columnId, preset.filterValue);
}

export function resolveTableMetricPresetKey<TData extends RowData>(
  table: VueTable<DataTableFeatures, TData>,
  presets: readonly TableMetricPreset[],
): string {
  const filters = table.atoms.columnFilters.get();
  if (filters.length === 0) return 'all';
  if (filters.length === 1 && filters[0]) {
    const first = filters[0];
    const val = Array.isArray(first.value) ? first.value : [];
    const matched = presets.find(
      (c) =>
        c.columnId === first.id && val.length === 1 && val[0] === c.filterValue,
    );
    if (matched) return matched.key;
  }
  return 'custom';
}

export function toggleTableMetricPreset<TData extends RowData>(
  table: VueTable<DataTableFeatures, TData>,
  preset: TableMetricPreset,
  currentActiveKey: string,
): void {
  const shouldClear = preset.key === 'all' || currentActiveKey === preset.key;
  table.resetColumnFilters();
  if (!shouldClear && preset.columnId && preset.filterValue) {
    table.getColumn(preset.columnId)?.setFilterValue([preset.filterValue]);
  }
}
