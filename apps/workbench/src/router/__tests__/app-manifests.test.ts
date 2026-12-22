import { createMemoryHistory, createRouter } from 'vue-router';

import { accessTokensManifest } from '@operon/access-tokens';
import { accountManifest } from '@operon/account';
import { actionsManifest } from '@operon/actions';
import { browsersManifest } from '@operon/browsers';
import { quizManifest } from '@operon/quiz';
import { secretsManifest } from '@operon/secrets';
import { systemManifest } from '@operon/system';
import { tasksManifest } from '@operon/tasks';
import { workspacesManifest } from '@operon/workspaces';

import { describe, expect, it } from 'vitest';

const t = (key: string) => key;

describe('business application route integration', () => {
  it.each(['', '/system'])(
    'resolves local system overview under %s',
    (prefix) => {
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [{ path: prefix || '/', children: systemManifest.routes(t) }],
      });
      const overview = router.resolve(`${prefix}/overview`);
      expect(overview.name).toBe('SystemOverview');
      expect(overview.meta.authority).toEqual(['superadmin', 'local_operator']);
      expect(systemManifest.routes(t)).toHaveLength(1);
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

  it('resolves the Quiz routes under @operon/quiz', () => {
    const routes = quizManifest.routes(t);
    const indexRoute = routes.find((route) => route.name === 'QuizIndex');
    const playRoute = routes.find((route) => route.name === 'QuizPlay');
    const resultsRoute = routes.find((route) => route.name === 'QuizResults');
    expect(quizManifest.defaultPath).toBe('index');
    expect(indexRoute?.path).toBe('index');
    expect(playRoute?.path).toBe('play/:id');
    expect(resultsRoute?.path).toBe('results/:id');
  });

  it('resolves the Account route under @operon/account', () => {
    const routes = accountManifest.routes(t);
    const indexRoute = routes.find((route) => route.name === 'AccountIndex');
    expect(accountManifest.defaultPath).toBe('index');
    expect(indexRoute?.path).toBe('index');
  });
});
