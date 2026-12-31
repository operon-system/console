import { createApp, h, nextTick } from 'vue';

import { setupOperonVxeTable } from '@operon/common-ui';

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import SecretDeleteDialog from '../components/secret-delete-dialog.vue';
import SecretFormSheet from '../components/secret-form-sheet.vue';
import { useSecretsStore } from '../stores/secrets';
import SecretsIndexView from '../views/index.vue';

const mockFetch = vi.fn();
const mockNotify = vi.fn();
const mockPushNotification = vi.fn();

vi.mock('@operon/kernel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@operon/kernel')>();
  return {
    ...actual,
    useKernel: () => ({
      api: { gatewayPort: 8765, localGatewayFetch: mockFetch },
      events: { navigate: vi.fn(), notify: mockNotify },
      notifications: { push: mockPushNotification },
    }),
  };
});

function createDeferredFetch() {
  const stored = new Map<string, string>([
    ['API_TOKEN', 'secret-val'],
    ['DB_PASS', 'db-val'],
  ]);

  mockFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    const method = (init?.method ?? 'GET').toUpperCase();
    if (path === '/api/v1/secrets' && method === 'GET') {
      return {
        local_count: stored.size,
        store_path: 'C:/Users/demo/.operon/system/secrets.json',
      };
    }
    if (path === '/api/v1/secrets/credentials' && method === 'GET') {
      return {
        local: [...stored.keys()].map((name) => ({ name })),
      };
    }
    if (path === '/api/v1/secrets/credentials' && method === 'POST') {
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        name: string;
        value: string;
      };
      stored.set(body.name, body.value);
      return {
        affected: 1,
        message: `Credential '${body.name}' stored locally (encrypted).`,
        ok: true,
      };
    }
    if (
      path.startsWith('/api/v1/secrets/credentials/') &&
      method === 'DELETE'
    ) {
      const name = decodeURIComponent(
        path.replace('/api/v1/secrets/credentials/', ''),
      );
      const existed = stored.delete(name);
      return {
        affected: existed ? 1 : 0,
        message: existed
          ? `Credential '${name}' removed.`
          : `Credential '${name}' not found.`,
        ok: existed,
      };
    }
    throw new Error(`Unexpected request: ${method} ${path}`);
  });
}

