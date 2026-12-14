import { createApp, watchEffect } from 'vue';

import { registerAccessDirective } from '@operon/access';
import {
  setActionNotificationReporter,
  setActionTelemetryReporter,
} from '@operon/common-ui';
import { registerLoadingDirective } from '@operon/common-ui/es/loading';
import { KERNEL_INJECTION_KEY } from '@operon/kernel';
import { preferences } from '@operon/preferences';
import { initStores } from '@operon/stores';
import '@operon/styles';

import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';

import { createHostKernel } from '#/kernel/host-kernel';
import { $t, setupI18n } from '#/locales';
import { useNotificationStore } from '#/store/notification';

import { initComponentAdapter } from './adapter/component';
import { initSetupOperonForm } from './adapter/form';
import { initOperonVxeTable } from './adapter/vxe-table';
import App from './app.vue';
import { router } from './router';
import {
  addBreadcrumb,
  captureError,
  initBugsink,
  setBugsinkTag,
} from './utils/bugsink';

function registerEnvironmentTelemetry(): void {
  if (typeof window === 'undefined') {
    return;
  }

  const isPwa = window.matchMedia('(display-mode: standalone)').matches;
  setBugsinkTag('pwa', isPwa ? 'true' : 'false');
  setBugsinkTag('screen', `${window.innerWidth}x${window.innerHeight}`);
  setBugsinkTag('networkConnected', navigator.onLine ? 'true' : 'false');

  const handleConnectivity = (
    connected: boolean,
    level: 'info' | 'warning',
    message: string,
  ) => {
    setBugsinkTag('networkConnected', connected ? 'true' : 'false');
    addBreadcrumb({ category: 'network', level, message });
  };

  window.addEventListener('online', () =>
    handleConnectivity(true, 'info', 'Network connection restored'),
  );
  window.addEventListener('offline', () =>
    handleConnectivity(false, 'warning', 'Network connection lost'),
  );
}

async function bootstrap(namespace: string) {
  // Initialize component adapter
  await initComponentAdapter();

  // Initialize form components
  await initSetupOperonForm();

  // Set default modal configuration
  // setDefaultModalProps({
  //   fullscreenButton: false,
  // });

  const app = createApp(App);

  // Register v-loading directive
  registerLoadingDirective(app, {
    loading: 'loading', // Customize directive name here or provide false to omit registration
    spinning: 'spinning',
  });

  // Configure Pinia store before router to ensure active Pinia during navigation guards
  await initStores(app, { namespace });

  // Register vxe-table plugin with shadcn-vue renderers and portal interceptors
  initOperonVxeTable(app);

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        retry: 1,
        staleTime: 10_000,
      },
    },
  });
  app.use(VueQueryPlugin, { queryClient });

  // Setup internationalization (i18n)
  await setupI18n(app);

  // Configure router and guards
  app.use(router);

  // Provide host kernel at app root so Pinia setup stores and router guards resolve inject(KERNEL_INJECTION_KEY)
  app.provide(
    KERNEL_INJECTION_KEY,
    app.runWithContext(() => createHostKernel(router)),
  );

  // Initialize Bugsink (Sentry-compatible) error tracking and host Bell notification routing
  initBugsink(app, router);
  setActionTelemetryReporter(captureError);
  app.runWithContext(() => {
    const notificationStore = useNotificationStore();
    setActionNotificationReporter((payload) => {
      void notificationStore.push(payload);
    });
  });
  registerEnvironmentTelemetry();

  // Register access control directives
  registerAccessDirective(app);

  // Dynamically update document title without leaking per-navigation watchers
  watchEffect(() => {
    if (preferences.app.dynamicTitle && typeof document !== 'undefined') {
      const routeTitle = router.currentRoute.value.meta?.title;
      const translatedTitle =
        typeof routeTitle === 'string' ? $t(routeTitle) : '';
      document.title =
        (translatedTitle ? `${translatedTitle} - ` : '') + preferences.app.name;
    }
  });

  await router.isReady();

  app.mount('#app');
}

export { bootstrap };
