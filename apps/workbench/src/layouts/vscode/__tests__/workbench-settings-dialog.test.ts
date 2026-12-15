import type { App } from 'vue';

import {
  computed,
  createApp,
  defineComponent,
  h,
  nextTick,
  reactive,
  ref,
} from 'vue';

import { TooltipProvider } from '@operon-core/shadcn-ui';

import { afterEach, describe, expect, it, vi } from 'vitest';

const setWorkspace = vi.fn();
const fetchWorkspaces = vi.fn().mockResolvedValue(undefined);
const updateUserProfile = vi.fn().mockResolvedValue(undefined);
const setUserInfo = vi.fn();
const push = vi.fn();

const activeWorkspaceId = ref('00000000-0000-4000-8000-000000000001');
const workspaces = ref([
  {
    id: '00000000-0000-4000-8000-000000000001',
    is_default: true,
    metadata: {},
    name: 'Local Workspace',
    slug: 'local',
    status: 'active',
  },
  {
    id: 'ws-2',
    metadata: { plan: 'pro' },
    name: 'Team Sandbox',
    slug: 'team-sandbox',
    status: 'active',
  },
]);

vi.mock('vue-router', () => ({
  useRouter: () => ({ push }),
}));

vi.mock('@operon/constants', () => ({
  onSupportLanguagesChange: (cb: (langs: unknown[]) => void) => {
    cb([
      { label: 'English', value: 'en-US' },
      { label: 'Tiếng Việt', value: 'vi-VN' },
    ]);
    return () => {};
  },
  WORKSPACE_STATUS: { ACTIVE: 'active' },
}));

vi.mock('@operon/locales', () => ({
  loadLocaleMessages: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@operon/preferences', () => ({
  BUILT_IN_THEME_PRESETS: [{ color: '#3b82f6', type: 'default' }],
  preferences: {
    app: { defaultAvatar: '', locale: 'en-US' },
    theme: {
      builtinType: 'default',
      fontSize: 16,
      mode: 'dark',
      radius: '0.5',
    },
    transition: { enable: true },
    widget: { lockScreen: true },
  },
  resetPreferences: vi.fn().mockResolvedValue(undefined),
  updatePreferences: vi.fn(),
  usePreferences: () => ({
    diffPreference: ref({}),
    isDark: ref(true),
  }),
}));

vi.mock('@operon/stores', () => ({
  useAccessStore: () => ({ accessToken: '' }),
  useUserStore: () => ({
    setUserInfo,
    userInfo: { realName: 'Local Operator', username: 'operator' },
  }),
}));

vi.mock('#/api/core/user', () => ({
  updateUserProfile,
}));

vi.mock('#/components/common/workspace-create-sheet.vue', () => ({
  default: defineComponent({
    name: 'WorkspaceCreateSheet',
    props: { open: { default: false, type: Boolean } },
    setup: (props) => () =>
      props.open
        ? h('div', { 'data-testid': 'workspace-create-sheet-stub' })
        : null,
  }),
}));

vi.mock('#/locales', () => ({
  $t: (key: string) => key,
}));

const workspaceStoreMock = reactive({
  activeWorkspace: computed(() =>
    workspaces.value.find((w) => w.id === activeWorkspaceId.value),
  ),
  fetchWorkspaces,
  setWorkspace: (id: string) => {
    activeWorkspaceId.value = id;
    setWorkspace(id);
  },
  workspaces,
});

vi.mock('#/store/workspace', () => ({
  useWorkspaceStore: () => workspaceStoreMock,
}));

const { default: WorkbenchSettingsDialog } =
  await import('../workbench-settings-dialog.vue');

let activeApp: App | undefined;

function mountSettings() {
  const host = document.createElement('div');
  document.body.append(host);

  const Root = defineComponent({
    setup() {
      return () =>
        h(TooltipProvider, { delayDuration: 0 }, () =>
          h(WorkbenchSettingsDialog),
        );
    },
  });

  activeApp = createApp(Root);
  activeApp.mount(host);
}