describe('@operon/secrets store and vxe-table view', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setActivePinia(createPinia());
    createDeferredFetch();
  });

  it('calls the 4 OpenAPI endpoints cleanly through useSecretsStore', async () => {
    const store = useSecretsStore();
    await store.fetchAll();

    expect(store.count).toBe(2);
    expect(store.storePath).toBe('C:/Users/demo/.operon/system/secrets.json');
    expect(store.items.map((item) => item.name)).toEqual([
      'API_TOKEN',
      'DB_PASS',
    ]);

    await store.saveSecret({ name: '  NEW_KEY  ', value: 'p@ss' });
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v1/secrets/credentials',
      expect.objectContaining({
        body: JSON.stringify({ name: 'NEW_KEY', value: 'p@ss' }),
        method: 'POST',
      }),
    );
    expect(store.count).toBe(3);

    await store.deleteSecret('DB_PASS');
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v1/secrets/credentials/DB_PASS',
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(store.count).toBe(2);
    expect(store.items.map((item) => item.name)).toEqual([
      'API_TOKEN',
      'NEW_KEY',
    ]);
  });

  it('rejects empty secret names before sending HTTP writes', async () => {
    const store = useSecretsStore();
    await expect(
      store.saveSecret({ name: '   ', value: 'abc' }),
    ).rejects.toThrow('Secret name must not be empty');
    expect(mockFetch).not.toHaveBeenCalledWith(
      '/api/v1/secrets/credentials',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('mounts OperonVxeGrid, store metrics, toolbar, and masked credential rows', async () => {
    const errors: unknown[] = [];
    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({ render: () => h(SecretsIndexView) });
    setupOperonVxeTable(app);
    app.use(createPinia());
    app.config.errorHandler = (err) => errors.push(err);
    app.mount(host);

    await Promise.resolve();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();

    expect(errors).toEqual([]);
    expect(host.textContent).toContain('secrets.metric_count');
    expect(host.textContent).toContain(
      'C:/Users/demo/.operon/system/secrets.json',
    );
    expect(host.querySelector('tbody')?.querySelectorAll('tr').length).toBe(2);
    expect(host.textContent).toContain('API_TOKEN');
    expect(host.textContent).toContain('DB_PASS');
    expect(host.textContent).toContain('••••••••');
    expect(host.textContent).not.toContain('secret-val');
    expect(host.textContent).not.toContain('db-val');

    app.unmount();
    host.remove();
  });

  it('routes gateway request failure to notification bell with empty-state retry', async () => {
    mockFetch.mockRejectedValueOnce(new Error('Gateway unreachable'));
    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({ render: () => h(SecretsIndexView) });
    setupOperonVxeTable(app);
    app.use(createPinia());
    app.mount(host);

    await Promise.resolve();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();

    expect(host.querySelector('[data-slot="alert"]')).toBeNull();
    expect(mockPushNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        channels: ['in-app', 'toast'],
        id: 'secrets-load-error',
        link: '/secrets',
        severity: 'error',
        title: 'Gateway unreachable',
      }),
    );
    expect(host.textContent).toContain('common.refresh');

    app.unmount();
    host.remove();
  });

  it('creates/updates secrets via SecretFormSheet with locked name on edit and deletes via SecretDeleteDialog', async () => {
    const savedEvents: Array<[string, string]> = [];
    const deletedEvents: Array<[string, string]> = [];

    const host = document.createElement('div');
    document.body.append(host);

    const formApp = createApp({
      render: () =>
        h(SecretFormSheet, {
          open: true,
          targetName: 'API_TOKEN',
          onSaved: (name: string, msg: string) => savedEvents.push([name, msg]),
        }),
    });
    formApp.use(createPinia());
    formApp.mount(host);
    await nextTick();

    const nameInput = document.querySelector(
      '#secret-name-input',
    ) as HTMLInputElement | null;
    const valueInput = document.querySelector(
      '#secret-value-input',
    ) as HTMLInputElement | null;
    expect(nameInput).not.toBeNull();
    if (!valueInput) throw new Error('missing #secret-value-input');
    expect(nameInput?.disabled).toBe(true);
    expect(nameInput?.readOnly).toBe(true);
    expect(nameInput?.value).toBe('API_TOKEN');
    expect(valueInput.type).toBe('password');

    valueInput.value = 'rotated-token';
    valueInput.dispatchEvent(new Event('input'));
    await nextTick();

    const form = nameInput?.closest('form');
    form?.dispatchEvent(new Event('submit', { cancelable: true }));
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v1/secrets/credentials',
      expect.objectContaining({
        body: JSON.stringify({ name: 'API_TOKEN', value: 'rotated-token' }),
        method: 'POST',
      }),
    );
    expect(savedEvents.length).toBe(1);
    formApp.unmount();
    host.remove();

    const deleteHost = document.createElement('div');
    document.body.append(deleteHost);
    const deleteApp = createApp({
      render: () =>
        h(SecretDeleteDialog, {
          open: true,
          targetName: 'API_TOKEN',
          onDeleted: (name: string, msg: string) =>
            deletedEvents.push([name, msg]),
        }),
    });
    deleteApp.use(createPinia());
    deleteApp.mount(deleteHost);
    await nextTick();

    const deleteButtons = [...document.querySelectorAll('button')];
    const confirmBtn = deleteButtons.find((btn) =>
      btn.textContent?.includes('common.delete'),
    );
    expect(confirmBtn).toBeDefined();
    confirmBtn?.click();
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v1/secrets/credentials/API_TOKEN',
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(deletedEvents.length).toBe(1);
    deleteApp.unmount();
    deleteHost.remove();
  });
});
