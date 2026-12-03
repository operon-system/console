import type { Component } from 'vue';

export interface TableFilterOption {
  icon?: Component;
  label: string;
  value: string;
}

export interface TableFilterField {
  columnId: string;
  icon?: Component;
  options: TableFilterOption[];
  title: string;
}

export function getNextFacetFilterValues(
  current: string[] | undefined,
  value: string,
): string[] {
  const next = new Set(current);
  if (next.has(value)) {
    next.delete(value);
  } else {
    next.add(value);
  }
  return [...next];
}
