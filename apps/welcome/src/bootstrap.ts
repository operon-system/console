import { createApp, h } from 'vue';
import { createRouter, createWebHistory, RouterView } from 'vue-router';

import { initPreferences } from '@operon/preferences';
import '@operon/styles';

import { setupStandaloneI18n } from './locales';

import './styles/effects.css';

export function createWelcomeRoutes() {
  const WelcomeView = () => import('./views/welcome/index.vue');
  return [
    {
      component: WelcomeView,
      name: 'WelcomeHome',
      path: '/',
    },
    {
      component: WelcomeView,
      name: 'WelcomeAlias',
      path: '/welcome',
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ];
}

export async function bootstrap(namespace = 'operon-welcome') {
  await initPreferences({
    namespace,
  });

  const app = createApp({ render: () => h(RouterView) });
  await setupStandaloneI18n(app);

  const router = createRouter({
    history: createWebHistory(),
    routes: createWelcomeRoutes(),
  });

  app.use(router);
  await router.isReady();
  app.mount('#app');
}
