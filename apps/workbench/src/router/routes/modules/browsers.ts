import { browsersManifest } from '@operon/browsers';

import { defineMicroAppRouteModule } from '../micro-app-route';

export default defineMicroAppRouteModule({
  appId: 'browsers',
  manifest: browsersManifest,
  meta: {
    authority: ['superadmin', 'local_operator'],
    hideChildrenInMenu: true,
    platform: 'all',
    plugin: 'operon',
  },
  name: 'BrowserCenter',
});
