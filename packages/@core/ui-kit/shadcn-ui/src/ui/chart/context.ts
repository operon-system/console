import type { Component, Ref } from 'vue';

import { createContext } from 'reka-ui';

// Format: { THEME_NAME: CSS_SELECTOR }
export const THEMES = { light: '', dark: '.dark' } as const;

export type ChartConfig = {
  [k in string]: (
    | { color?: never; theme: Record<keyof typeof THEMES, string> }
    | { color?: string; theme?: never }
  ) & {
    label?: Component | string;
    icon?: Component | string;
  };
};

interface ChartContextProps {
  id: string;
  config: Ref<ChartConfig>;
}

export const [useChart, provideChartContext] =
  createContext<ChartContextProps>('Chart');
