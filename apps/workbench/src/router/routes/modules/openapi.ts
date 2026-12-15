import type { RouteRecordRaw } from 'vue-router';

import { $t } from '#/locales';

const routes: RouteRecordRaw[] = [
  {
    name: 'OpenApi',
    path: '/openapi',
    component: () => import('#/views/openapi/index.vue'),
    meta: {
      authority: ['superadmin', 'local_operator'],
      icon: 'lucide:braces',
      order: 100,
      platform: 'all',
      plugin: 'operon',
      title: $t('page.openapi.title'),
    },
  },
];

export default routes;