afterEach(() => {
  activeApp?.unmount();
  activeApp = undefined;
  activeWorkspaceId.value = 'local-default';
  document.body.innerHTML = '';
  vi.clearAllMocks();
});

describe('workbenchSettingsDialog', () => {
  it('opens on footer click and open-preferences event, filters settings, and switches workspace', async () => {
    mountSettings();

    const trigger = document.querySelector<HTMLButtonElement>(
      '[data-testid="workbench-settings-trigger"]',
    );
    expect(trigger).toBeTruthy();
    trigger?.click();
    await nextTick();
    await nextTick();

    expect(
      document.querySelector('[data-testid="workbench-settings-dialog"]'),
    ).toBeTruthy();

    const searchInput = document.querySelector<HTMLInputElement>(
      '[data-testid="vscode-settings-search"]',
    );
    expect(searchInput).toBeTruthy();
    if (searchInput) {
      searchInput.value = 'preferences.language';
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await nextTick();

    const matchedItems = document.querySelectorAll(
      '[data-slot="vscode-setting-item"]',
    );
    expect(matchedItems.length).toBe(1);

    // Clear search and switch to Workspace scope tab
    if (searchInput) {
      searchInput.value = '';
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await nextTick();

    const workspaceTab = document.querySelector<HTMLButtonElement>(
      '[data-testid="vscode-settings-scope-workspace"]',
    );
    workspaceTab?.click();
    await nextTick();

    const secondWorkspace = document.querySelector<HTMLButtonElement>(
      '[data-testid="vscode-settings-workspace-ws-2"]',
    );
    expect(secondWorkspace).toBeTruthy();
    secondWorkspace?.click();
    await nextTick();
    expect(setWorkspace).toHaveBeenCalledWith('ws-2');

    // Modified filter shows Workspace Selected entry now that ws-2 != local-default
    const modifiedBtn = document.querySelector<HTMLButtonElement>(
      '[data-testid="vscode-settings-modified-filter"]',
    );
    modifiedBtn?.click();
    await nextTick();
    const modifiedItems = document.querySelectorAll(
      '[data-slot="vscode-setting-item"]',
    );
    expect(modifiedItems.length).toBeGreaterThanOrEqual(1);
  });

  it('opens on open-preferences custom event', async () => {
    mountSettings();
    window.dispatchEvent(new CustomEvent('open-preferences'));
    await nextTick();
    await nextTick();

    expect(
      document.querySelector('[data-testid="workbench-settings-dialog"]'),
    ).toBeTruthy();

    const workspaceTab = document.querySelector<HTMLButtonElement>(
      '[data-testid="vscode-settings-scope-workspace"]',
    );
    workspaceTab?.click();
    await nextTick();

    const createBtn = document.querySelector<HTMLButtonElement>(
      '[data-testid="vscode-settings-create-workspace"]',
    );
    createBtn?.click();
    await nextTick();
    await nextTick();
    await nextTick();

    const dlg = document.querySelector<HTMLElement>(
      '[data-testid="workbench-settings-dialog"]',
    );
    expect(!dlg || dlg.dataset.state === 'closed').toBe(true);
    expect(
      document.querySelector('[data-testid="workspace-create-sheet-stub"]'),
    ).toBeTruthy();
  });

  it('opens on Ctrl+, shortcut and updates operator name', async () => {
    mountSettings();

    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles: true,
        ctrlKey: true,
        key: ',',
      }),
    );
    await nextTick();
    await nextTick();

    const input = document.querySelector<HTMLInputElement>(
      '[data-testid="vscode-settings-operator-input"]',
    );
    expect(input).toBeTruthy();
    if (input) {
      input.value = 'Alice';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await nextTick();

    const saveBtn = document.querySelector<HTMLButtonElement>(
      '[data-testid="vscode-settings-operator-save"]',
    );
    saveBtn?.click();
    await nextTick();

    expect(updateUserProfile).toHaveBeenCalledWith({ full_name: 'Alice' });
  });
});
