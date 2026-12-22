import { accountManifest } from '@operon/account';

import { defineMicroAppRouteModule } from '../micro-app-route';

export default defineMicroAppRouteModule({
  appId: 'account',
  manifest: accountManifest,
  meta: {
    authority: ['superadmin', 'local_operator'],
    hideChildrenInMenu: true,
    hideInMenu: true,
    platform: 'all',
    plugin: 'operon',
  },
  name: 'Account',
});
