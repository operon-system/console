import type { Page } from '@playwright/test';

export interface MockBrowserProfile {
  extensions: string[];
  fingerprintConfig: {
    deviceMemoryGb: number;
    devicePixelRatio: number;
    hardwareConcurrency: number;
    lang: string;
    noiseLevel: string;
    osPlatform: string;
    osVersion: string;
    screenHeight: number;
    screenWidth: number;
    seed: number;
    webrtcMode: string;
  };
  groupName: string;
  id: string;
  isDefault: boolean;
  isOnline: boolean;
  name: string;
  proxy: null | string;
  source: 'cloud' | 'local';
  startupFlags: string[];
  tags: string[];
  timezone: null | string;
  userAgent: null | string;
  workspaceId: string;
}

export interface MockTaskRecord {
  assignee: string;
  browserId: null | string;
  browserName: null | string;
  favorite: boolean;
  id: string;
  label: string;
  priority: string;
  progress: number;
  status: string;
  title: string;
  updatedAt: string;
  workspaceId: string;
}

export interface DaemonMockOptions {
  initialBrowsers?: MockBrowserProfile[];
  initialTasks?: MockTaskRecord[];
  mode?: 'offline' | 'online';
}

export const DEFAULT_MOCK_BROWSER: MockBrowserProfile = {
  extensions: [],
  fingerprintConfig: {
    deviceMemoryGb: 16,
    devicePixelRatio: 1,
    hardwareConcurrency: 8,
    lang: 'en-US',
    noiseLevel: 'medium',
    osPlatform: 'windows',
    osVersion: '11',
    screenHeight: 1080,
    screenWidth: 1920,
    seed: 104_821,
    webrtcMode: 'proxy_shielded',
  },
  groupName: 'social',
  id: 'prf_seed_alpha_01',
  isDefault: true,
  isOnline: false,
  name: 'Alpha Browser',
  proxy: null,
  source: 'local',
  startupFlags: [],
  tags: ['e2e'],
  timezone: 'Asia/Ho_Chi_Minh',
  userAgent: null,
  workspaceId: 'local-default',
};

export const DEFAULT_MOCK_TASK: MockTaskRecord = {
  assignee: 'linh',
  browserId: 'prf_seed_alpha_01',
  browserName: 'Alpha Browser',
  favorite: false,
  id: 'TASK-E2E-1',
  label: 'feature',
  priority: 'medium',
  progress: 0,
  status: 'todo',
  title: 'Verify baseline browser run',
  updatedAt: 'just now',
  workspaceId: 'local-default',
};

/**
 * Intercepts loopback daemon calls (`127.0.0.1:8765`) for fast, deterministic E2E tests
 * without touching the developer's local SQLite database.
 */
