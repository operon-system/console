import type { RouteRecordRaw } from 'vue-router';

import { setupAppLocales } from './locales';

/** Manifest definitions for @operon/__NAME__ */
export const __CAMEL_NAME__Manifest = {
  id: '__NAME__',
  name: '__TITLE_NAME__',
  defaultPath: 'index',
  setupLocales: setupAppLocales,
  routes(t: (key: string) => string): RouteRecordRaw[] {
    return [
      {
        name: '__PASCAL_NAME__Index',
        path: 'index',
        component: () => import('./views/index.vue'),
        meta: {
          authority: ['superadmin', 'local_operator'],
          icon: 'lucide:layers',
          plugin: 'operon',
          title: t('page.__NAME__.title'),
        },
      },
    ];
  },
};
