import { ViteSSG } from 'vite-ssg';

import App from './App.vue';
import { createLandingRoutes, setupLandingApp } from './bootstrap';

export const createApp = ViteSSG(
  App,
  {
    base: import.meta.env.BASE_URL,
    routes: createLandingRoutes(),
  },
  async ({ app, isClient, router }) => {
    await setupLandingApp(app, router, { isClient });
  },
);
