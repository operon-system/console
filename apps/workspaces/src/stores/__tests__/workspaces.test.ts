import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useWorkspacesStore } from '../workspaces';

let mockKernelWorkspace: Record<string, any> = {};

vi.mock('@operon/kernel', () => ({
  useKernel: () => ({
    workspace: mockKernelWorkspace,
  }),
}));

describe('useWorkspacesStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mockKernelWorkspace = {
      activeId: '00000000-0000-4000-8000-000000000001',
      isLoading: false,
      items: [
        {
          avatarUrl: null,
          createdAt: '2026-01-01T00:00:00Z',
          createdBy: 'local',
          id: '00000000-0000-4000-8000-000000000001',
          isDefault: true,
          name: 'Local Workspace',
          slug: 'local',
          status: 'active',
          updatedAt: '2026-01-01T00:00:00Z',
        },
      ],
    };
  });

  it('supports create, update, and delete in standalone mode without mutator shadowing', async () => {
    const store = useWorkspacesStore();
    expect(store.workspaces).toHaveLength(1);

    const created = await store.createWorkspace({
      name: 'Alpha Team',
      slug: 'alpha-team',
    });
    expect(store.workspaces.map((w) => w.id)).toContain(created.id);

    const updated = await store.updateWorkspace(created.id, {
      name: 'Alpha Renamed',
    });
    expect(updated.name).toBe('Alpha Renamed');
    expect(store.workspaces.find((w) => w.id === created.id)?.name).toBe(
      'Alpha Renamed',
    );

    await expect(
      store.updateWorkspace('00000000-0000-4000-8000-000000000001', {
        name: 'Default Renamed',
      }),
    ).rejects.toThrow('Default workspace is locked');

    await expect(
      store.deleteWorkspace('00000000-0000-4000-8000-000000000001'),
    ).rejects.toThrow('Default workspace is locked');

    await store.deleteWorkspace(created.id);
    expect(store.workspaces.map((w) => w.id)).not.toContain(created.id);
  });

  it('delegates CRUD to kernel.workspace mutators when available', async () => {
    const createWorkspace = vi.fn(async (input) => ({
      ...input,
      avatarUrl: null,
      createdAt: '2026-01-01T00:00:00Z',
      createdBy: 'user-1',
      id: 'ws-team',
      status: 'active',
      updatedAt: '2026-01-01T00:00:00Z',
    }));
    const updateWorkspace = vi.fn(async () => ({}));
    const deleteWorkspace = vi.fn(async () => {});

    mockKernelWorkspace.createWorkspace = createWorkspace;
    mockKernelWorkspace.updateWorkspace = updateWorkspace;
    mockKernelWorkspace.deleteWorkspace = deleteWorkspace;

    const store = useWorkspacesStore();
    await store.createWorkspace({ name: 'Team', slug: 'team' });
    await store.updateWorkspace('ws-team', { name: 'Team 2' });
    await store.deleteWorkspace('ws-team');

    expect(createWorkspace).toHaveBeenCalledOnce();
    expect(updateWorkspace).toHaveBeenCalledWith('ws-team', {
      name: 'Team 2',
    });
    expect(deleteWorkspace).toHaveBeenCalledWith('ws-team');
  });
});
