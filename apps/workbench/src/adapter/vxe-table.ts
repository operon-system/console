import type { App } from 'vue';

import type { VxeOperonLocale } from '@operon/common-ui';

import {
  setupOperonVxeTable,
  syncOperonVxeLocale,
  syncOperonVxeTheme,
} from '@operon/common-ui';
import { preferences } from '@operon/preferences';

export function resolveVxeLocale(locale: string): VxeOperonLocale {
  return locale === 'vi-VN' ? 'vi-VN' : 'en-US';
}

export function initOperonVxeTable(app: App): void {
  const isDark =
    preferences.theme.mode === 'dark' ||
    (typeof document !== 'undefined' &&
      document.documentElement.classList.contains('dark'));

  setupOperonVxeTable(app, {
    dark: isDark,
    locale: resolveVxeLocale(preferences.app.locale),
  });
}

export { syncOperonVxeLocale, syncOperonVxeTheme };
