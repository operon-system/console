import { createApp, h } from 'vue';
import { createRouter, createWebHistory, RouterView } from 'vue-router';

import { setupOperonVxeTable } from '@operon/common-ui';
import {
  createMockKernel,
  KERNEL_INJECTION_KEY,
  resolveWebGatewayToken,
  setGatewayAuthRequired,
} from '@operon/kernel';
import { initPreferences, preferences } from '@operon/preferences';
import '@operon/styles';

import { toast } from '@operon-core/shadcn-ui';

import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { createPinia } from 'pinia';

import StandaloneShell from './components/StandaloneShell.vue';
import { $t, setupStandaloneI18n } from './locales';
import { browsersManifest } from './manifest';

export async function bootstrap(
  namespace = import.meta.env.PROD ? 'operon-browser' : 'operon-browsers-dev',
) {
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
          toast[type](message);
        },
      },
    },
    {
      onUnauthorized: () => {
        setGatewayAuthRequired(true);
      },
      resolveToken: resolveWebGatewayToken,
    },
  );
  app.provide(KERNEL_INJECTION_KEY, mockKernel);

  app.use(VueQueryPlugin, { queryClient: new QueryClient() });
  app.use(pinia);
  app.use(router);
  await router.isReady();
  app.mount('#app');
}
