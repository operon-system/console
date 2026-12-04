import type { RouteRecordRaw } from 'vue-router';

import { DEFAULT_HOME_PATH } from '@operon/constants';
import { preferences } from '@operon/preferences';

import { $t } from '#/locales';

const BasicLayout = () => import('#/layouts/basic.vue');

/** Global 404 fallback route */
const fallbackNotFoundRoute: RouteRecordRaw = {
  component: () => import('#/views/_core/fallback/not-found.vue'),
  meta: {
    hideInBreadcrumb: true,
    hideInMenu: true,
    hideInTab: true,
    title: '404',
  },
  name: 'FallbackNotFound',
  path: '/:path(.*)*',
};

/** Core fundamental routes */
const coreRoutes: RouteRecordRaw[] = [
  {
    component: BasicLayout,
    meta: {
      hideInBreadcrumb: true,
      title: 'Root',
    },
    name: 'Root',
    path: '/',
    redirect: () => preferences.app.defaultHomePath || DEFAULT_HOME_PATH,
    children: [
      {
        component: () => import('#/views/_core/profile/index.vue'),
        meta: {
          hideInBreadcrumb: true,
          hideInMenu: true,
          icon: 'lucide:user',
          title: $t('page.auth.profile'),
        },
        name: 'Profile',
        path: 'profile',
      },
    ],
  },
  {
    component: () => import('#/views/_core/welcome/index.vue'),
    meta: {
      hideInBreadcrumb: true,
      hideInMenu: true,
      hideInTab: true,
      ignoreAccess: true,
      title: $t('page.welcome.title'),
    },
    name: 'Welcome',
    path: '/welcome',
  },
];

export { coreRoutes, fallbackNotFoundRoute };
