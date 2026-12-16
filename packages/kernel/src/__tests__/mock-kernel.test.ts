import { afterEach, describe, expect, it, vi } from 'vitest';

import { createMockKernel } from '../mock';

describe('createMockKernel workspace hydration', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('hydrates active workspace from /api/v1/system/workspaces using the dev gateway token', async () => {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = String(input);
      if (url === '/__operon/gateway-token') {
        return new Response(JSON.stringify({ token: 'dev-secret-token' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === 'http://127.0.0.1:8765/api/v1/system/workspaces') {
        return new Response(
          JSON.stringify({
            activeWorkspaceId: '6611da75-a0ee-45c8-af70-42d258523a26',
            items: [
              {
                id: '6611da75-a0ee-45c8-af70-42d258523a26',
                name: 'Local Workspace',
                slug: 'local',
                avatarUrl: null,
                isDefault: true,
                status: 'active',
                createdBy: 'local',
                createdAt: '2026-01-01T00:00:00.000Z',
                updatedAt: '2026-01-01T00:00:00.000Z',
              },
              {
                id: 'local-default',
                name: 'local-default',
                slug: 'local-default',
                avatarUrl: null,
                isDefault: false,
                status: 'active',
                createdBy: 'local',
                createdAt: '2026-01-01T00:00:00.000Z',
                updatedAt: '2026-01-01T00:00:00.000Z',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 200 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const kernel = createMockKernel();
    const items = await kernel.workspace.refresh?.();

    expect(items).toHaveLength(2);
    expect(kernel.workspace.activeId).toBe(
      '6611da75-a0ee-45c8-af70-42d258523a26',
    );
    expect(kernel.workspace.activeName).toBe('Local Workspace');
    expect(kernel.auth.workspaceId).toBe(
      '6611da75-a0ee-45c8-af70-42d258523a26',
    );

    const wsCall = fetchMock.mock.calls.find(
      ([url]) =>
        String(url) === 'http://127.0.0.1:8765/api/v1/system/workspaces',
    );
    expect(wsCall).toBeDefined();
    const headers = new Headers((wsCall?.[1] as RequestInit)?.headers);
    expect(headers.get('Authorization')).toBe('Bearer dev-secret-token');

    kernel.workspace.switchWorkspace?.('local-default');
    expect(kernel.workspace.activeId).toBe('local-default');
    expect(kernel.workspace.activeSlug).toBe('local-default');
  });
});
