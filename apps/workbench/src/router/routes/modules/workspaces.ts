import { workspacesManifest } from '@operon/workspaces';

import { defineMicroAppRouteModule } from '../micro-app-route';

export default defineMicroAppRouteModule({
  appId: 'workspaces',
  manifest: workspacesManifest,
  meta: {
    hideChildrenInMenu: true,
    platform: 'all',
    plugin: 'operon',
  },
  name: 'WorkspacesRoot',
  redirectToDefault: false,
});
