import { useAccessStore, useUserStore } from '@operon/stores';

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '../auth';

const mocks = vi.hoisted(() => ({
  generateAccess: vi.fn(async () => ({
    accessibleMenus: [{ name: 'Workspaces', path: '/workspaces' }],
    accessibleRoutes: [{ name: 'Workspaces', path: '/workspaces' }],
  })),
  getAccessCodes: vi.fn(async () => ['workspace.read']),
  getCurrentUser: vi.fn(async () => ({
    avatar: '',
    homePath: '/browsers',
    realName: 'Cloud User',
    userId: 'usr_1',
    username: 'cloud',
  })),
  login: vi.fn(async () => ({
    accessToken: 'new-access',
    refreshToken: 'new-refresh',
  })),
  routerPush: vi.fn(async () => {}),
  routerReplace: vi.fn(async () => {}),
}));

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>();
  return {
    ...actual,
    useRouter: () => ({
      currentRoute: { value: { fullPath: '/', query: {} } },
      push: mocks.routerPush,
      replace: mocks.routerReplace,
    }),
  };
});

vi.mock('#/router', () => ({
  router: {
    currentRoute: { value: { fullPath: '/', query: {} } },
    push: mocks.routerPush,
    replace: mocks.routerReplace,
  },
}));

vi.mock('#/router/access', () => ({
  bootstrapLocalOperatorSession: vi.fn(async () => {}),
  generateAccess: mocks.generateAccess,
}));

vi.mock('#/api', () => ({
  clearAccessCache: vi.fn(),
  getAccessCodes: mocks.getAccessCodes,
  getCurrentUser: mocks.getCurrentUser,
  login: mocks.login,
  logout: vi.fn(async () => {}),
}));

vi.mock('#/utils/bugsink', () => ({
  captureError: vi.fn(),
  setBugsinkUser: vi.fn(),
}));

describe('useAuthStore session & access lifecycle', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('regenerates routes/menus and clears omitted refreshToken on completeOAuthSession', async () => {
    const accessStore = useAccessStore();
    accessStore.setRefreshToken('stale-refresh-token');

    const authStore = useAuthStore();
    await authStore.completeOAuthSession({
      accessToken: 'oauth-token',
      redirect: '/workspaces',
    });

    expect(accessStore.accessToken).toBe('oauth-token');
    expect(accessStore.refreshToken).toBeNull();
    expect(mocks.generateAccess).toHaveBeenCalledTimes(1);
    expect(accessStore.accessMenus).toHaveLength(1);
    expect(accessStore.accessRoutes).toHaveLength(1);
    expect(accessStore.isAccessChecked).toBe(true);
    expect(mocks.routerPush).toHaveBeenCalledWith('/workspaces');
  });

  it('passes empty roles array instead of escalating to superadmin when roles are absent on login', async () => {
    const authStore = useAuthStore();
    await authStore.authLogin({ password: 'pw', username: 'u@example.com' });

    expect(mocks.generateAccess).toHaveBeenCalledWith(
      expect.objectContaining({
        roles: [],
      }),
    );
  });

  it('clears userInfo, resets accessChecked, and triggers loginExpired modal on handleSessionExpired', async () => {
    const accessStore = useAccessStore();
    const userStore = useUserStore();
    accessStore.setAccessToken('expired');
    accessStore.setRefreshToken('expired-ref');
    accessStore.setIsAccessChecked(true);
    userStore.setUserInfo({
      avatar: '',
      realName: 'User',
      roles: ['superadmin'],
      userId: 'u1',
      username: 'u1',
    });

    const authStore = useAuthStore();
    const res = await authStore.handleSessionExpired();

    expect(res).toBe('modal');
    expect(accessStore.accessToken).toBeNull();
    expect(accessStore.refreshToken).toBeNull();
    expect(accessStore.isAccessChecked).toBe(false);
    expect(accessStore.loginExpired).toBe(true);
    expect(userStore.userInfo).toBeNull();
  });
});
