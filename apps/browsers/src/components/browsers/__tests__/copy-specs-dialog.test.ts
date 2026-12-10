import type { BrowserProfileRecord } from '../../../api/browsers';

import { createApp, h, nextTick } from 'vue';

import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { createPinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  buildBrowserSpecsOutput,
  COPY_SPECS_STORAGE_KEY,
  createDefaultCopySpecsOptions,
  formatBrowserSpecLine,
  loadCopySpecsOptions,
  saveCopySpecsOptions,
} from '../../../utils/copy-specs-builder';
import { createBrowserSingleActionGroups } from '../browser-actions';
import CopySpecsDialog from '../copy-specs-dialog.vue';

const writeTextMock = vi.fn(async (_text?: string) => {});

const memoryStore = new Map<string, string>();
const memoryStorage: Storage = {
  clear: () => {
    memoryStore.clear();
  },
  getItem: (key: string) => memoryStore.get(key) ?? null,
  key: (index: number) => [...memoryStore.keys()][index] ?? null,
  get length() {
    return memoryStore.size;
  },
  removeItem: (key: string) => {
    memoryStore.delete(key);
  },
  setItem: (key: string, value: string) => {
    memoryStore.set(key, String(value));
  },
};

Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: memoryStorage,
  writable: true,
});

vi.mock('@operon/kernel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@operon/kernel')>();
  return {
    ...actual,
    useKernel: () => ({
      api: { daemonPort: 8765, localDaemonFetch: vi.fn() },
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

function makeProfile(
  overrides: Partial<BrowserProfileRecord> = {},
): BrowserProfileRecord {
  return {
    createdAt: '2026-12-10T00:00:00Z',
    extensions: [],
    fingerprintConfig: {
      brand: 'Chrome',
      osPlatform: 'windows',
      seed: 7_137_395,
      webrtcMode: 'proxy_shielded',
    },
    groupName: 'default',
    hasCookiesDb: true,
    id: 'prf_0a3611223344',
    isDefault: false,
    isRunning: false,
    lastActivityAt: null,
    name: 'Hồ sơ 0a36-1',
    proxy: 'socks5://alice:s3cr3t@127.0.0.1:1080',
    proxyId: null,
    runtimeVersion: '148.0.7778.215',
    startupFlags: [],
    startupUrls: ['https://facebook.com'],
    storageMode: 'zip',
    tags: ['fb'],
    timezone: 'Asia/Ho_Chi_Minh',
    updatedAt: '2026-12-10T00:00:00Z',
    userAgent: null,
    userDataDir: 'C:\\Users\\demo\\.operon\\data\\browsers\\prf_0a3611223344',
    workspaceId: 'local-default',
    ...overrides,
  };
}

describe('copy-specs-builder & CopySpecsDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = '';
    localStorage.clear();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });
  });

  it('formats standard RFC-4180 CSV (with header row & cell escaping), kv, and json outputs with localStorage persistence', () => {
    const p = makeProfile({
      tags: ['fb', 'warm'],
    });
    const opts = createDefaultCopySpecsOptions();

    const csvSingle = formatBrowserSpecLine(p, opts, (row) => row.proxy);
    expect(csvSingle).not.toContain('\n');
    expect(csvSingle).not.toContain('s3cr3t');
    expect(csvSingle).toContain('prf_0a3611223344,Hồ sơ 0a36-1,stopped,zip,true');
    expect(csvSingle).toContain('socks5://***@127.0.0.1:1080');

    const csvOneRow = buildBrowserSpecsOutput([p], opts, (row) => row.proxy);
    const csvOneLines = csvOneRow.split('\n');
    expect(csvOneLines).toHaveLength(2);
    expect(csvOneLines[0]).toBe(
      'id,name,status,storageMode,hasCookiesDb,userDataDir,proxy,tz,lang,os,brand,seed,runtime,webrtc,ua',
    );
    expect(csvOneLines[1]).toContain(
      'prf_0a3611223344,Hồ sơ 0a36-1,stopped,zip,true',
    );

    // RFC-4180 CSV header + 2 data rows + proper quoting for comma-containing values
    const csvMulti = buildBrowserSpecsOutput(
      [p, makeProfile({ id: 'prf_second', name: 'Second, VIP' })],
      {
        delimiter: ',',
        fields: ['id', 'name', 'tags', 'proxy'],
        format: 'csv',
        includeHeader: true,
        redactProxy: false,
      },
      (row) => row.proxy,
    );
    expect(csvMulti.split('\n')).toEqual([
      'id,name,tags,proxy',
      'prf_0a3611223344,Hồ sơ 0a36-1,"fb, warm",socks5://alice:s3cr3t@127.0.0.1:1080',
      'prf_second,"Second, VIP","fb, warm",socks5://alice:s3cr3t@127.0.0.1:1080',
    ]);

    // Custom pipe delimiter always outputs line 1 header in CSV mode
    const pipeMulti = buildBrowserSpecsOutput(
      [p, makeProfile({ id: 'prf_second', name: 'Second | A' })],
      {
        delimiter: '|',
        fields: ['id', 'name', 'hasCookiesDb'],
        format: 'csv',
        includeHeader: false,
        redactProxy: true,
      },
      (row) => row.proxy,
    );
    expect(pipeMulti.split('\n')).toEqual([
      'id|name|hasCookiesDb',
      'prf_0a3611223344|Hồ sơ 0a36-1|true',
      'prf_second|"Second | A"|true',
    ]);

    // Single JSON object vs Multi JSON array
    const jsonSingle = buildBrowserSpecOutputJsonCheck(p);
    expect(JSON.parse(jsonSingle)).toEqual({
      hasCookiesDb: true,
      id: 'prf_0a3611223344',
      storageMode: 'zip',
    });

    const jsonMulti = buildBrowserSpecsOutput(
      [p, makeProfile({ id: 'prf_second', name: 'Second' })],
      {
        delimiter: ',',
        fields: ['id', 'name'],
        format: 'json',
        includeHeader: true,
        redactProxy: true,
      },
      (row) => row.proxy,
    );
    expect(JSON.parse(jsonMulti)).toEqual([
      { id: 'prf_0a3611223344', name: 'Hồ sơ 0a36-1' },
      { id: 'prf_second', name: 'Second' },
    ]);

    saveCopySpecsOptions({
      delimiter: '|',
      fields: ['id', 'seed'],
      format: 'csv',
      includeHeader: false,
      redactProxy: true,
    });
    expect(loadCopySpecsOptions()).toEqual({
      delimiter: '|',
      fields: ['id', 'seed'],
      format: 'csv',
      includeHeader: false,
      redactProxy: true,
    });
  });

  function buildBrowserSpecOutputJsonCheck(p: BrowserProfileRecord): string {
    return buildBrowserSpecsOutput(
      [p],
      {
        delimiter: ',',
        fields: ['id', 'hasCookiesDb', 'storageMode'],
        format: 'json',
        includeHeader: true,
        redactProxy: true,
      },
      (row) => row.proxy,
    );
  }

  it('renders interactive field checkboxes, custom delimiter, persists preferences, and copies to clipboard', async () => {
    const profile = makeProfile();
    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({
      render: () => h(CopySpecsDialog, { open: true, targets: [profile] }),
    });
    app.use(createPinia());
    app.use(VueQueryPlugin, { queryClient: new QueryClient() });
    app.mount(host);
    await flushUi();

    const outputEl = () =>
      document.body.querySelector('[data-testid="copy-specs-output"]')
        ?.textContent ?? '';
    const previewEl = document.body.querySelector<HTMLElement>(
      '[data-testid="copy-specs-output"]',
    );
    expect(previewEl?.getAttribute('data-wrap')).toBeNull();
    expect(previewEl?.getAttribute('data-numbered')).toBe('true');
    expect(outputEl()).toContain('id,name,status');
    expect(outputEl()).toContain('prf_0a3611223344,Hồ sơ 0a36-1,stopped,zip,true');
    expect(outputEl()).not.toContain('s3cr3t');

    const delimInput = document.body.querySelector<HTMLInputElement>(
      '[data-testid="copy-specs-delimiter-input"]',
    );
    expect(delimInput).not.toBeNull();
    if (delimInput) {
      delimInput.value = '|';
      delimInput.dispatchEvent(new Event('input', { bubbles: true }));
      await flushUi();
    }
    expect(outputEl()).toContain('id|name|status');

    const uaCheckbox = document.body.querySelector<HTMLButtonElement>(
      '[data-testid="copy-specs-field-ua"] button[role="checkbox"]',
    );
    uaCheckbox?.click();
    await flushUi();
    expect(outputEl()).not.toContain('|ua');

    const storedRaw = localStorage.getItem(COPY_SPECS_STORAGE_KEY);
    expect(storedRaw).not.toBeNull();
    const parsedStored = JSON.parse(storedRaw ?? '{}') as {
      delimiter?: string;
      fields?: string[];
    };
    expect(parsedStored.delimiter).toBe('|');
    expect(parsedStored.fields).not.toContain('ua');

    document.body
      .querySelector<HTMLButtonElement>('[data-testid="copy-specs-submit-btn"]')
      ?.click();
    await flushUi();
    expect(writeTextMock).toHaveBeenCalledTimes(1);

    app.unmount();
    host.remove();
  });

  it('exposes copy-specs at root level and export-zip under Tools in browser context menu', () => {
    const profile = makeProfile();
    const groups = createBrowserSingleActionGroups(profile, {} as any, {
      surface: 'context-menu',
    });
    const rootIds = groups.flatMap((g) => g.items.map((item) => item.id));
    const toolsItem = groups
      .flatMap((g) => g.items)
      .find((item) => item.id === 'diagnostics');
    const childIds = toolsItem?.children?.map((c) => c.id) ?? [];
    expect(rootIds).toContain('copy-specs');
    expect(childIds).not.toContain('copy-specs');
    expect(childIds).toContain('export-zip');
  });
});
