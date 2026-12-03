import type { RouteRecordRaw } from 'vue-router';

import { DEFAULT_HOME_PATH } from '@operon/constants';

import { $t } from '#/locales';

const routes: RouteRecordRaw[] = [
  {
    meta: {
      hideChildrenInMenu: true,
      hideInMenu: true,
      icon: 'lucide:layout-dashboard',
      order: 90,
      platform: 'all',
      plugin: 'identity',
      title: $t('page.dashboard.title'),
    },
    name: 'Dashboard',
    path: '/dashboard',
    redirect: DEFAULT_HOME_PATH,
    children: [
      {
        name: 'Overview',
        path: 'overview',
        redirect: DEFAULT_HOME_PATH,
        meta: {
          hideInMenu: true,
          title: $t('page.chat.title'),
        },
      },
      {
        name: 'Analytics',
        path: 'analytics',
        component: () => import('#/views/dashboard/analytics/index.vue'),
        meta: {
          icon: 'lucide:area-chart',
          title: $t('page.dashboard.analytics'),
        },
      },
      {
        name: 'WorkerNodes',
        path: 'worker-nodes',
        component: () => import('#/views/dashboard/worker-nodes/index.vue'),
        meta: {
          icon: 'lucide:table',
          title: $t('page.dashboard.workerNodes'),
        },
      },
    ],
  },
];

export default routes;
