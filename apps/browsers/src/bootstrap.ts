import { createApp, h } from 'vue';
import { createRouter, createWebHistory, RouterView } from 'vue-router';

import { setupOperonVxeTable } from '@operon/common-ui';
import {
  consumeHashGatewayEnrollment,
  createMockKernel,
  getActiveGatewayBaseUrl,
  KERNEL_INJECTION_KEY,
  resolveActiveGatewayToken,
  setGatewayAuthRequired,
} from '@operon/kernel';
import { initPreferences, preferences } from '@operon/preferences';
import '@operon/styles';

import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { createPinia } from 'pinia';

import StandaloneShell from './components/StandaloneShell.vue';
import { $t, setupStandaloneI18n } from './locales';
import { browsersManifest } from './manifest';
import { useBrowserNotificationStore } from './stores/notification';

export async function bootstrap(
  namespace = import.meta.env.PROD ? 'operon-browser' : 'operon-browsers-dev',
) {
  consumeHashGatewayEnrollment();
  await initPreferences({
    namespace,
  });

  const app = createApp(StandaloneShell);
  setupOperonVxeTable(app, {
    dark: preferences.theme.mode === 'dark',
    locale: preferences.app.locale === 'vi-VN' ? 'vi-VN' : 'en-US',
  });
  await setupStandaloneI18n(app);

  const pinia = createPinia();
  const notificationStore = useBrowserNotificationStore(pinia);
  const router = createRouter({
    history: createWebHistory(),
    routes: [
      {
        path: '/',
        component: { render: () => h(RouterView) },
        redirect: `/${browsersManifest.defaultPath}`,
        children: browsersManifest.routes($t),
      },
      {
        path: '/:pathMatch(.*)*',
        redirect: `/${browsersManifest.defaultPath}`,
      },
    ],
  });

  const mockKernel = createMockKernel(
    {
      events: {
        navigate: (path) => {
          void router.push(path);
        },
        notify: (type, message) => {
          notificationStore.push({
            channels: ['in-app', 'toast'],
            severity: type,
            title: message,
          });
        },
      },
      notifications: {
        getPermission: async () => 'default',
        platform: 'web',
        push: async (payload) => {
          notificationStore.push(payload);
        },
        requestPermission: async () => 'default',
      },
      standalone: true,
    },
    {
      onUnauthorized: () => {
        setGatewayAuthRequired(true);
      },
      resolveBaseUrl: getActiveGatewayBaseUrl,
      resolveToken: resolveActiveGatewayToken,
    },
  );
  app.provide(KERNEL_INJECTION_KEY, mockKernel);

  app.use(VueQueryPlugin, { queryClient: new QueryClient() });
  app.use(pinia);
  app.use(router);
  await router.isReady();
  app.mount('#app');
}
