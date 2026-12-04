import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LOCAL_DEFAULT_WORKSPACE_ID, useWorkspaceStore } from '../workspace';

const mockWorkspacesState = vi.hoisted(() => ({
  list: [
    {
      avatar_url: null,
      created_at: '2026-01-01T00:00:00Z',
      created_by: 'local',
      id: 'local-default',
      metadata: { plan: 'local' },
      name: 'Local Workspace',
      slug: 'local',
      status: 'active' as const,
      updated_at: '2026-01-01T00:00:00Z',
    },
  ],
}));

vi.mock('@operon-core/shadcn-ui', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

vi.mock('#/locales', () => ({
  $t: (key: string, params?: any) => `${key}:${JSON.stringify(params || {})}`,
}));

vi.mock('#/utils/bugsink', () => ({
  captureError: vi.fn(),
  setBugsinkTag: vi.fn(),
}));

vi.mock('#/api/core/workspace', () => ({
  LOCAL_DEFAULT_WORKSPACE_ID: 'local-default',
  createWorkspace: vi.fn(async (data: any) => ({
    avatar_url: null,
    created_at: new Date().toISOString(),
    created_by: 'local',
    id: `local-${data.slug}`,
    metadata: { plan: data.plan || 'local' },
    name: data.name,
    slug: data.slug,
    status: 'active',
    updated_at: new Date().toISOString(),
  })),
  deleteWorkspace: vi.fn(async () => {}),
  getActiveWorkspaceId: vi.fn().mockReturnValue('local-default'),
  listWorkspaces: vi.fn(async () => [...mockWorkspacesState.list]),
  setActiveWorkspaceId: vi.fn(),
  updateWorkspace: vi.fn(async (id: string, data: any, existing: any) => ({
    ...existing,
    ...data,
    id,
    updated_at: new Date().toISOString(),
  })),
}));

describe('useWorkspaceStore Pinia store offline-first suite', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('initializes with activeWorkspaceId from storage', () => {
    const store = useWorkspaceStore();
    expect(store.activeWorkspaceId).toBe(LOCAL_DEFAULT_WORKSPACE_ID);
    expect(store.workspaces).toEqual([]);
    expect(store.activeWorkspace).toBeNull();
  });

  it('fetchWorkspaces populates store from WorkspaceBackend and resolves activeWorkspace', async () => {
    const store = useWorkspaceStore();
    const result = await store.fetchWorkspaces();

    expect(result).toHaveLength(1);
    expect(store.workspaces[0]?.id).toBe(LOCAL_DEFAULT_WORKSPACE_ID);
    expect(store.activeWorkspace?.name).toBe('Local Workspace');
  });

  it('setWorkspace updates active workspace and dispatches custom event', () => {
    const store = useWorkspaceStore();
    store.workspaces = [
      {
        avatar_url: null,
        created_at: '',
        created_by: 'local',
        id: 'local-default',
        name: 'Workspace One',
        slug: 't1',
        status: 'active',
        updated_at: '',
      },
      {
        avatar_url: null,
        created_at: '',
        created_by: 'local',
        id: 'local-two',
        name: 'Workspace Two',
        slug: 't2',
        status: 'active',
        updated_at: '',
      },
    ];

    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');
    store.setWorkspace('local-two', true);

    expect(store.activeWorkspaceId).toBe('local-two');
    expect(store.activeWorkspace?.name).toBe('Workspace Two');
    expect(dispatchSpy).toHaveBeenCalled();
  });

  it('supports local workspace create, update, delete, and protects local-default', async () => {
    const store = useWorkspaceStore();
    await store.fetchWorkspaces();

    const created = await store.createWorkspace({
      name: 'QA Lab',
      slug: 'qa-lab',
    });
    expect(created.slug).toBe('qa-lab');
    expect(store.activeWorkspaceId).toBe(created.id);

    await expect(
      store.createWorkspace({ name: 'Duplicate', slug: 'qa-lab' }),
    ).rejects.toThrow('page.workspace.duplicate_slug');

    const renamed = await store.updateWorkspace(created.id, {
      name: 'QA Studio',
    });
    expect(renamed.name).toBe('QA Studio');

    await expect(store.deleteWorkspace('local-default')).rejects.toThrow(
      'page.workspace.cannot_delete_default',
    );

    await store.deleteWorkspace(created.id);
    expect(store.activeWorkspaceId).toBe('local-default');
  });

  it('blocks workspace deletion when daemon reports running browsers and cascades offline cleanup', async () => {
    const store = useWorkspaceStore();
    await store.fetchWorkspaces();
    const created = await store.createWorkspace({
      name: 'Temp Workspace',
      slug: 'temp-workspace',
    });

    const fetchMock = vi.spyOn(globalThis, 'fetch');
    fetchMock.mockResolvedValueOnce({
      json: async () => [{ id: 'prf_running', isOnline: true }],
      ok: true,
    } as Response);

    await expect(store.deleteWorkspace(created.id)).rejects.toThrow(
      'page.workspace.running_browsers_block',
    );

    fetchMock.mockResolvedValueOnce({
      json: async () => [{ id: 'prf_offline', isOnline: false }],
      ok: true,
    } as Response);
    fetchMock.mockResolvedValueOnce({ ok: true } as Response);

    await store.deleteWorkspace(created.id);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:8765/api/v1/browsers/batch/delete',
      expect.objectContaining({
        body: JSON.stringify({ force: false, ids: ['prf_offline'] }),
        method: 'POST',
      }),
    );
    fetchMock.mockRestore();
  });
});
