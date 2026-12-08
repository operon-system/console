import type { RouteRecordRaw } from 'vue-router';

import { setupAppLocales } from './locales';

/** Manifest definitions for @operon/secrets */
export const secretsManifest = {
  id: 'secrets',
  name: 'Secrets',
  defaultPath: 'index',
  setupLocales: setupAppLocales,
  routes(t: (key: string) => string): RouteRecordRaw[] {
    return [
      {
        name: 'SecretsIndex',
        path: 'index',
        component: () => import('./views/index.vue'),
        meta: {
          authority: ['superadmin', 'local_operator'],
          icon: 'lucide:key-round',
          plugin: 'operon',
          title: t('page.secrets.title'),
        },
      },
    ];
  },
};
