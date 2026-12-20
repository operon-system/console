import { createApp, h } from 'vue';
import { createRouter, createWebHistory, RouterView } from 'vue-router';

import { setupOperonVxeTable } from '@operon/common-ui';
import { createMockKernel, KERNEL_INJECTION_KEY } from '@operon/kernel';
import { initPreferences, preferences } from '@operon/preferences';
import '@operon/styles';

import { createPinia } from 'pinia';

import { $t, setupStandaloneI18n } from './locales';
import { quizManifest } from './manifest';
import { installChunkRecovery } from './utils/chunk-recovery';

export async function bootstrap(namespace = 'operon-quiz-dev') {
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
        redirect: `/${quizManifest.defaultPath}`,
        children: quizManifest.routes($t),
      },
    ],
  });

  const mockKernel = createMockKernel();
  await mockKernel.workspace.refresh?.();
  app.provide(KERNEL_INJECTION_KEY, mockKernel);

  installChunkRecovery(router);

  app.use(pinia);
  app.use(router);
  await router.isReady();
  app.mount('#app');
}
