export function normalizeAppNames(rawName) {
  const name = rawName
    .toLowerCase()
    .replaceAll(/[^a-z0-9-]/g, '-')
    .replaceAll(/^-+|-+$/g, '');
  const camelName = name.replaceAll(/-([a-z0-9])/g, (_, char) =>
    char.toUpperCase(),
  );
  const pascalName = camelName.charAt(0).toUpperCase() + camelName.slice(1);
  const titleName = name
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  return { camelName, name, pascalName, titleName };
}

export function buildMicroAppFiles({
  camelName,
  name,
  nextPort,
  pascalName,
  titleName,
}) {
  return [
    [
      'package.json',
      `${JSON.stringify(
        {
          name: `@operon/${name}`,
          version: '0.1.0',
          homepage: 'https://github.com/operon-system/operon',
          repository: {
            type: 'git',
            url: 'git+https://github.com/operon-system/operon.git',
            directory: `apps/${name}`,
          },
          license: 'MIT',
          author: 'operon',
          type: 'module',
          scripts: {
            build: 'vite build',
            dev: `vite --port ${nextPort} --host`,
            preview: 'vite preview',
            typecheck: 'vue-tsc --noEmit --skipLibCheck',
          },
          imports: { '#/*': './src/*' },
          exports: {
            '.': './src/remote-entry.ts',
            './remote-entry': './src/remote-entry.ts',
            './views/*': './src/views/*',
          },
          dependencies: {
            '@lucide/vue': 'catalog:',
            '@operon-core/shadcn-ui': 'workspace:*',
            '@operon/common-ui': 'workspace:*',
            '@operon/kernel': 'workspace:*',
            '@operon/locales': 'workspace:*',
            '@operon/preferences': 'workspace:*',
            '@operon/sdk': 'workspace:*',
            '@operon/styles': 'workspace:*',
            '@operon/types': 'workspace:*',
            pinia: 'catalog:',
            vue: 'catalog:',
            'vue-router': 'catalog:',
          },
          devDependencies: {
            '@operon/vite-config': 'workspace:*',
            vite: 'catalog:',
            'vue-tsc': 'catalog:',
          },
        },
        null,
        2,
      )}\n`,
    ],
    [
      'tsconfig.json',
      `${JSON.stringify(
        {
          $schema: 'https://json.schemastore.org/tsconfig',
          extends: '@operon/tsconfig/web-app.json',
          compilerOptions: { paths: { '#/*': ['./src/*'] } },
          include: ['src/**/*.ts', 'src/**/*.tsx', 'src/**/*.vue'],
        },
        null,
        2,
      )}\n`,
    ],
    [
      'tsconfig.node.json',
      `${JSON.stringify(
        {
          extends: '@operon/tsconfig/node.json',
          include: ['vite.config.ts'],
        },
        null,
        2,
      )}\n`,
    ],
    [
      'vite.config.ts',
      `import { defineConfig } from '@operon/vite-config';

export default defineConfig(async () => {
  return {
    application: {
      html: true,
      pwa: false,
    },
    vite: {
      server: {
        cors: true,
        host: true,
        port: ${nextPort},
      },
    },
  };
});
`,
    ],
    [
      'index.html',
      `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>@operon/${name} Dev Sandbox</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
`,
    ],
    [
      'README.md',
      `# @operon/${name}

${titleName} micro-app (\`${name}:*\` Pinia stores, \`src/manifest.ts\` routes, \`useKernel()\` host kernel).

\`\`\`sh
pnpm dev:${name}   # Standalone mock-host sandbox (port ${nextPort})
pnpm dev:workbench # Embedded at /${name}
\`\`\`
`,
    ],
    [
      'src/main.ts',
      `import { bootstrap } from './bootstrap';

void bootstrap();
`,
    ],
    [
      'src/locales/index.ts',
      `import type { App } from 'vue';

import type { SupportedLanguagesType } from '@operon/locales';

import {
  $t,
  setupI18n as coreSetup,
  loadLocalesMapFromDir,
  registerLocaleMessages,
} from '@operon/locales';
import { preferences } from '@operon/preferences';

const APP_LOCALE_ID = '${name}';

const modules = import.meta.glob('./langs/**/*.json');

const localesMap = loadLocalesMapFromDir(
  /\\.\\/langs\\/([^/]+)\\/(.*)\\.json$/,
  modules,
);

async function loadMessages(lang: SupportedLanguagesType) {
  const appLocaleMessages = await localesMap[lang]?.();
  return appLocaleMessages?.default;
}

export async function setupAppLocales() {
  await registerLocaleMessages(APP_LOCALE_ID, loadMessages);
}

export async function setupStandaloneI18n(app: App) {
  await coreSetup(app, {
    defaultLocale: preferences.app.locale,
    loadMessages,
    missingWarn: !import.meta.env.PROD,
  });
}

export { $t };
`,
    ],
    [
      `src/locales/langs/en-US/${name}.json`,
      `${JSON.stringify(
        {
          title: `${titleName} Micro-App`,
          description: `Scaffolded autonomous micro-frontend running on port ${nextPort}.`,
          test_toast_btn: 'Test Shell Toast',
        },
        null,
        2,
      )}\n`,
    ],
    [
      `src/locales/langs/vi-VN/${name}.json`,
      `${JSON.stringify(
        {
          title: `Phân hệ ${titleName}`,
          description: `Micro-frontend độc lập khởi chạy trên cổng ${nextPort}.`,
          test_toast_btn: 'Kiểm tra thông báo Shell',
        },
        null,
        2,
      )}\n`,
    ],
    [
      'src/bootstrap.ts',
      `import { createApp, h } from 'vue';
import { createRouter, createWebHistory, RouterView } from 'vue-router';

import { setupOperonVxeTable } from '@operon/common-ui';
import { createMockKernel, KERNEL_INJECTION_KEY } from '@operon/kernel';
import { initPreferences, preferences } from '@operon/preferences';
import '@operon/styles';

import { createPinia } from 'pinia';

import { $t, setupStandaloneI18n } from './locales';
import { ${camelName}Manifest } from './manifest';

export async function bootstrap(namespace = 'operon-${name}-dev') {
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
        redirect: \`/\${${camelName}Manifest.defaultPath}\`,
        children: ${camelName}Manifest.routes($t),
      },
    ],
  });

  const mockKernel = createMockKernel();
  await mockKernel.workspace.refresh?.();
  app.provide(KERNEL_INJECTION_KEY, mockKernel);

  app.use(pinia);
  app.use(router);
  await router.isReady();
  app.mount('#app');
}
`,
    ],
    [
      'src/manifest.ts',
      `import type { RouteRecordRaw } from 'vue-router';

import { setupAppLocales } from './locales';

/** Manifest definitions for @operon/${name} */
export const ${camelName}Manifest = {
  id: '${name}',
  name: '${titleName}',
  defaultPath: 'index',
  setupLocales: setupAppLocales,
  routes(t: (key: string) => string): RouteRecordRaw[] {
    return [
      {
        name: '${pascalName}Index',
        path: 'index',
        component: () => import('./views/index.vue'),
        meta: {
          authority: ['superadmin', 'local_operator'],
          icon: 'lucide:layers',
          plugin: 'operon',
          title: t('page.${name}.title'),
        },
      },
    ];
  },
};
`,
    ],
    [
      'src/remote-entry.ts',
      `export { ${camelName}Manifest } from './manifest';
`,
    ],
    [
      'src/views/index.vue',
      `<script lang="ts" setup>
import { Page } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@operon-core/shadcn-ui';

import { Layers } from '@lucide/vue';

defineOptions({ name: '${pascalName}IndexView' });

const kernel = useKernel();
</script>

<template>
  <Page content-class="flex min-h-0 flex-1 flex-col gap-3.5" scrollable>
    <Card class="border-border shadow-none">
      <CardHeader class="flex flex-row items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <Layers class="text-primary size-5" />
          <div>
            <CardTitle class="text-lg">
              {{ $t('${name}.title') }}
            </CardTitle>
            <CardDescription>
              {{ $t('${name}.description') }}
            </CardDescription>
          </div>
        </div>
        <Badge variant="outline">
          {{ kernel.auth.workspaceId || 'local-default' }}
        </Badge>
      </CardHeader>
      <CardContent />
    </Card>
  </Page>
</template>
`,
    ],
  ];
}

export function buildE2eSpec({ name, titleName }) {
  return `import { expect, test } from '@playwright/test';

import { mockGateway } from '../fixtures/gateway-mock';

test.describe('${titleName} micro-app', () => {
  test('renders /${name}/index when gateway is healthy', async ({ page }) => {
    await mockGateway(page, { mode: 'reachable' });

    await page.goto('/${name}/index');
    await expect(page.locator('h2')).toBeVisible();
  });
});
`;
}

export function buildWorkbenchRouteModule({ camelName, name, pascalName }) {
  return `import { ${camelName}Manifest } from '@operon/${name}';

import { defineMicroAppRouteModule } from '../micro-app-route';

export default defineMicroAppRouteModule({
  appId: '${name}',
  manifest: ${camelName}Manifest,
  meta: {
    authority: ['superadmin', 'local_operator'],
    hideChildrenInMenu: true,
    platform: 'all',
    plugin: 'operon',
  },
  name: '${pascalName}',
});
`;
}
