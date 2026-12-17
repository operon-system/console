import { createApp, h } from 'vue';
import { createRouter, createWebHistory, RouterView } from 'vue-router';

import {
  initPreferences,
  preferences,
  updatePreferences,
} from '@operon/preferences';
import '@operon/styles';

import { setupStandaloneI18n } from './locales';

import './styles/effects.css';

export function createLandingRoutes() {
  const LandingView = () => import('./views/landing/index.vue');
  return [
    {
      component: LandingView,
      name: 'LandingHome',
      path: '/',
    },
    {
      component: LandingView,
      name: 'LandingAlias',
      path: '/landing',
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ];
}

export async function bootstrap(namespace = 'operon-landing') {
  await initPreferences({
    namespace,
    overrides: {
      theme: {
        builtinType: 'neutral',
        colorPrimary: 'hsl(0 0% 9%)',
      },
    },
  });

  if (preferences.theme.builtinType !== 'neutral') {
    updatePreferences({
      theme: {
        builtinType: 'neutral',
        colorPrimary: 'hsl(0 0% 9%)',
      },
    });
  }

  const app = createApp({ render: () => h(RouterView) });
  await setupStandaloneI18n(app);

  const router = createRouter({
    history: createWebHistory(),
    routes: createLandingRoutes(),
  });

  app.use(router);
  await router.isReady();
  app.mount('#app');
}
