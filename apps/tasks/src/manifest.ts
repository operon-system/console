import type { RouteRecordRaw } from 'vue-router';

import { setupAppLocales } from './locales';

/** Manifest definitions for @operon/tasks */
export const tasksManifest = {
  defaultPath: 'index',
  id: 'tasks',
  name: 'Tasks',
  routes(t: (key: string) => string): RouteRecordRaw[] {
    return [
      {
        component: () => import('./views/index.vue'),
        meta: {
          authority: ['superadmin', 'local_operator'],
          icon: 'lucide:list-todo',
          plugin: 'operon',
          title: t('page.tasks.tasks'),
        },
        name: 'TasksIndex',
        path: 'index',
      },
    ];
  },
  setupLocales: setupAppLocales,
};
