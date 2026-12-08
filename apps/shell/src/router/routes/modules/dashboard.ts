import type { RouteRecordRaw } from 'vue-router';

import { DEFAULT_HOME_PATH } from '@operon/constants';

import { $t } from '#/locales';

const routes: RouteRecordRaw[] = [
  {
    name: 'WorkerNodes',
    path: '/worker-nodes',
    alias: '/dashboard/worker-nodes',
    component: () => import('#/views/dashboard/worker-nodes/index.vue'),
    meta: {
      hideInMenu: true,
      icon: 'lucide:table',
      order: 28,
      platform: 'all',
      plugin: 'identity',
      title: $t('page.dashboard.workerNodes'),
    },
  },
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
    ],
  },
];

export default routes;
