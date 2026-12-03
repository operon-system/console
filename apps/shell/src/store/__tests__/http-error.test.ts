import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createHostKernel } from '../../kernel/host-kernel';
import { useHttpErrorStore } from '../http-error';

describe('useHttpErrorStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('normalizes whitespace to one line and clears on demand', () => {
    const store = useHttpErrorStore();
    expect(store.message).toBeNull();

    store.setError('  Local daemon\n  responded with HTTP 401  ');
    expect(store.message).toBe('Local daemon responded with HTTP 401');

    store.clearError();
    expect(store.message).toBeNull();
  });

  it('ignores blank error strings', () => {
    const store = useHttpErrorStore();
    store.setError('   \n  ');
    expect(store.message).toBeNull();
  });
});

vi.mock('#/api', () => ({
  getActiveWorkspaceId: vi.fn(() => 'local-default'),
  hasCloudAuth: vi.fn(() => false),
  supabaseRequest: vi.fn(),
}));

vi.mock('#/kernel/daemon-token', () => ({
  getCachedDaemonToken: vi.fn(() => undefined),
  getDaemonToken: vi.fn(async () => 'test-token'),
  refreshDaemonToken: vi.fn(async () => undefined),
}));

vi.mock('#/store/notification', () => ({
  useNotificationStore: () => ({ add: vi.fn() }),
}));

vi.mock('#/store/workspace', () => ({
  useWorkspaceStore: () => ({ activeWorkspaceId: 'local-default' }),
}));

vi.mock('@operon/stores', () => ({
  useAccessStore: () => ({ accessToken: null }),
  useUserStore: () => ({ userInfo: null }),
}));

describe('localDaemonFetch error store integration', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.restoreAllMocks();
  });

  it('records HTTP 401 and clears after a subsequent 200 OK', async () => {
    const kernel = createHostKernel();
    const store = useHttpErrorStore();

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: 'Unauthorized: valid local daemon token required' }),
          { status: 401, headers: { 'content-type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(kernel.api.localDaemonFetch('/api/v1/tasks')).rejects.toThrow(
      'Unauthorized: valid local daemon token required',
    );
    expect(store.message).toBe('Unauthorized: valid local daemon token required');

    const ok = await kernel.api.localDaemonFetch<{ ok: boolean }>('/api/v1/tasks');
    expect(ok).toEqual({ ok: true });
    expect(store.message).toBeNull();
  });

  it('records network fetch failure message', async () => {
    const kernel = createHostKernel();
    const store = useHttpErrorStore();

    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('Failed to fetch')));

    await expect(kernel.api.localDaemonFetch('/api/v1/tasks')).rejects.toThrow(
      'Failed to fetch',
    );
    expect(store.message).toBe('Failed to fetch');
  });
});
