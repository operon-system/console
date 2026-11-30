import type { RouteRecordRaw } from 'vue-router';

import { setupAppLocales } from './locales';

/** Routes are shared by standalone development and the host shell. */
export const browsersManifest = {
  defaultPath: 'index',
  id: 'browsers',
  routes(t: (key: string) => string): RouteRecordRaw[] {
    return [
      {
        component: () => import('./views/browsers.vue'),
        meta: {
          authority: ['superadmin', 'local_operator'],
          icon: 'lucide:globe',
          plugin: 'operon',
          title: t('browsers.title'),
        },
        name: 'BrowsersIndex',
        path: 'index',
      },
      {
        component: () => import('./views/drivers.vue'),
        meta: {
          authority: ['superadmin', 'local_operator'],
          hideInMenu: true,
          icon: 'lucide:cpu',
          plugin: 'operon',
          title: t('browsers.drivers_title'),
        },
        name: 'BrowsersDrivers',
        path: 'drivers',
      },
    ];
  },
  setupLocales: setupAppLocales,
};
