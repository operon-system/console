import { tasksManifest } from '@operon/tasks';

import { defineMicroAppRouteModule } from '../micro-app-route';

export default defineMicroAppRouteModule({
  appId: 'tasks',
  manifest: tasksManifest,
  meta: {
    authority: ['superadmin', 'local_operator'],
    hideChildrenInMenu: true,
    platform: 'all',
    plugin: 'operon',
  },
  name: 'Tasks',
});
