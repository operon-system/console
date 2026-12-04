import type { UserInfo } from '@operon/types';

import { DEFAULT_HOME_PATH } from '@operon/constants';
import { preferences } from '@operon/preferences';
import { resetAllStores, useAccessStore, useUserStore } from '@operon/stores';

import { defineStore } from 'pinia';

import { clearAccessCache, getCurrentUser } from '#/api';
import { router as appRouter } from '#/router';
import { bootstrapLocalOperatorSession } from '#/router/access';
import { accessRoutes } from '#/router/routes';
import { setBugsinkUser } from '#/utils/bugsink';

export const useAuthStore = defineStore('auth', () => {
  const accessStore = useAccessStore();
  const userStore = useUserStore();

  async function logout(redirect: boolean = true) {
    clearAccessCache();
    setBugsinkUser(null);
    resetAllStores();
    accessStore.setLoginExpired(false);

    await bootstrapLocalOperatorSession(appRouter, accessRoutes);
    const defaultHome = preferences.app.defaultHomePath || DEFAULT_HOME_PATH;
    if (redirect) {
      await appRouter.replace(defaultHome);
    }
  }

  async function fetchUserInfo(): Promise<UserInfo> {
    const userInfo = await getCurrentUser();
    userStore.setUserInfo(userInfo);
    setBugsinkUser(userInfo);
    return userInfo;
  }

  function $reset() {
    clearAccessCache();
    setBugsinkUser(null);
  }

  return {
    $reset,
    fetchUserInfo,
    logout,
  };
});
