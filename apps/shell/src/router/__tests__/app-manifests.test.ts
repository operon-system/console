import { createMemoryHistory, createRouter } from 'vue-router';

import { accessTokensManifest } from '@operon/access-tokens';
import { actionsManifest } from '@operon/actions';
import { browsersManifest } from '@operon/browsers';
import { secretsManifest } from '@operon/secrets';
import { systemManifest } from '@operon/system';
import { tasksManifest } from '@operon/tasks';
import { workspacesManifest } from '@operon/workspaces';

import { describe, expect, it } from 'vitest';

const t = (key: string) => key;

describe('business application route integration', () => {
  it.each(['', '/system'])(
    'resolves system screens and permissions under %s',
    (prefix) => {
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [{ path: prefix || '/', children: systemManifest.routes(t) }],
      });
      const users = router.resolve(`${prefix}/users`);
      expect(users.name).toBe('SystemUsers');
      expect(users.meta.authority).toEqual(['superadmin']);
      expect(users.matched.at(-1)?.props.default).toEqual({ tab: 'users' });
      expect(
        router.resolve(`${prefix}/audit-logs`).matched.at(-1)?.props.default,
      ).toEqual({ tab: 'audit' });
    },
  );

  it.each(['', '/workspaces'])(
    'resolves named workspace navigation under %s',
    (prefix) => {
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [
          { path: prefix || '/', children: workspacesManifest.routes(t) },
        ],
      });
      expect(router.resolve({ name: 'Workspaces' }).path).toBe(prefix || '/');
      expect(
        router.resolve({
          name: 'WorkspaceDetail',
          params: { id: 'workspace-1' },
        }).path,
      ).toBe(`${prefix}/workspace-1`);
    },
  );

  it('provides browser profile and driver screens under @operon/browsers', () => {
    const routes = browsersManifest.routes(t);
    const browsers = routes.find((route) => route.name === 'BrowsersIndex');
    const drivers = routes.find((route) => route.name === 'BrowsersDrivers');
    expect(browsersManifest.defaultPath).toBe('index');
    expect(browsers?.path).toBe('index');
    expect(drivers?.path).toBe('drivers');
    expect(drivers?.component).not.toBe(browsers?.component);
  });

  it('resolves the tasks screen directly without an overview placeholder', () => {
    const routes = tasksManifest.routes(t);
    const indexRoute = routes.find((route) => route.name === 'TasksIndex');
    expect(tasksManifest.defaultPath).toBe('index');
    expect(indexRoute?.path).toBe('index');
  });

  it('resolves the Actions routes (runs, run detail)', () => {
    const routes = actionsManifest.routes(t);
    const runs = routes.find((route) => route.name === 'ActionsRuns');
    const detail = routes.find((route) => route.name === 'ActionsRunDetail');
    expect(actionsManifest.defaultPath).toBe('runs');
    expect(runs?.path).toBe('runs');
    expect(detail?.path).toBe('runs/:runId');
  });

  it('resolves the Secrets route under @operon/secrets', () => {
    const routes = secretsManifest.routes(t);
    const indexRoute = routes.find((route) => route.name === 'SecretsIndex');
    expect(secretsManifest.defaultPath).toBe('index');
    expect(indexRoute?.path).toBe('index');
  });

  it('resolves the Access Tokens route under @operon/access-tokens', () => {
    const routes = accessTokensManifest.routes(t);
    const indexRoute = routes.find(
      (route) => route.name === 'AccessTokensIndex',
    );
    expect(accessTokensManifest.defaultPath).toBe('index');
    expect(indexRoute?.path).toBe('index');
  });
});
