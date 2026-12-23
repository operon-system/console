import { computed, createApp, defineComponent, Fragment, h } from 'vue';
import { createRouter, createWebHistory, RouterView } from 'vue-router';

import { setupOperonVxeTable } from '@operon/common-ui';
import { createMockKernel, KERNEL_INJECTION_KEY } from '@operon/kernel';
import { initPreferences, preferences } from '@operon/preferences';
import '@operon/styles';

import { toast, Toaster } from '@operon-core/shadcn-ui';

import { createPinia } from 'pinia';

import { $t, setupStandaloneI18n } from './locales';
import { quizManifest } from './manifest';
import { installChunkRecovery } from './utils/chunk-recovery';
import { QUIZ_STANDALONE_KEY } from './utils/onboarding';

function dispatchToast(
  severity: 'error' | 'info' | 'success' | 'warning',
  title: string,
  description?: string,
) {
  const options = description ? { description } : undefined;
  switch (severity) {
    case 'error': {
      toast.error(title, options);
      break;
    }
    case 'success': {
      toast.success(title, options);
      break;
    }
    case 'warning': {
      toast.warning(title, options);
      break;
    }
    default: {
      toast.info(title, options);
      break;
    }
  }
}

export function resolveDefaultQuizLocale(
  offsetMinutes = new Date().getTimezoneOffset(),
): 'en-US' | 'vi-VN' {
  return offsetMinutes === -420 ? 'vi-VN' : 'en-US';
}

export async function bootstrap(
  namespace = import.meta.env.PROD ? 'operon-quiz' : 'operon-quiz-dev',
) {
  await initPreferences({
    namespace,
    overrides: {
      app: {
        locale: resolveDefaultQuizLocale(),
      },
    },
  });

  const isNarrow =
    globalThis.window !== undefined &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 767px)').matches;

  const RootShell = defineComponent({
    name: 'QuizStandaloneRoot',
    setup() {
      const toastTheme = computed<'dark' | 'light'>(() =>
        preferences.theme.mode === 'dark' ? 'dark' : 'light',
      );
      return () =>
        h(Fragment, null, [
          h(RouterView),
          h(Toaster, {
            closeButton: false,
            offset: isNarrow ? 12 : 52,
            position: isNarrow ? 'top-center' : 'bottom-center',
            style: {
              '--normal-bg': 'hsl(var(--popover))',
              '--normal-border': 'hsl(var(--border))',
              '--normal-text': 'hsl(var(--popover-foreground))',
            },
            theme: toastTheme.value,
            toastOptions: {
              actionButtonStyle: {
                background: 'hsl(var(--primary))',
                borderRadius: '0.375rem',
                color: 'hsl(var(--primary-foreground))',
                fontSize: '0.75rem',
                fontWeight: '600',
                height: '2rem',
                padding: '0 0.75rem',
              },
              style: {
                background: 'hsl(var(--popover))',
                border: '1px solid hsl(var(--border))',
                boxShadow: '0 12px 32px rgba(0, 0, 0, 0.35)',
                color: 'hsl(var(--popover-foreground))',
              },
            },
          }),
        ]);
    },
  });

  const app = createApp(RootShell);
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
      {
        path: '/:pathMatch(.*)*',
        redirect: `/${quizManifest.defaultPath}`,
      },
    ],
  });

  const mockKernel = createMockKernel({
    events: {
      navigate: (path) => {
        void router.push(path);
      },
      notify: (type, message) => {
        dispatchToast(type, message);
      },
    },
    notifications: {
      getPermission: async () => 'default',
      platform: 'web',
      push: async (payload) => {
        if (payload.channels && !payload.channels.includes('toast')) return;
        dispatchToast(payload.severity ?? 'info', payload.title, payload.body);
      },
      requestPermission: async () => 'default',
    },
  });
  await mockKernel.workspace.refresh?.();
  app.provide(KERNEL_INJECTION_KEY, mockKernel);
  app.provide(QUIZ_STANDALONE_KEY, true);

  installChunkRecovery(router);

  app.use(pinia);
  app.use(router);
  await router.isReady();
  app.mount('#app');

  installPwaUpdateNotice();
}

function installPwaUpdateNotice() {
  if (!import.meta.env.PROD || globalThis.navigator === undefined) return;
  const sw = globalThis.navigator.serviceWorker;
  if (!sw) return;

  const hadController = Boolean(sw.controller);
  let prompted = false;
  sw.addEventListener('controllerchange', () => {
    if (!hadController || prompted) return;
    prompted = true;
    toast.info($t('quiz.updateReadyTitle'), {
      action: {
        label: $t('quiz.updateReadyAction'),
        onClick: () => globalThis.location.reload(),
      },
      duration: Number.POSITIVE_INFINITY,
    });
  });

  if (globalThis.document !== undefined) {
    globalThis.document.addEventListener('visibilitychange', () => {
      if (globalThis.document.visibilityState !== 'visible') return;
      void sw
        .getRegistration()
        .then((reg) => reg?.update())
        .catch(() => undefined);
    });
  }
}
