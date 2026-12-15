import type { Router } from 'vue-router';

import { DEFAULT_HOME_PATH } from '@operon/constants';
import { getGatewayStatus } from '@operon/kernel';
import { preferences } from '@operon/preferences';
import { useAccessStore, useUserStore } from '@operon/stores';
import { startProgress, stopProgress } from '@operon/utils';

import { isTauriEnvironment } from '#/adapter/desktop';
import { accessRoutes, coreRouteNames } from '#/router/routes';
import {
  buildWelcomeLocation,
  markGatewaySeen,
  saveWelcomeRedirect,
  shouldRedirectUnreachableVisitor,
} from '#/utils/welcome';

import { bootstrapLocalOperatorSession } from './access';

/**
 * Common router guards configuration
 * @param router
 */
function setupCommonGuard(router: Router) {
  const loadedPaths = new Set<string>();

  router.beforeEach((to) => {
    to.meta.loaded = loadedPaths.has(to.path);

    if (!to.meta.loaded && preferences.transition.progress) {
      startProgress();
    }
    return true;
  });

  router.afterEach((to) => {
    loadedPaths.add(to.path);

    if (preferences.transition.progress) {
      stopProgress();
    }
  });
}

function resolveRouteWithFallback(
  router: Router,
  targetPath: string,
  fallbackPath: string,
) {
  let resolved = router.resolve(targetPath);
  if (resolved.name === 'FallbackNotFound' || resolved.matched.length === 0) {
    resolved = router.resolve(fallbackPath);
  }
  return { ...resolved, replace: true };
}

/**
 * Access control router guard configuration (Local-First local operator mode).
 * @param router
 */
function setupAccessGuard(router: Router) {
  router.beforeEach(async (to) => {
    const accessStore = useAccessStore();
    const userStore = useUserStore();

    const gatewayStatus = getGatewayStatus();
    if (gatewayStatus === 'healthy') {
      markGatewaySeen();
    }

    if (
      shouldRedirectUnreachableVisitor({
        currentPath: to.path,
        gatewayStatus,
        isDesktop: isTauriEnvironment(),
        isSignedIn: false,
      })
    ) {
      saveWelcomeRedirect(to.fullPath);
      return buildWelcomeLocation(to.fullPath);
    }

    if (!accessStore.isAccessChecked) {
      await bootstrapLocalOperatorSession(router, accessRoutes);
      if (coreRouteNames.includes(to.name as string) || to.meta.ignoreAccess) {
        return true;
      }
      const fallbackHome =
        userStore.userInfo?.homePath ||
        preferences.app.defaultHomePath ||
        DEFAULT_HOME_PATH;
      const targetPath = to.path === '/' ? fallbackHome : to.fullPath;
      return resolveRouteWithFallback(router, targetPath, fallbackHome);
    }

    return true;
  });
}

/**
 * Project router guards configuration
 * @param router
 */
function createRouterGuard(router: Router) {
  setupCommonGuard(router);
  setupAccessGuard(router);
}

export { createRouterGuard };