export async function mockDaemon(page: Page, options: DaemonMockOptions = {}) {
  const mode = options.mode ?? 'online';
  const browsers: MockBrowserProfile[] = structuredClone(
    options.initialBrowsers ?? [DEFAULT_MOCK_BROWSER],
  );
  const tasks: MockTaskRecord[] = structuredClone(
    options.initialTasks ?? [DEFAULT_MOCK_TASK],
  );
  let seq = 100;

  await page.route('http://127.0.0.1:8765/**', async (route) => {
    if (mode === 'offline') {
      await route.abort('connectionrefused');
      return;
    }

    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());
    const pathname = url.pathname;

    const json = (body: unknown, status = 200) =>
      route.fulfill({
        body: JSON.stringify(body),
        contentType: 'application/json',
        status,
      });

    if (pathname === '/api/v1/health') {
      return json({ service: 'daemon', status: 'ok', version: '1.2.4' });
    }

    if (pathname === '/api/v1/events') {
      return route.fulfill({
        body: 'retry: 60000\n: ok\n\n',
        contentType: 'text/event-stream',
        status: 200,
      });
    }

    if (pathname === '/api/v1/system/workspaces') {
      return json({
        activeWorkspaceId: 'local-default',
        workspaces: [
          {
            id: 'local-default',
            name: 'Local Workspace',
            plan: 'local',
            slug: 'local-default',
            status: 'active',
          },
        ],
      });
    }

    if (pathname === '/api/v1/system/workspaces/switch') {
      return json({ success: true });
    }

    if (pathname === '/api/v1/system/ci-logs') {
      return json({
        cache: {},
        files: [],
        logsDir: null,
        runnerAvailable: true,
        runningSuites: [],
      });
    }

    if (pathname === '/api/v1/browsers/drivers') {
      return json({
        activeVersion: '148.0.7778.215',
        drivers: [],
        releases: [],
      });
    }

    if (pathname === '/api/v1/browsers/presets' && method === 'GET') {
      return json([]);
    }

    if (pathname === '/api/v1/browsers/trash' && method === 'GET') {
      return json([]);
    }

    if (pathname.startsWith('/api/v1/proxies')) {
      return json([]);
    }

    if (pathname === '/api/v1/browsers' && method === 'GET') {
      return json(browsers);
    }

    if (pathname === '/api/v1/browsers' && method === 'POST') {
      const payload = request.postDataJSON() as Partial<MockBrowserProfile>;
      seq += 1;
      const created: MockBrowserProfile = {
        ...DEFAULT_MOCK_BROWSER,
        extensions: payload.extensions ?? [],
        groupName: payload.groupName ?? 'default',
        id: payload.id || `prf_e2e_${seq}`,
        isDefault: false,
        isOnline: false,
        name: payload.name || `Browser ${seq}`,
        proxy: payload.proxy ?? null,
        tags: payload.tags ?? [],
        timezone: payload.timezone ?? null,
        userAgent: payload.userAgent ?? null,
        workspaceId: payload.workspaceId ?? 'local-default',
      };
      browsers.push(created);
      return json(created);
    }

    if (pathname.startsWith('/api/v1/browsers/') && method === 'PATCH') {
      const id = decodeURIComponent(pathname.slice('/api/v1/browsers/'.length));
      const idx = browsers.findIndex((b) => b.id === id);
      const existing = browsers[idx];
      if (!existing) return json({ message: 'Not found' }, 404);
      const patch = request.postDataJSON() as Partial<MockBrowserProfile>;
      browsers[idx] = { ...existing, ...patch };
      return json(browsers[idx]);
    }

    if (pathname.startsWith('/api/v1/browsers/') && method === 'DELETE') {
      const id = decodeURIComponent(pathname.slice('/api/v1/browsers/'.length));
      const idx = browsers.findIndex((b) => b.id === id);
      if (idx === -1) return json({ message: 'Not found' }, 404);
      browsers.splice(idx, 1);
      for (const t of tasks) {
        if (t.browserId === id) {
          t.browserId = null;
          t.browserName = null;
        }
      }
      return json({ id, success: true });
    }

    if (pathname === '/api/v1/tasks' && method === 'GET') {
      return json(tasks);
    }

    if (pathname === '/api/v1/tasks' && method === 'POST') {
      const payload = request.postDataJSON() as Partial<MockTaskRecord>;
      seq += 1;
      const linkedBrowser = payload.browserId
        ? browsers.find((b) => b.id === payload.browserId)
        : undefined;
      if (payload.browserId && !linkedBrowser) {
        return json({ message: 'Browser profile not found' }, 404);
      }
      const created: MockTaskRecord = {
        ...DEFAULT_MOCK_TASK,
        assignee: payload.assignee ?? 'linh',
        browserId: linkedBrowser?.id ?? null,
        browserName: linkedBrowser?.name ?? null,
        favorite: Boolean(payload.favorite),
        id: payload.id || `TASK-${seq}`,
        label: payload.label ?? 'feature',
        priority: payload.priority ?? 'medium',
        progress: payload.progress ?? 0,
        status: payload.status ?? 'todo',
        title: payload.title || `Task ${seq}`,
        updatedAt: 'just now',
        workspaceId: payload.workspaceId ?? 'local-default',
      };
      tasks.push(created);
      return json(created);
    }

    if (pathname === '/api/v1/tasks/batch/delete' && method === 'POST') {
      const payload = request.postDataJSON() as { ids?: string[] };
      const idSet = new Set(payload.ids);
      const before = tasks.length;
      for (let i = tasks.length - 1; i >= 0; i -= 1) {
        const task = tasks[i];
        if (task && idSet.has(task.id)) {
          tasks.splice(i, 1);
        }
      }
      return json({ count: before - tasks.length });
    }

    if (pathname.startsWith('/api/v1/tasks/') && method === 'PATCH') {
      const id = decodeURIComponent(pathname.slice('/api/v1/tasks/'.length));
      const idx = tasks.findIndex((t) => t.id === id);
      const existing = tasks[idx];
      if (!existing) return json({ message: 'Not found' }, 404);
      const patch = request.postDataJSON() as Partial<MockTaskRecord>;
      tasks[idx] = { ...existing, ...patch };
      return json(tasks[idx]);
    }

    if (pathname.startsWith('/api/v1/tasks/') && method === 'DELETE') {
      const id = decodeURIComponent(pathname.slice('/api/v1/tasks/'.length));
      const idx = tasks.findIndex((t) => t.id === id);
      if (idx === -1) return json({ message: 'Not found' }, 404);
      tasks.splice(idx, 1);
      return json({ count: 1, id, success: true });
    }

    return json({ message: `Unmocked endpoint: ${method} ${pathname}` }, 404);
  });

  return { browsers, tasks };
}
