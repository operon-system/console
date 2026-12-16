import { workflowsManifest } from '@operon/workflows';

import { defineMicroAppRouteModule } from '../micro-app-route';

export default defineMicroAppRouteModule({
  appId: 'workflows',
  manifest: workflowsManifest,
  meta: {
    authority: ['superadmin', 'local_operator'],
    hideChildrenInMenu: true,
    platform: 'all',
    plugin: 'operon',
  },
  name: 'Workflows',
});
