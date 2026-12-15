import { chatManifest } from '@operon/chat';

import { defineMicroAppRouteModule } from '../micro-app-route';

export default defineMicroAppRouteModule({
  appId: 'chat',
  manifest: chatManifest,
  meta: {
    authority: ['superadmin', 'local_operator'],
    hideChildrenInMenu: true,
    platform: 'all',
    plugin: 'operon',
  },
  name: 'Chat',
  redirectToDefault: false,
});
