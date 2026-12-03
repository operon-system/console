import type { RouteRecordRaw } from 'vue-router';

import type { MenuRecordRaw } from '@operon-core/typings';

import { acceptHMRUpdate, defineStore } from 'pinia';

type AccessToken = null | string;

async function hashLockPassword(
  password: string,
  saltHex?: string,
): Promise<string> {
  const bytes = new Uint8Array(16);
  const salt =
    saltHex ??
    Array.from(globalThis.crypto.getRandomValues(bytes), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('');
  const encoded = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  const hash = Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
  return `${salt}:${hash}`;
}

interface AccessState {
  /**
   * Permission codes
   */
  accessCodes: string[];
  /**
   * Accessible menu list
   */
  accessMenus: MenuRecordRaw[];
  /**
   * Accessible route list
   */
  accessRoutes: RouteRecordRaw[];
  /**
   * Authentication accessToken
   */
  accessToken: AccessToken;
  /**
   * Whether access permissions have been verified
   */
  isAccessChecked: boolean;
  /**
   * Screen lock status
   */
  isLockScreen: boolean;
  /**
   * Salted SHA-256 digest of screen lock password (`salt:hash`)
   */
  lockScreenPasswordHash?: string;
  /**
   * Whether session has expired
   */
  loginExpired: boolean;
  /**
   * Authentication refreshToken
   */
  refreshToken: AccessToken;
}

/**
 * Access control store
 */
export const useAccessStore = defineStore('core-access', {
  actions: {
    getMenuByPath(path: string) {
      function findMenu(
        menus: MenuRecordRaw[],
        path: string,
      ): MenuRecordRaw | undefined {
        for (const menu of menus) {
          if (menu.path === path) {
            return menu;
          }
          if (menu.children) {
            const matched = findMenu(menu.children, path);
            if (matched) {
              return matched;
            }
          }
        }
      }
      return findMenu(this.accessMenus, path);
    },
    async lockScreen(password: string) {
      this.lockScreenPasswordHash = await hashLockPassword(password);
      this.isLockScreen = true;
    },
    async verifyLockScreenPassword(candidate: string): Promise<boolean> {
      const stored = this.lockScreenPasswordHash;
      if (!stored || !stored.includes(':')) {
        return false;
      }
      const [salt, expected] = stored.split(':');
      if (!salt || !expected) {
        return false;
      }
      const computed = await hashLockPassword(candidate, salt);
      return computed === `${salt}:${expected}`;
    },
    setAccessCodes(codes: string[]) {
      this.accessCodes = codes;
    },
    setAccessMenus(menus: MenuRecordRaw[]) {
      this.accessMenus = menus;
    },
    setAccessRoutes(routes: RouteRecordRaw[]) {
      this.accessRoutes = routes;
    },
    setAccessToken(token: AccessToken) {
      this.accessToken = token;
    },
    setIsAccessChecked(isAccessChecked: boolean) {
      this.isAccessChecked = isAccessChecked;
    },
    setLoginExpired(loginExpired: boolean) {
      this.loginExpired = loginExpired;
    },
    setRefreshToken(token: AccessToken) {
      this.refreshToken = token;
    },
    unlockScreen() {
      this.isLockScreen = false;
      this.lockScreenPasswordHash = undefined;
    },
  },
  persist: {
    // Persistence
    pick: [
      'accessToken',
      'refreshToken',
      'accessCodes',
      'isLockScreen',
      'lockScreenPasswordHash',
    ],
  },
  state: (): AccessState => ({
    accessCodes: [],
    accessMenus: [],
    accessRoutes: [],
    accessToken: null,
    isAccessChecked: false,
    isLockScreen: false,
    lockScreenPasswordHash: undefined,
    loginExpired: false,
    refreshToken: null,
  }),
});

// Hot module replacement (HMR) support
const hot = import.meta.hot;
if (hot) {
  hot.accept(acceptHMRUpdate(useAccessStore, hot));
}
