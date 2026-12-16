import { createApp, h } from 'vue';
import { createRouter, createWebHistory, RouterView } from 'vue-router';

import { setupOperonVxeTable } from '@operon/common-ui';
import { createMockKernel, KERNEL_INJECTION_KEY } from '@operon/kernel';
import { initPreferences, preferences } from '@operon/preferences';
import '@operon/styles';

import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { createPinia } from 'pinia';

import { $t, setupStandaloneI18n } from './locales';
import { browsersManifest } from './manifest';

export async function bootstrap(namespace = 'operon-browsers-dev') {
  await initPreferences({
    namespace,
  });

  const app = createApp({ render: () => h(RouterView) });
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
    ],
  });

  // Standalone dev mock kernel
  const mockKernel = createMockKernel();
  await mockKernel.workspace.refresh?.();
  app.provide(KERNEL_INJECTION_KEY, mockKernel);

  app.use(VueQueryPlugin, { queryClient: new QueryClient() });
  app.use(pinia);
  app.use(router);
  await router.isReady();
  app.mount('#app');
}
