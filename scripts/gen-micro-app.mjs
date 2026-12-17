#!/usr/bin/env node
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import readline from 'node:readline/promises';

import {
  isInteractiveTTY,
  parseCliArgs,
  printHeader,
  printOutro,
  printStep,
} from './lib/cli-report.mjs';

const HELP = 'Usage: pnpm gen:app <app-name> [-h|--help]';

const parsed = parseCliArgs(process.argv.slice(2));
if (parsed.help) {
  console.log(HELP);
  process.exit(0);
}

const root = process.env.OPERON_ROOT
  ? resolve(process.env.OPERON_ROOT)
  : process.cwd();
let rawName = parsed.positionals[0]?.trim();
let headerPrinted = false;

if (!rawName && isInteractiveTTY() && process.stdin.isTTY) {
  printHeader('GEN MICRO-APP', 'Scaffold apps/<name>');
  headerPrinted = true;
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    const answer = await rl.question('│  Micro-app name (e.g. workflows): ');
    rawName = answer.trim();
  } finally {
    rl.close();
  }
}

if (!rawName) {
  console.error('[Error] Please provide a micro-app name:');
  console.error('  pnpm gen:app <app-name>');
  console.error('Example: pnpm gen:app workflows');
  process.exit(1);
}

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

const appDir = join(root, 'apps', name);

if (existsSync(appDir)) {
  console.error(`[Error] App directory "apps/${name}" already exists!`);
  process.exit(1);
}

// 1. Calculate next port
const appsDir = join(root, 'apps');
const existingApps = readdirSync(appsDir);
let maxPort = 5320;

for (const app of existingApps) {
  const viteConfigPath = join(appsDir, app, 'vite.config.ts');
  if (existsSync(viteConfigPath)) {
    const content = readFileSync(viteConfigPath, 'utf8');
    const match = content.match(/port:\s*(\d+)/);
    if (match) {
      const port = Number.parseInt(match[1], 10);
      if (port > maxPort) maxPort = port;
    }
  }
}

const nextPort = maxPort + 1;
if (!headerPrinted) {
  printHeader('GEN MICRO-APP', `@operon/${name} -> port ${nextPort}`);
}
printStep('INFO', 'scaffold', `apps/${name} (http://localhost:${nextPort})`);

// Helper to create directory & file
function makeFile(relPath, content) {
  const fullPath = join(appDir, relPath);
  const dir = resolve(fullPath, '..');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(fullPath, content.trimStart(), 'utf8');
}

// 2. Generate Files in apps/<name>
makeFile(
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
      imports: {
        '#/*': './src/*',
      },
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
);

makeFile(
  'tsconfig.json',
  `${JSON.stringify(
    {
      $schema: 'https://json.schemastore.org/tsconfig',
      extends: '@operon/tsconfig/web-app.json',
      compilerOptions: {
        paths: {
          '#/*': ['./src/*'],
        },
      },
      include: ['src/**/*.ts', 'src/**/*.tsx', 'src/**/*.vue'],
    },
    null,
    2,
  )}\n`,
);

makeFile(
  'tsconfig.node.json',
  `${JSON.stringify(
    {
      extends: '@operon/tsconfig/node.json',
      include: ['vite.config.ts'],
    },
    null,
    2,
  )}\n`,
);

makeFile(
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
);

makeFile(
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
);

makeFile(
  'README.md',
  `# @operon/${name}

${titleName} micro-app (\`${name}:*\` Pinia stores, \`src/manifest.ts\` routes, \`useKernel()\` host kernel).

\`\`\`sh
pnpm dev:${name}   # Standalone mock-host sandbox (port ${nextPort})
pnpm dev:workbench # Embedded at /${name}
\`\`\`
`,
);

makeFile(
  'src/main.ts',
  `import { bootstrap } from './bootstrap';

void bootstrap();
`,
);

makeFile(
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
);

makeFile(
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
);

makeFile(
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
);

makeFile(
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
);

makeFile(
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
);

makeFile(
  'src/remote-entry.ts',
  `export { ${camelName}Manifest } from './manifest';
`,
);

makeFile(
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
);

// E2E spec template under console/e2e/<name>/
const e2eFilePath = join(root, 'e2e', name, `${name}.spec.ts`);
mkdirSync(resolve(e2eFilePath, '..'), { recursive: true });
writeFileSync(
  e2eFilePath,
  `import { expect, test } from '@playwright/test';

import { mockGateway } from '../fixtures/gateway-mock';

test.describe('${titleName} micro-app', () => {
  test('renders /${name}/index when gateway is healthy', async ({ page }) => {
    await mockGateway(page, { mode: 'reachable' });

    await page.goto('/${name}/index');
    await expect(page.locator('h2')).toBeVisible();
  });
});
`,
  'utf8',
);

