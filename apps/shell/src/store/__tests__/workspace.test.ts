import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useWorkspaceStore } from '../workspace';

const { DEFAULT_UUID, mockWorkspacesState } = vi.hoisted(() => {
  const defaultUuid = '00000000-0000-4000-8000-000000000001';
  return {
    DEFAULT_UUID: defaultUuid,
    mockWorkspacesState: {
      list: [
        {
          avatar_url: null,
          created_at: '2026-01-01T00:00:00Z',
          created_by: 'local',
          id: defaultUuid,
          is_default: true,
          name: 'Local Workspace',
          slug: 'local',
          status: 'active' as const,
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
    },
  };
});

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
  createWorkspace: vi.fn(async (data: any) => ({
    avatar_url: null,
    created_at: new Date().toISOString(),
    created_by: 'local',
    id: `11111111-1111-4111-8111-${String(data.slug).slice(0, 12).padEnd(12, '0')}`,
    is_default: false,
    name: data.name,
    slug: data.slug,
    status: 'active',
    updated_at: new Date().toISOString(),
  })),
  deleteWorkspace: vi.fn(async () => ({
    activeWorkspaceId: DEFAULT_UUID,
    deletedBrowsers: [],
    deletedId: 'temp',
    success: true,
  })),
  getActiveWorkspaceId: vi.fn().mockReturnValue(DEFAULT_UUID),
  listWorkspaces: vi.fn(async () => [...mockWorkspacesState.list]),
  setActiveWorkspaceId: vi.fn(),
  switchLocalWorkspace: vi.fn(async () => null),
  syncWorkspacesWithGateway: vi.fn(async () => ({
    activeWorkspaceId: DEFAULT_UUID,
    items: [...mockWorkspacesState.list],
    unreachable: false,
  })),
  updateWorkspace: vi.fn(async (id: string, data: any, existing: any) => ({
    ...existing,
    ...data,
    id,
    updated_at: new Date().toISOString(),
  })),
}));

describe('useWorkspaceStore Pinia store local-first suite', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('initializes with activeWorkspaceId from storage', () => {
    const store = useWorkspaceStore();
    expect(store.activeWorkspaceId).toBe(DEFAULT_UUID);
    expect(store.workspaces).toEqual([]);
    expect(store.activeWorkspace).toBeNull();
  });

  it('fetchWorkspaces populates store from WorkspaceBackend and clears activeId when gateway is unreachable', async () => {
    const store = useWorkspaceStore();
    const result = await store.fetchWorkspaces();

    expect(result).toHaveLength(1);
    expect(store.workspaces[0]?.id).toBe(DEFAULT_UUID);
    expect(store.workspaces[0]?.is_default).toBe(true);
    expect(store.activeWorkspace?.name).toBe('Local Workspace');

    const workspaceApi = await import('#/api/core/workspace');
    vi.mocked(workspaceApi.syncWorkspacesWithGateway).mockResolvedValueOnce({
      activeWorkspaceId: '',
      items: [],
      unreachable: true,
    });
    await store.fetchWorkspaces(true);
    expect(store.isUnreachableFallback).toBe(true);
    expect(store.workspaces).toEqual([]);
    expect(store.activeWorkspaceId).toBe('');
  });

  it('setWorkspace updates active workspace and dispatches custom event', () => {
    const store = useWorkspaceStore();
    store.workspaces = [
      {
        avatar_url: null,
        created_at: '',
        created_by: 'local',
        id: DEFAULT_UUID,
        is_default: true,
        name: 'Local Workspace',
        slug: 'local',
        status: 'active',
        updated_at: '',
      },
      {
        avatar_url: null,
        created_at: '',
        created_by: 'local',
        id: '22222222-2222-4222-8222-222222222222',
        is_default: false,
        name: 'Workspace Two',
        slug: 't2',
        status: 'active',
        updated_at: '',
      },
    ];

    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');
    store.setWorkspace('22222222-2222-4222-8222-222222222222', true);

    expect(store.activeWorkspaceId).toBe(
      '22222222-2222-4222-8222-222222222222',
    );
    expect(store.activeWorkspace?.name).toBe('Workspace Two');
    expect(dispatchSpy).toHaveBeenCalled();
  });

  it('supports local workspace CRUD and hard-locks the is_default workspace', async () => {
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

    await expect(
      store.updateWorkspace(DEFAULT_UUID, { name: 'Hacked Name' }),
    ).rejects.toThrow('page.workspace.cannot_edit_default');

    await expect(store.deleteWorkspace(DEFAULT_UUID)).rejects.toThrow(
      'page.workspace.cannot_delete_default',
    );

    await store.deleteWorkspace(created.id);
    expect(store.activeWorkspaceId).toBe(DEFAULT_UUID);
  });

  it('propagates gateway conflict when deleting workspace with running browsers and handles remote SSE switch', async () => {
    const store = useWorkspaceStore();
    await store.fetchWorkspaces();
    const created = await store.createWorkspace({
      name: 'Temp Workspace',
      slug: 'temp-workspace',
    });

    const workspaceApi = await import('#/api/core/workspace');
    vi.mocked(workspaceApi.deleteWorkspace).mockRejectedValueOnce(
      new Error(
        'Stop 1 running browser session(s) before deleting this workspace',
      ),
    );

    await expect(store.deleteWorkspace(created.id)).rejects.toThrow(
      'Stop 1 running browser session(s) before deleting this workspace',
    );

    vi.mocked(workspaceApi.deleteWorkspace).mockResolvedValueOnce({
      activeWorkspaceId: DEFAULT_UUID,
      deletedBrowsers: ['prf_offline'],
      deletedId: created.id,
      success: true,
    });

    await store.deleteWorkspace(created.id);
    expect(store.activeWorkspaceId).toBe(DEFAULT_UUID);
    expect(store.workspaces.some((w) => w.id === created.id)).toBe(false);

    vi.mocked(workspaceApi.switchLocalWorkspace).mockClear();
    store.workspaces.push({
      avatar_url: null,
      created_at: '',
      created_by: 'local',
      id: '33333333-3333-4333-8333-333333333333',
      is_default: false,
      name: 'Gateway Workspace',
      slug: 'remote',
      status: 'active',
      updated_at: '',
    });
    await store.applyGatewayWorkspaceSwitch(
      '33333333-3333-4333-8333-333333333333',
    );
    expect(store.activeWorkspaceId).toBe(
      '33333333-3333-4333-8333-333333333333',
    );
    expect(workspaceApi.switchLocalWorkspace).not.toHaveBeenCalled();
  });
});
