import type { RouteRecordRaw } from 'vue-router';

import { setupAppLocales } from './locales';

/** Routes are shared by standalone development and the host shell. */
export const systemManifest = {
  id: 'system',
  defaultPath: 'overview',
  setupLocales: setupAppLocales,
  routes(t: (key: string) => string): RouteRecordRaw[] {
    return [
      {
        name: 'SystemOverview',
        path: 'overview',
        component: () => import('./views/index.vue'),
        meta: {
          authority: ['superadmin', 'local_operator'],
          icon: 'lucide:activity',
          plugin: 'identity',
          title: t('page.system.overview'),
        },
      },
    ];
  },
};
