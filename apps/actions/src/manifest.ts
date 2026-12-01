import type { RouteRecordRaw } from 'vue-router';

import { setupAppLocales } from './locales';

/**
 * Manifest definitions for @operon/actions
 */
export const actionsManifest = {
  id: 'actions',
  name: 'Actions',
  defaultPath: 'runs',
  setupLocales: setupAppLocales,
  routes(t: (key: string) => string): RouteRecordRaw[] {
    return [
      {
        name: 'ActionsRuns',
        path: 'runs',
        alias: 'local-ci',
        component: () => import('./views/runs.vue'),
        meta: {
          authority: ['superadmin', 'local_operator'],
          icon: 'lucide:circle-play',
          plugin: 'operon',
          title: t('page.actions.local_ci'),
        },
      },
      {
        name: 'ActionsRunDetail',
        path: 'runs/:runId',
        component: () => import('./views/run-detail.vue'),
        meta: {
          authority: ['superadmin', 'local_operator'],
          hideInMenu: true,
          icon: 'lucide:terminal',
          plugin: 'operon',
          title: t('page.actions.local_ci'),
        },
      },
    ];
  },
};
