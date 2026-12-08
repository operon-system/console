import { createApp, h, nextTick } from 'vue';

import { setupOperonVxeTable } from '@operon/common-ui';

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import TokenConfirmDialog from '../components/token-confirm-dialog.vue';
import TokenCreateSheet from '../components/token-create-sheet.vue';
import { useAccessTokensStore } from '../stores/access-tokens';
import AccessTokensIndexView from '../views/index.vue';

const mockFetch = vi.fn();
const mockNotify = vi.fn();
const mockPushNotification = vi.fn();

vi.mock('@operon/kernel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@operon/kernel')>();
  return {
    ...actual,
    useKernel: () => ({
      api: { daemonPort: 8765, localDaemonFetch: mockFetch },
      events: { navigate: vi.fn(), notify: mockNotify },
      notifications: { push: mockPushNotification },
    }),
  };
});

interface MockTokenRow {
  createdAt: string;
  expiresAt: null | string;
  id: string;
  lastUsedAt: null | string;
  name: string;
  revokedAt: null | string;
  status: string;
  tokenPrefix: string;
}

function setupMockDaemon() {
  let rows: MockTokenRow[] = [
    {
      createdAt: '2026-12-08T00:00:00Z',
      expiresAt: '2027-01-07T00:00:00Z',
      id: 'atk_1',
      lastUsedAt: '2026-12-08T02:00:00Z',
      name: 'Local n8n Worker',
      revokedAt: null,
      status: 'active',
      tokenPrefix: 'opn_tok_abcd',
    },
    {
      createdAt: '2026-11-01T00:00:00Z',
      expiresAt: null,
      id: 'atk_2',
      lastUsedAt: null,
      name: 'Old CLI Script',
      revokedAt: '2026-11-15T00:00:00Z',
      status: 'revoked',
      tokenPrefix: 'opn_tok_9999',
    },
  ];

  mockFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    const method = (init?.method ?? 'GET').toUpperCase();
    if (path === '/api/v1/access-tokens' && method === 'GET') {
      return { items: [...rows] };
    }
    if (path === '/api/v1/access-tokens' && method === 'POST') {
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        expiresInDays?: number;
        name: string;
      };
      const record: MockTokenRow = {
        createdAt: '2026-12-08T03:00:00Z',
        expiresAt: body.expiresInDays ? '2027-01-07T03:00:00Z' : null,
        id: 'atk_new_1',
        lastUsedAt: null,
        name: body.name,
        revokedAt: null,
        status: 'active',
        tokenPrefix: 'opn_tok_xyz1',
      };
      rows = [record, ...rows];
      return {
        record,
        token: 'opn_tok_xyz1_full_secret_value_once',
      };
    }
    if (path.endsWith('/revoke') && method === 'POST') {
      const id = path
        .replace('/api/v1/access-tokens/', '')
        .replace('/revoke', '');
      rows = rows.map((row) =>
        row.id === id
          ? { ...row, revokedAt: '2026-12-08T04:00:00Z', status: 'revoked' }
          : row,
      );
      return rows.find((row) => row.id === id);
    }
    if (path.startsWith('/api/v1/access-tokens/') && method === 'DELETE') {
      const id = decodeURIComponent(
        path.replace('/api/v1/access-tokens/', ''),
      );
      rows = rows.filter((row) => row.id !== id);
      return { id, ok: true };
    }
    throw new Error(`Unexpected request: ${method} ${path}`);
  });
}

describe('@operon/access-tokens store and vxe-table view', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setActivePinia(createPinia());
    setupMockDaemon();
  });

  it('manages create, list, revoke, and delete through OpenAPI client', async () => {
    const store = useAccessTokensStore();
    await store.fetchAll();

    expect(store.stats).toEqual({
      active: 1,
      expired: 0,
      inactive: 1,
      revoked: 1,
      total: 2,
    });

    const created = await store.createToken({
      expiresInDays: 30,
      name: '  Python Agent  ',
    });
    expect(created.token).toBe('opn_tok_xyz1_full_secret_value_once');
    expect(store.stats.total).toBe(3);

    await store.revokeToken('atk_new_1');
    expect(store.items.find((r) => r.id === 'atk_new_1')?.status).toBe(
      'revoked',
    );

    await store.deleteToken('atk_2');
    expect(store.stats.total).toBe(2);
  });

  it('mounts OperonVxeGrid, KPI cards, and token rows cleanly', async () => {
    const errors: unknown[] = [];
    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({ render: () => h(AccessTokensIndexView) });
    setupOperonVxeTable(app);
    app.use(createPinia());
    app.config.errorHandler = (err) => errors.push(err);
    app.mount(host);

    await Promise.resolve();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();

    expect(errors).toEqual([]);
    expect(host.querySelector('tbody')?.querySelectorAll('tr').length).toBe(2);
    expect(host.textContent).toContain('Local n8n Worker');
    expect(host.textContent).toContain('opn_tok_abcd...');
    expect(host.textContent).toContain('Bearer opn_tok_');

    app.unmount();
    host.remove();
  });

  it('reveals generated token once in TokenCreateSheet and revokes via TokenConfirmDialog', async () => {
    const host = document.createElement('div');
    document.body.append(host);

    const createAppInst = createApp({
      render: () => h(TokenCreateSheet, { open: true }),
    });
    createAppInst.use(createPinia());
    createAppInst.mount(host);
    await nextTick();

    const nameInput = document.querySelector(
      '#access-token-name',
    ) as HTMLInputElement | null;
    if (!nameInput) throw new Error('missing #access-token-name');
    nameInput.value = 'Zapier Hook';
    nameInput.dispatchEvent(new Event('input'));
    await nextTick();

    nameInput
      .closest('form')
      ?.dispatchEvent(new Event('submit', { cancelable: true }));
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();

    expect(document.body.textContent).toContain(
      'opn_tok_xyz1_full_secret_value_once',
    );
    expect(document.body.textContent).toContain(
      'Authorization: Bearer opn_tok_xyz1_full_secret_value_once',
    );
    createAppInst.unmount();
    host.remove();

    const confirmHost = document.createElement('div');
    document.body.append(confirmHost);
    const confirmed: Array<['delete' | 'revoke', string]> = [];
    const confirmApp = createApp({
      render: () =>
        h(TokenConfirmDialog, {
          action: 'revoke',
          open: true,
          target: {
            createdAt: '2026-12-08T00:00:00Z',
            expiresAt: null,
            id: 'atk_1',
            lastUsedAt: null,
            name: 'Local n8n Worker',
            revokedAt: null,
            status: 'active',
            tokenPrefix: 'opn_tok_abcd',
          },
          onConfirmed: (action: 'delete' | 'revoke', name: string) =>
            confirmed.push([action, name]),
        }),
    });
    confirmApp.use(createPinia());
    confirmApp.mount(confirmHost);
    await nextTick();

    const buttons = [...document.querySelectorAll('button')];
    const revokeBtn = buttons.find((btn) =>
      btn.textContent?.includes('access-tokens.action_revoke'),
    );
    if (!revokeBtn) throw new Error('missing revoke confirm button');
    revokeBtn.click();
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(confirmed).toEqual([['revoke', 'Local n8n Worker']]);
    confirmApp.unmount();
    confirmHost.remove();
  });
});
