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
  isMain,
  parseCliArgs,
  printHeader,
  printOutro,
  printStep,
} from './lib/cli-report.mjs';
import {
  buildE2eSpec,
  buildMicroAppFiles,
  buildWorkbenchRouteModule,
  normalizeAppNames,
} from './lib/micro-app-templates.mjs';

const HELP = 'Usage: pnpm gen:app <app-name> [-h|--help]';

function writeUtf8(filePath, content) {
  const dir = resolve(filePath, '..');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(filePath, content.trimStart(), 'utf8');
}

export function resolveNextDevPort(appsDir) {
  let maxPort = 5320;
  for (const app of readdirSync(appsDir)) {
    const viteConfigPath = join(appsDir, app, 'vite.config.ts');
    if (!existsSync(viteConfigPath)) continue;
    const match = readFileSync(viteConfigPath, 'utf8').match(/port:\s*(\d+)/);
    if (match) {
      const port = Number.parseInt(match[1], 10);
      if (port > maxPort) maxPort = port;
    }
  }
  return maxPort + 1;
}

function registerInWorkbench(root, names, nextPort) {
  const { name, titleName } = names;

  const shellPkgPath = join(root, 'apps', 'workbench', 'package.json');
  const shellPkg = JSON.parse(readFileSync(shellPkgPath, 'utf8'));
  shellPkg.dependencies[`@operon/${name}`] = 'workspace:*';
  shellPkg.dependencies = Object.fromEntries(
    Object.entries(shellPkg.dependencies).toSorted(([a], [b]) =>
      a.localeCompare(b),
    ),
  );
  writeFileSync(shellPkgPath, `${JSON.stringify(shellPkg, null, 2)}\n`, 'utf8');

  writeUtf8(
    join(
      root,
      'apps',
      'workbench',
      'src',
      'router',
      'routes',
      'modules',
      `${name}.ts`,
    ),
    buildWorkbenchRouteModule(names),
  );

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
    writeFileSync(
      appsRegistryPath,
      content.replace(anchorRegex, `$1\n${newEntry}$2`),
      'utf8',
    );
  }

  for (const lang of ['en-US', 'vi-VN']) {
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
        title: titleName,
        overview: lang === 'vi-VN' ? 'Tổng quan' : 'Overview',
      };
      writeFileSync(i18nPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
    }
  }
}

export function scaffoldMicroApp({ headerPrinted = false, rawName, root }) {
  const names = normalizeAppNames(rawName);
  const { name } = names;
  const appDir = join(root, 'apps', name);

  if (existsSync(appDir)) {
    throw new Error(`App directory "apps/${name}" already exists!`);
  }

  const nextPort = resolveNextDevPort(join(root, 'apps'));
  if (!headerPrinted) {
    printHeader('GEN MICRO-APP', `@operon/${name} -> port ${nextPort}`);
  }
  printStep('INFO', 'scaffold', `apps/${name} (http://localhost:${nextPort})`);

  for (const [relPath, content] of buildMicroAppFiles({
    ...names,
    nextPort,
  })) {
    writeUtf8(join(appDir, relPath), content);
  }
  writeUtf8(join(root, 'e2e', name, `${name}.spec.ts`), buildE2eSpec(names));
  registerInWorkbench(root, names, nextPort);

  const rootPkgPath = join(root, 'package.json');
  const rootPkg = JSON.parse(readFileSync(rootPkgPath, 'utf8'));
  rootPkg.scripts[`build:${name}`] = `pnpm -F @operon/${name} run build`;
  rootPkg.scripts[`dev:${name}`] = `pnpm -F @operon/${name} run dev`;
  writeFileSync(rootPkgPath, `${JSON.stringify(rootPkg, null, 2)}\n`, 'utf8');

  const rootTasksPath = join(root, '..', '.vscode', 'tasks.json');
  const taskLabel = `dev: ${name}`;
  if (!process.env.OPERON_ROOT && existsSync(rootTasksPath)) {
    const tasksDoc = JSON.parse(readFileSync(rootTasksPath, 'utf8'));
    if (
      Array.isArray(tasksDoc.tasks) &&
      !tasksDoc.tasks.some((t) => t.label === taskLabel)
    ) {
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

  return { appDir, name, nextPort };
}

async function main() {
  const parsed = parseCliArgs(process.argv.slice(2));
  if (parsed.help) {
    console.log(HELP);
    return 0;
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
    return 1;
  }

  const { name, nextPort } = scaffoldMicroApp({ headerPrinted, rawName, root });
  printStep('OK', 'created', `apps/${name} (port ${nextPort})`);
  printStep(
    'INFO',
    'standalone',
    `pnpm dev:${name} (http://localhost:${nextPort})`,
  );
  printStep(
    'INFO',
    'workbench',
    `pnpm dev:workbench (http://localhost:5320/${name})`,
  );
  printOutro(1, 0);
  return 0;
}

if (isMain(import.meta.url)) {
  main()
    .then((code) => process.exit(code))
    .catch((error) => {
      console.error(`[Error] ${error.message}`);
      process.exit(1);
    });
}
