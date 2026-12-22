import type { RouteRecordRaw } from 'vue-router';

import type { AccountExtensionTab, AccountManifestOptions } from './types';

import { setupAppLocales } from './locales';

/** Creates an @operon/account manifest with optional host-provided extension tabs. */
export function createAccountManifest(options: AccountManifestOptions = {}) {
  const extraTabs: AccountExtensionTab[] = options.extraTabs ?? [];

  return {
    id: 'account',
    name: 'Account',
    defaultPath: 'index',
    extraTabs,
    setupLocales: setupAppLocales,
    routes(t: (key: string) => string): RouteRecordRaw[] {
      return [
        {
          name: 'AccountIndex',
          path: 'index',
          component: () => import('./views/index.vue'),
          meta: {
            authority: ['superadmin', 'local_operator'],
            hideInMenu: true,
            icon: 'lucide:user',
            plugin: 'operon',
            title: t('page.account.title'),
          },
          props: { extraTabs },
        },
      ];
    },
  };
}

/** Default manifest definitions for @operon/account. */
export const accountManifest = createAccountManifest();
