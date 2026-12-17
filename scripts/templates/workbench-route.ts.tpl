import { __CAMEL_NAME__Manifest } from '@operon/__NAME__';

import { defineMicroAppRouteModule } from '../micro-app-route';

export default defineMicroAppRouteModule({
  appId: '__NAME__',
  manifest: __CAMEL_NAME__Manifest,
  meta: {
    authority: ['superadmin', 'local_operator'],
    hideChildrenInMenu: true,
    platform: 'all',
    plugin: 'operon',
  },
  name: '__PASCAL_NAME__',
});
