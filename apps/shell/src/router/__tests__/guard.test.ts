import type { RouteRecordRaw } from 'vue-router';

import { createMemoryHistory, createRouter } from 'vue-router';

import { useAccessStore, useUserStore } from '@operon/stores';

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createRouterGuard } from '../guard';

vi.mock('#/router/access', () => ({
  bootstrapLocalOperatorSession: vi.fn(async () => {
    const accessStore = useAccessStore();
    const userStore = useUserStore();
    userStore.setUserInfo({
      avatar: '',
      homePath: '/browsers',
      realName: 'Local Operator',
      roles: ['local_operator'],
      userId: 'local-operator',
      username: 'operator',
    });
    accessStore.setIsAccessChecked(true);
  }),
}));

vi.mock('#/router/routes', () => ({
  accessRoutes: [],
  coreRouteNames: ['FallbackNotFound', 'Welcome'],
  routes: [],
}));

vi.mock('#/utils/welcome', () => ({
  buildWelcomeLocation: vi.fn(() => '/welcome'),
  markDaemonSeen: vi.fn(),
  saveWelcomeRedirect: vi.fn(),
  shouldRedirectUnreachableVisitor: vi.fn(() => false),
}));

describe('createRouterGuard offline-first local session boot', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('bootstraps local_operator session and navigates cleanly across local routes', async () => {
    const routes: RouteRecordRaw[] = [
      {
        component: { template: '<div />' },
        name: 'Browsers',
        path: '/browsers',
      },
      {
        component: { template: '<div />' },
        name: 'Workspaces',
        path: '/workspaces',
      },
      {
        component: { template: '<div />' },
        name: 'FallbackNotFound',
        path: '/:pathMatch(.*)*',
      },
    ];
    const router = createRouter({
      history: createMemoryHistory(),
      routes,
    });
    createRouterGuard(router);

    const accessStore = useAccessStore();
    const userStore = useUserStore();

    await router.push('/browsers');
    await router.isReady();
    expect(accessStore.isAccessChecked).toBe(true);
    expect(userStore.userInfo?.userId).toBe('local-operator');
    expect(router.currentRoute.value.path).toBe('/browsers');

    await router.push('/workspaces');
    expect(router.currentRoute.value.path).toBe('/workspaces');
  });
});
