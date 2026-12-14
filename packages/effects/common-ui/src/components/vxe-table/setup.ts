import type { App } from 'vue';

import type { SetupOperonVxeOptions, VxeOperonLocale } from './types';

import VxeUI from 'vxe-pc-ui';
import enUS from 'vxe-pc-ui/es/language/en-US';
import viVN from 'vxe-pc-ui/es/language/vi-VN';
import VxeUITable from 'vxe-table';

import { registerShadcnVxeInterceptors } from './interceptors';
import { registerShadcnVxeRenderers } from './renderers';

import 'vxe-pc-ui/lib/style.css';
import 'vxe-table/lib/style.css';
import './theme.css';

let initialized = false;

export function syncOperonVxeTheme(isDark: boolean): void {
  VxeUI.setTheme(isDark ? 'dark' : 'light');
}

export function syncOperonVxeLocale(locale: VxeOperonLocale): void {
  VxeUI.setLanguage(locale);
}

/**
 * Installs VxeUI + VxeUITable on the Vue app and registers all shadcn-vue
 * cell/edit/form renderers and portal-safe interceptors.
 */
export function setupOperonVxeTable(
  app: App,
  options: SetupOperonVxeOptions = {},
): void {
  if (!initialized) {
    initialized = true;
    VxeUI.setConfig({
      table: {
        align: 'left',
        border: 'default',
        columnConfig: {
          resizable: true,
        },
        editConfig: {
          showAsterisk: false,
          showIcon: false,
        },
        footerAlign: 'left',
        headerAlign: 'left',
        headerCellConfig: {
          height: 36,
        },
        rowConfig: {
          isHover: true,
        },
        sortConfig: {
          trigger: 'cell',
        },
        stripe: false,
      },
      tooltip: {
        zIndex: 35,
      },
      zIndex: 30,
    });
    VxeUI.setI18n('en-US', enUS);
    VxeUI.setI18n('vi-VN', viVN);
    registerShadcnVxeRenderers();
    registerShadcnVxeInterceptors();
  }

  syncOperonVxeLocale(options.locale ?? 'en-US');
  syncOperonVxeTheme(Boolean(options.dark));

  app.use(VxeUI);
  app.use(VxeUITable);
}
