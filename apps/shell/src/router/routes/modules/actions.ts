import type { RouteRecordRaw } from 'vue-router';

import { actionsManifest } from '@operon/actions';
import { createRemoteRoute } from '@operon/kernel';

import { $t } from '#/locales';
import { APP_REGISTRY } from '#/registry/apps';

const appMeta = APP_REGISTRY.actions;

const routes: RouteRecordRaw[] = [
  {
    meta: {
      authority: ['superadmin', 'local_operator'],
      hideChildrenInMenu: true,
      icon: appMeta?.icon || 'lucide:circle-play',
      order: appMeta?.order || 25,
      platform: 'all',
      plugin: 'operon',
      title: $t(appMeta?.titleKey || 'page.actions.title'),
    },
    name: 'Actions',
    path: '/actions',
    alias: '/logs',
    redirect: `/actions/${actionsManifest.defaultPath}`,
    children: createRemoteRoute({
      appId: 'actions',
      devPort: appMeta?.devPort || 5325,
      manifest: actionsManifest,
      t: $t,
    }),
  },
];

export default routes;
