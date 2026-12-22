import { createApp, h } from 'vue';
import { createRouter, createWebHistory, RouterView } from 'vue-router';

import { createMockKernel, KERNEL_INJECTION_KEY } from '@operon/kernel';
import { initPreferences } from '@operon/preferences';
import '@operon/styles';

import { toast, Toaster } from '@operon-core/shadcn-ui';

import { createPinia } from 'pinia';

import { createSupabaseAccountAdapter } from './adapters/supabase-account';
import { $t, setupStandaloneI18n } from './locales';
import { accountManifest } from './manifest';

function dispatchToast(
  severity: 'error' | 'info' | 'success' | 'warning',
  message: string,
) {
  switch (severity) {
    case 'error': {
      toast.error(message);
      break;
    }
    case 'success': {
      toast.success(message);
      break;
    }
    case 'warning': {
      toast.warning(message);
      break;
    }
    default: {
      toast.info(message);
      break;
    }
  }
}

export async function bootstrap(
  namespace = import.meta.env.PROD ? 'operon-account' : 'operon-account-dev',
) {
  await initPreferences({
    namespace,
  });

  const app = createApp({
    render: () =>
      h('div', [h(RouterView), h(Toaster, { position: 'bottom-right' })]),
  });
  await setupStandaloneI18n(app);

  const pinia = createPinia();
  const router = createRouter({
    history: createWebHistory(),
    routes: [
      {
        path: '/',
        component: { render: () => h(RouterView) },
        redirect: `/${accountManifest.defaultPath}`,
        children: accountManifest.routes($t),
      },
      {
        path: '/:pathMatch(.*)*',
        redirect: `/${accountManifest.defaultPath}`,
      },
    ],
  });

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
  const supabaseAdapter =
    supabaseUrl && supabaseAnonKey
      ? createSupabaseAccountAdapter({
          anonKey: supabaseAnonKey,
          supabaseUrl,
        })
      : null;

  const kernel = createMockKernel({
    ...(supabaseAdapter ? { account: supabaseAdapter.account } : {}),
    events: {
      navigate: (path) => {
        void router.push(path);
      },
      notify: (type, message) => {
        dispatchToast(type, message);
      },
    },
  });
  app.provide(KERNEL_INJECTION_KEY, kernel);

  app.use(pinia);
  app.use(router);
  await router.isReady();
  app.mount('#app');
}
