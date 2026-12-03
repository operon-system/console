import type { RouteRecordRaw } from 'vue-router';

import { setupAppLocales } from './locales';

/** Manifest definitions for @operon/chat */
export const chatManifest = {
  id: 'chat',
  name: 'Chat',
  defaultPath: '',
  setupLocales: setupAppLocales,
  routes(t: (key: string) => string): RouteRecordRaw[] {
    return [
      {
        name: 'ChatIndex',
        path: '',
        component: () => import('./views/index.vue'),
        meta: {
          affixTab: true,
          authority: ['superadmin', 'local_operator'],
          icon: 'lucide:sparkles',
          plugin: 'operon',
          title: t('page.chat.title'),
        },
      },
      {
        name: 'ChatIndexRedirect',
        path: 'index',
        redirect: { name: 'ChatIndex' },
        meta: {
          hideInMenu: true,
          title: t('page.chat.title'),
        },
      },
    ];
  },
};
