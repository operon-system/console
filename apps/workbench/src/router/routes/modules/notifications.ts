import type { RouteRecordRaw } from 'vue-router';

import { $t } from '#/locales';

const routes: RouteRecordRaw[] = [
  {
    name: 'Notifications',
    path: '/notifications',
    component: () => import('#/views/notifications/index.vue'),
    meta: {
      authority: ['superadmin', 'local_operator'],
      icon: 'lucide:bell',
      order: 50,
      platform: 'all',
      plugin: 'operon',
      title: $t('page.notifications.title'),
    },
  },
];

export default routes;
