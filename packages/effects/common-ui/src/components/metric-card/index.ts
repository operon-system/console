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
