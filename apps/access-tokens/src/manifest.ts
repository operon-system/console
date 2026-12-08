import type { RouteRecordRaw } from 'vue-router';

import { setupAppLocales } from './locales';

/** Manifest definitions for @operon/access-tokens */
export const accessTokensManifest = {
  id: 'access-tokens',
  name: 'Access Tokens',
  defaultPath: 'index',
  setupLocales: setupAppLocales,
  routes(t: (key: string) => string): RouteRecordRaw[] {
    return [
      {
        name: 'AccessTokensIndex',
        path: 'index',
        component: () => import('./views/index.vue'),
        meta: {
          authority: ['superadmin', 'local_operator'],
          icon: 'lucide:key',
          plugin: 'operon',
          title: t('page.access-tokens.title'),
        },
      },
    ];
  },
};
