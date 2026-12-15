import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

describe('gen-micro-app CLI Scaffolder', () => {
  const repoRoot = process.cwd();
  const sandboxDir = join(repoRoot, '.temp', 'test-gen-app-sandbox');
  const testAppName = 'unit-test-sample';
  const testAppDir = join(sandboxDir, 'apps', testAppName);
  const shellRoutePath = join(
    sandboxDir,
    'apps',
    'workbench',
    'src',
    'router',
    'routes',
    'modules',
    `${testAppName}.ts`,
  );

  beforeEach(() => {
    rmSync(sandboxDir, { force: true, recursive: true });
    mkdirSync(join(sandboxDir, 'apps', 'workbench', 'public'), {
      recursive: true,
    });
    mkdirSync(join(sandboxDir, 'apps', 'workbench', 'src', 'registry'), {
      recursive: true,
    });
    mkdirSync(
      join(
        sandboxDir,
        'apps',
        'workbench',
        'src',
        'router',
        'routes',
        'modules',
      ),
      {
        recursive: true,
      },
    );
    mkdirSync(
      join(sandboxDir, 'apps', 'workbench', 'src', 'locales', 'langs', 'en-US'),
      {
        recursive: true,
      },
    );
    mkdirSync(
      join(sandboxDir, 'apps', 'workbench', 'src', 'locales', 'langs', 'vi-VN'),
      {
        recursive: true,
      },
    );

    // Seed mock structure in sandbox
    cpSync(
      join(repoRoot, 'apps', 'workbench', 'package.json'),
      join(sandboxDir, 'apps', 'workbench', 'package.json'),
    );
    cpSync(
      join(repoRoot, 'apps', 'workbench', 'public', 'apps.manifest.json'),
      join(sandboxDir, 'apps', 'workbench', 'public', 'apps.manifest.json'),
    );
    cpSync(
      join(repoRoot, 'apps', 'workbench', 'src', 'registry', 'apps.ts'),
      join(sandboxDir, 'apps', 'workbench', 'src', 'registry', 'apps.ts'),
    );
    cpSync(
      join(
        repoRoot,
        'apps',
        'workbench',
        'src',
        'locales',
        'langs',
        'en-US',
        'page.json',
      ),
      join(
        sandboxDir,
        'apps',
        'workbench',
        'src',
        'locales',
        'langs',
        'en-US',
        'page.json',
      ),
    );
    cpSync(
      join(
        repoRoot,
        'apps',
        'workbench',
        'src',
        'locales',
        'langs',
        'vi-VN',
        'page.json',
      ),
      join(
        sandboxDir,
        'apps',
        'workbench',
        'src',
        'locales',
        'langs',
        'vi-VN',
        'page.json',
      ),
    );
    cpSync(join(repoRoot, 'package.json'), join(sandboxDir, 'package.json'));
  });

  afterEach(() => {
    rmSync(sandboxDir, { force: true, recursive: true });
  });

  it('scaffolds a complete valid micro-app in sandbox without touching real repository', () => {
    const scriptPath = resolve(repoRoot, 'scripts', 'gen-micro-app.mjs');

    execSync(`node "${scriptPath}" ${testAppName}`, {
      cwd: repoRoot,
      env: {
        ...process.env,
        OPERON_ROOT: sandboxDir,
      },
      stdio: 'pipe',
    });

    expect(existsSync(join(testAppDir, 'package.json'))).toBe(true);
    expect(existsSync(join(testAppDir, 'vite.config.ts'))).toBe(true);
    expect(existsSync(join(testAppDir, 'src', 'main.ts'))).toBe(true);
    expect(existsSync(join(testAppDir, 'src', 'bootstrap.ts'))).toBe(true);
    expect(existsSync(join(testAppDir, 'src', 'manifest.ts'))).toBe(true);
    expect(existsSync(join(testAppDir, 'src', 'remote-entry.ts'))).toBe(true);
    expect(existsSync(join(testAppDir, 'src', 'locales', 'index.ts'))).toBe(
      true,
    );
    expect(
      existsSync(
        join(
          testAppDir,
          'src',
          'locales',
          'langs',
          'en-US',
          `${testAppName}.json`,
        ),
      ),
    ).toBe(true);
    expect(
      existsSync(
        join(
          testAppDir,
          'src',
          'locales',
          'langs',
          'vi-VN',
          `${testAppName}.json`,
        ),
      ),
    ).toBe(true);
    expect(existsSync(join(testAppDir, 'src', 'views', 'index.vue'))).toBe(
      true,
    );

    const pkg = JSON.parse(
      readFileSync(join(testAppDir, 'package.json'), 'utf8'),
    );
    expect(pkg.name).toBe(`@operon/${testAppName}`);
    expect(pkg.dependencies['@operon/kernel']).toBe('workspace:*');
    expect(pkg.dependencies['@operon/locales']).toBe('workspace:*');

    // Check shell route & E2E stub were created in sandbox (without sample store bloat)
    expect(existsSync(shellRoutePath)).toBe(true);
    expect(existsSync(join(testAppDir, 'src', 'stores', 'sample.ts'))).toBe(
      false,
    );
    expect(
      existsSync(
        join(sandboxDir, 'e2e', testAppName, `${testAppName}.spec.ts`),
      ),
    ).toBe(true);

    const viewSrc = readFileSync(
      join(testAppDir, 'src', 'views', 'index.vue'),
      'utf8',
    );
    expect(viewSrc).toContain('CardHeader');
    expect(viewSrc).toContain('Badge');

    const registrySrc = readFileSync(
      join(sandboxDir, 'apps', 'workbench', 'src', 'registry', 'apps.ts'),
      'utf8',
    );
    expect(registrySrc).toContain(`'${testAppName}':`);
    expect(registrySrc).toContain(`titleKey: 'page.${testAppName}.title'`);

    const enJson = JSON.parse(
      readFileSync(
        join(
          testAppDir,
          'src',
          'locales',
          'langs',
          'en-US',
          `${testAppName}.json`,
        ),
        'utf8',
      ),
    );
    const viJson = JSON.parse(
      readFileSync(
        join(
          testAppDir,
          'src',
          'locales',
          'langs',
          'vi-VN',
          `${testAppName}.json`,
        ),
        'utf8',
      ),
    );
    expect(Object.keys(enJson).toSorted()).toEqual(
      Object.keys(viJson).toSorted(),
    );
  });
});
