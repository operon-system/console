import type { BrowserProfileRecord } from '../../../api/browsers';

import { createApp, h, nextTick } from 'vue';

import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { createPinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import CliCommandDialog from '../cli-command-dialog.vue';

const writeTextMock = vi.fn(async (_text?: string) => {});

vi.mock('@operon/kernel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@operon/kernel')>();
  return {
    ...actual,
    useKernel: () => ({
      api: { gatewayPort: 8765, localGatewayFetch: vi.fn() },
      events: { navigate: vi.fn(), notify: vi.fn() },
      workspace: { activeId: 'local-default', items: [] },
    }),
  };
});

async function flushUi(rounds = 5) {
  for (let i = 0; i < rounds; i++) {
    await Promise.resolve();
    await nextTick();
  }
}

describe('cli command dialog with shadcn CodeBlock and copy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = '';
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });
  });

  it('renders shadcn CodeBlock, copy controls, and updates command when flags toggle', async () => {
    const profile: BrowserProfileRecord = {
      createdAt: '2026-12-01T00:00:00Z',
      extensions: [],
      fingerprintConfig: {},
      groupName: 'default',
      id: 'prf_cli_01',
      isDefault: false,
      isRunning: false,
      lastActivityAt: null,
      name: 'CLI Demo',
      proxy: 'http://user:pass@127.0.0.1:8080',
      proxyId: null,
      runtimeVersion: null,
      startupFlags: [],
      startupUrls: [],
      tags: [],
      timezone: null,
      updatedAt: '2026-12-01T00:00:00Z',
      userAgent: null,
      workspaceId: 'local-default',
    };

    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({
      render: () => h(CliCommandDialog, { open: true, targets: [profile] }),
    });
    app.use(createPinia());
    app.use(VueQueryPlugin, { queryClient: new QueryClient() });
    app.mount(host);
    await flushUi();

    const codeblock = document.body.querySelector(
      '[data-testid="cli-command-codeblock"]',
    );
    const codeblockCopyBtn = document.body.querySelector(
      '[data-testid="cli-codeblock-copy-btn"]',
    );
    const output = document.body.querySelector(
      '[data-testid="cli-command-output"]',
    );
    expect(codeblock).not.toBeNull();
    expect(codeblockCopyBtn).not.toBeNull();
    expect(output?.textContent).toContain('opn browser launch prf_cli_01');
    expect(output?.textContent).not.toContain('pass');

    const headlessSwitch = document.body.querySelector(
      '[data-testid="cli-switch-headless"]',
    ) as HTMLElement | null;
    expect(headlessSwitch).not.toBeNull();
    headlessSwitch?.click();
    await flushUi();

    expect(
      document.body.querySelector('[data-testid="cli-command-output"]')
        ?.textContent,
    ).toContain('--headless');

    const copyBtn = document.body.querySelector(
      '[data-testid="cli-copy-primary-btn"]',
    ) as HTMLButtonElement | null;
    expect(copyBtn).not.toBeNull();
    copyBtn?.click();
    await flushUi();

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    expect(writeTextMock.mock.calls[0]?.[0]).toContain(
      'opn browser launch prf_cli_01 --headless',
    );

    app.unmount();
    host.remove();
  });
});
