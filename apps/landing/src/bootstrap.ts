import type { RouteRecordRaw } from 'vue-router';

import {
  initPreferences,
  preferences,
  updatePreferences,
} from '@operon/preferences';
import '@operon/styles';

import { loadLocaleMessages, setupStandaloneI18n } from './locales';

import './styles/effects.css';

export function createLandingRoutes(): RouteRecordRaw[] {
  return [
    {
      component: () => import('./views/home/index.vue'),
      meta: { staticLocale: 'en-US', title: 'Operon' },
      name: 'LandingHome',
      path: '/',
    },
    {
      component: () => import('./views/browser/index.vue'),
      meta: { staticLocale: 'en-US', title: 'Browser — Operon' },
      name: 'BrowserModule',
      path: '/browser',
    },
    {
      component: () => import('./views/quiz/index.vue'),
      meta: { staticLocale: 'vi-VN', title: 'Quiz — Operon' },
      name: 'QuizModule',
      path: '/quiz',
    },
    {
      name: 'LandingAlias',
      path: '/landing',
      redirect: '/browser',
    },
    {
      component: () => import('./views/not-found.vue'),
      meta: { staticLocale: 'en-US', title: '404' },
      name: 'NotFound',
      path: '/404',
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/404',
    },
  ];
}

export function resolveRouteStaticLocale(path: string): 'en-US' | 'vi-VN' {
  if (path === '/quiz' || path.startsWith('/quiz/')) {
    return 'vi-VN';
  }
  return 'en-US';
}

export function resolveSavedLocale(
  namespace = 'operon-landing',
): 'en-US' | 'vi-VN' | null {
  if (typeof window === 'undefined' || !window.localStorage) {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(`${namespace}-preferences`);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as { app?: { locale?: string } };
    if (parsed?.app?.locale === 'vi-VN' || parsed?.app?.locale === 'en-US') {
      return parsed.app.locale;
    }
    return null;
  } catch {
    return null;
  }
}

export async function setupLandingApp(
  app: import('vue').App,
  router: import('vue-router').Router,
  options: { isClient: boolean; namespace?: string },
) {
  const namespace = options.namespace ?? 'operon-landing';
  const savedLocale = options.isClient ? resolveSavedLocale(namespace) : null;

  if (options.isClient) {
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
  }

  await setupStandaloneI18n(app);

  router.beforeResolve(async (to) => {
    const staticLocale =
      (to.meta.staticLocale as 'en-US' | 'vi-VN' | undefined) ??
      resolveRouteStaticLocale(to.path);
    const targetLocale =
      options.isClient && savedLocale ? savedLocale : staticLocale;
    if (options.isClient) {
      updatePreferences({
        app: {
          locale: targetLocale,
        },
      });
    }
    await loadLocaleMessages(targetLocale);
  });
}