// 3. Register in Host Workbench (apps/workbench/package.json)
const shellPkgPath = join(root, 'apps', 'workbench', 'package.json');
const shellPkg = JSON.parse(readFileSync(shellPkgPath, 'utf8'));
shellPkg.dependencies[`@operon/${name}`] = 'workspace:*';
shellPkg.dependencies = Object.fromEntries(
  Object.entries(shellPkg.dependencies).toSorted(([a], [b]) =>
    a.localeCompare(b),
  ),
);
writeFileSync(shellPkgPath, `${JSON.stringify(shellPkg, null, 2)}\n`, 'utf8');

// 4. Create Route Module in Host Shell
const shellRoutePath = join(
  root,
  'apps',
  'workbench',
  'src',
  'router',
  'routes',
  'modules',
  `${name}.ts`,
);
writeFileSync(
  shellRoutePath,
  `import { ${camelName}Manifest } from '@operon/${name}';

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
`,
  'utf8',
);

// 5. Update apps.manifest.json & apps.ts in Host Shell
const manifestJsonPath = join(
  root,
  'apps',
  'workbench',
  'public',
  'apps.manifest.json',
);
if (existsSync(manifestJsonPath)) {
  const manifestData = JSON.parse(readFileSync(manifestJsonPath, 'utf8'));
  manifestData.apps[name] = {
    id: name,
    name: titleName,
    version: '0.1.0',
    devPort: nextPort,
    defaultPath: 'index',
    icon: 'lucide:layers',
    titleKey: `page.${name}.title`,
    order: 50,
  };
  writeFileSync(
    manifestJsonPath,
    `${JSON.stringify(manifestData, null, 2)}\n`,
    'utf8',
  );
}

const appsRegistryPath = join(
  root,
  'apps',
  'workbench',
  'src',
  'registry',
  'apps.ts',
);
if (existsSync(appsRegistryPath)) {
  const content = readFileSync(appsRegistryPath, 'utf8');
  const anchorRegex =
    /(export const APP_REGISTRY\b[\s\S]*?)(\n\};(?:\s*$|\s*\nexport))/;
  const newEntry = `  '${name}': {
    id: '${name}',
    name: '${titleName}',
    version: '0.1.0',
    devPort: ${nextPort},
    defaultPath: 'index',
    icon: 'lucide:layers',
    titleKey: 'page.${name}.title',
    order: 50,
  },`;
  if (!anchorRegex.test(content)) {
    throw new Error('Could not find APP_REGISTRY closing marker in apps.ts');
  }
  const updated = content.replace(anchorRegex, `$1\n${newEntry}$2`);
  writeFileSync(appsRegistryPath, updated, 'utf8');
}

// 6. Register i18n keys
for (const [lang, titleTranslation] of [
  ['en-US', titleName],
  ['vi-VN', titleName],
]) {
  const i18nPath = join(
    root,
    'apps',
    'workbench',
    'src',
    'locales',
    'langs',
    lang,
    'page.json',
  );
  if (existsSync(i18nPath)) {
    const data = JSON.parse(readFileSync(i18nPath, 'utf8'));
    data[name] = {
      title: titleTranslation,
      overview: lang === 'vi-VN' ? 'Tổng quan' : 'Overview',
    };
    writeFileSync(i18nPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  }
}

// 7. Add npm scripts in root package.json
const rootPkgPath = join(root, 'package.json');
const rootPkg = JSON.parse(readFileSync(rootPkgPath, 'utf8'));
rootPkg.scripts[`build:${name}`] = `pnpm -F @operon/${name} run build`;
rootPkg.scripts[`dev:${name}`] = `pnpm -F @operon/${name} run dev`;
writeFileSync(rootPkgPath, `${JSON.stringify(rootPkg, null, 2)}\n`, 'utf8');

// 8. Register dev:<name> in root operon/.vscode/tasks.json (outside sandbox tests)
const rootTasksPath = join(root, '..', '.vscode', 'tasks.json');
const taskLabel = `dev: ${name}`;
if (!process.env.OPERON_ROOT && existsSync(rootTasksPath)) {
  const tasksDoc = JSON.parse(readFileSync(rootTasksPath, 'utf8'));
  const hasTask = tasksDoc.tasks?.some((t) => t.label === taskLabel);
  if (!hasTask && Array.isArray(tasksDoc.tasks)) {
    tasksDoc.tasks.push({
      label: taskLabel,
      type: 'shell',
      command: `pnpm -F @operon/${name} dev`,
      options: { cwd: `\${workspaceFolder}/console` },
      isBackground: true,
      presentation: { panel: 'dedicated' },
      problemMatcher: [],
    });
    writeFileSync(
      rootTasksPath,
      `${JSON.stringify(tasksDoc, null, 2)}\n`,
      'utf8',
    );
  }
}

printStep('OK', 'created', `apps/${name} (port ${nextPort})`);
printStep('INFO', 'standalone', `pnpm dev:${name} (http://localhost:${nextPort})`);
printStep(
  'INFO',
  'workbench',
  `pnpm dev:workbench (http://localhost:5320/${name})`,
);
printOutro(1, 0);
