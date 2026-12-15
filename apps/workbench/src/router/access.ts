import type { Router, RouteRecordRaw } from 'vue-router';

import type {
  ComponentRecordType,
  GenerateMenuAndRoutesOptions,
} from '@operon/types';

import { generateAccessible } from '@operon/access';
import { DEFAULT_HOME_PATH } from '@operon/constants';
import { preferences } from '@operon/preferences';
import { useAccessStore, useUserStore } from '@operon/stores';

import { listInstalledPlugins } from '#/api/core/access';
import { BasicLayout, IFrameView } from '#/layouts';
import { getPlatform } from '#/utils/platform';

import { filterRoutesByPlatform } from './platform-gate';
import { filterRoutesByPlugins } from './plugin-gate';

const forbiddenComponent = () => import('#/views/_core/fallback/forbidden.vue');

async function generateAccess(options: GenerateMenuAndRoutesOptions) {
  // accessMode is local 'frontend'; routes use explicit lazy imports rather than backend pageMap lookup.
  const pageMap: ComponentRecordType = {};

  const layoutMap: ComponentRecordType = {
    BasicLayout,
    IFrameView,
  };

  const platform = getPlatform();
  const installedPlugins = await listInstalledPlugins();

  // 1. Filter route tree by active platform (desktop vs web)
  const platformFilteredRoutes = filterRoutesByPlatform(
    options.routes,
    platform,
  );

  // 2. Filter remaining routes by installed local plugins
  const filteredRoutes = filterRoutesByPlugins(
    platformFilteredRoutes,
    installedPlugins,
  );

  return await generateAccessible(preferences.app.accessMode, {
    ...options,
    routes: filteredRoutes,
    forbiddenComponent,
    layoutMap,
    pageMap,
  });
}

/**
 * Initialize the local-first operator session and register accessible routes/menus.
 */
async function bootstrapLocalOperatorSession(
  router: Router,
  routes: RouteRecordRaw[],
) {
  const accessStore = useAccessStore();
  const userStore = useUserStore();

  if (!userStore.userInfo) {
    userStore.setUserInfo({
      avatar: preferences.app.defaultAvatar || '',
      homePath: preferences.app.defaultHomePath || DEFAULT_HOME_PATH,
      realName: 'Local Operator',
      roles: ['local_operator'],
      userId: 'local-operator',
      username: 'operator',
    });
  }

  const { accessibleMenus, accessibleRoutes } = await generateAccess({
    roles: userStore.userInfo?.roles ?? ['local_operator'],
    router,
    routes,
  });
  accessStore.setAccessMenus(accessibleMenus);
  accessStore.setAccessRoutes(accessibleRoutes);
  accessStore.setIsAccessChecked(true);
}

export { bootstrapLocalOperatorSession, generateAccess };
