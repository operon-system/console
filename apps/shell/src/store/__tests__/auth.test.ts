import { useAccessStore, useUserStore } from '@operon/stores';

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '../auth';

const mocks = vi.hoisted(() => ({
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
  getCurrentUser: vi.fn(async () => ({
    avatar: '',
    homePath: '/browsers',
    realName: 'Local Operator',
    roles: ['local_operator'],
    userId: 'local-operator',
    username: 'operator',
  })),
  routerReplace: vi.fn(async () => {}),
}));

vi.mock('#/router', () => ({
  router: {
    currentRoute: { value: { fullPath: '/', query: {} } },
    replace: mocks.routerReplace,
  },
}));

vi.mock('#/router/access', () => ({
  bootstrapLocalOperatorSession: mocks.bootstrapLocalOperatorSession,
}));

vi.mock('#/api', () => ({
  clearAccessCache: vi.fn(),
  getCurrentUser: mocks.getCurrentUser,
}));

vi.mock('#/utils/bugsink', () => ({
  captureError: vi.fn(),
  setBugsinkUser: vi.fn(),
}));

describe('useAuthStore offline-first lifecycle', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('fetches local operator profile and populates userStore', async () => {
    const authStore = useAuthStore();
    const userStore = useUserStore();

    const user = await authStore.fetchUserInfo();
    expect(user.userId).toBe('local-operator');
    expect(userStore.userInfo?.roles).toEqual(['local_operator']);
  });

  it('resets stores and re-bootstraps local_operator session without navigating to login', async () => {
    const authStore = useAuthStore();
    await authStore.logout(true);

    expect(mocks.bootstrapLocalOperatorSession).toHaveBeenCalledTimes(1);
    expect(mocks.routerReplace).toHaveBeenCalledWith(expect.any(String));
  });
});
