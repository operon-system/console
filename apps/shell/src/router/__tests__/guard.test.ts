import type { RouteRecordRaw } from 'vue-router';

import { createMemoryHistory, createRouter } from 'vue-router';

import { useAccessStore, useUserStore } from '@operon/stores';

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createRouterGuard } from '../guard';

const mocks = vi.hoisted(() => ({
  isJwtTokenExpired: vi.fn(() => true),
  tryRefreshSupabaseToken: vi.fn(async () => null),
}));

vi.mock('#/api', () => ({
  clearAccessCache: vi.fn(),
  getAccessCodes: vi.fn(async () => []),
  getCurrentUser: vi.fn(async () => null),
  isJwtTokenExpired: mocks.isJwtTokenExpired,
  login: vi.fn(),
  logout: vi.fn(async () => {}),
  setSupabaseUnauthorizedHandler: vi.fn(),
  tryRefreshSupabaseToken: mocks.tryRefreshSupabaseToken,
}));

vi.mock('#/router/access', () => ({
  bootstrapLocalOperatorSession: vi.fn(async () => {
    const accessStore = useAccessStore();
    accessStore.setIsAccessChecked(true);
  }),
  generateAccess: vi.fn(async () => ({
    accessibleMenus: [],
    accessibleRoutes: [],
  })),
}));

vi.mock('#/router/routes', () => ({
  accessRoutes: [],
  coreRouteNames: ['FallbackNotFound'],
  routes: [],
}));

vi.mock('#/utils/welcome', () => ({
  buildWelcomeLocation: vi.fn(() => '/welcome'),
  markDaemonSeen: vi.fn(),
  saveWelcomeRedirect: vi.fn(),
  shouldRedirectOfflineVisitor: vi.fn(() => false),
}));

vi.mock('#/utils/bugsink', () => ({
  captureError: vi.fn(),
  setBugsinkUser: vi.fn(),
}));

describe('createRouterGuard session expiry and redirect handling', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('opens loginExpired modal and blocks cloud route when expired token cannot refresh, while allowing local route', async () => {
    const routes: RouteRecordRaw[] = [
      {
        component: { template: '<div />' },
        name: 'Browsers',
        path: '/browsers',
      },
      {
        component: { template: '<div />' },
        meta: { requiresCloud: true, title: 'Workspaces' },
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
    accessStore.setAccessToken('expired.jwt.token');
    userStore.setUserInfo({
      avatar: '',
      realName: 'Old',
      roles: ['superadmin'],
      userId: 'u1',
      username: 'old',
    });

    await router.push('/browsers');
    await router.isReady();
    await router.push('/workspaces');

    expect(accessStore.loginExpired).toBe(true);
    expect(userStore.userInfo).toBeNull();
    expect(router.currentRoute.value.path).toBe('/browsers');
  });
});
