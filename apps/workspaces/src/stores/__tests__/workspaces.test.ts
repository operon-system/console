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
      activeId: 'local-default',
      isLoading: false,
      items: [
        {
          avatarUrl: null,
          createdAt: '2026-01-01T00:00:00Z',
          createdBy: 'local',
          id: 'local-default',
          name: 'Local Default',
          plan: 'local',
          slug: 'local-default',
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
      plan: 'pro',
      slug: 'alpha-team',
    });
    expect(store.workspaces.map((w) => w.id)).toContain(created.id);

    const updated = await store.updateWorkspace(created.id, {
      name: 'Alpha Renamed',
    });
    expect(updated.name).toBe('Alpha Renamed');
    expect(
      store.workspaces.find((w) => w.id === created.id)?.name,
    ).toBe('Alpha Renamed');

    const editedDefault = await store.updateWorkspace('local-default', {
      name: 'Default Renamed',
    });
    expect(editedDefault.name).toBe('Default Renamed');

    await store.deleteWorkspace(created.id);
    expect(store.workspaces.map((w) => w.id)).not.toContain(created.id);
  });

  it('delegates CRUD to kernel.workspace mutators when available', async () => {
    const createWorkspace = vi.fn(async (input) => ({
      ...input,
      avatarUrl: null,
      createdAt: '2026-01-01T00:00:00Z',
      createdBy: 'user-1',
      id: 'ws-cloud',
      status: 'active',
      updatedAt: '2026-01-01T00:00:00Z',
    }));
    const updateWorkspace = vi.fn(async () => ({}));
    const deleteWorkspace = vi.fn(async () => {});

    mockKernelWorkspace.createWorkspace = createWorkspace;
    mockKernelWorkspace.updateWorkspace = updateWorkspace;
    mockKernelWorkspace.deleteWorkspace = deleteWorkspace;

    const store = useWorkspacesStore();
    await store.createWorkspace({ name: 'Cloud', plan: 'pro', slug: 'cloud' });
    await store.updateWorkspace('ws-cloud', { name: 'Cloud 2' });
    await store.deleteWorkspace('ws-cloud');

    expect(createWorkspace).toHaveBeenCalledOnce();
    expect(updateWorkspace).toHaveBeenCalledWith('ws-cloud', {
      name: 'Cloud 2',
    });
    expect(deleteWorkspace).toHaveBeenCalledWith('ws-cloud');
  });
});
