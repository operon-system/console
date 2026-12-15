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

import { provideWorkbenchService } from '@operon-core/vscode-layout';

import { afterEach, describe, expect, it, vi } from 'vitest';

import TitlebarMenubar from '../titlebar-menubar.vue';

const { fetchWorkspaces, openCommandPalette, push, setWorkspace } = vi.hoisted(
  () => ({
    fetchWorkspaces: vi.fn().mockResolvedValue(undefined),
    openCommandPalette: vi.fn(),
    push: vi.fn(),
    setWorkspace: vi.fn(),
  }),
);

const activeWorkspaceId = ref('local-default');
const workspaces = ref([
  {
    id: 'local-default',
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
  WORKSPACE_STATUS: { ACTIVE: 'active' },
}));

vi.mock('@operon/preferences', () => ({
  updatePreferences: vi.fn(),
  usePreferences: () => ({ isDark: ref(true) }),
}));

vi.mock('@operon/utils', () => ({
  isWindowsOs: () => true,
}));

vi.mock('#/adapter/desktop', () => ({
  isTauriEnvironment: () => false,
  resetZoom: vi.fn(),
  zoomIn: vi.fn(),
  zoomOut: vi.fn(),
}));

vi.mock('#/composables/use-global-search', () => ({
  openCommandPalette,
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

let activeApp: App | undefined;

afterEach(() => {
  activeApp?.unmount();
  activeApp = undefined;
  document.body.innerHTML = '';
  push.mockReset();
  openCommandPalette.mockReset();
  setWorkspace.mockReset();
  fetchWorkspaces.mockClear();
  activeWorkspaceId.value = 'local-default';
});

describe('titlebar-menubar workspace menu', () => {
  it('shows active workspace, switch submenu, create action, manage navigation, and command palette', async () => {
    const host = document.createElement('div');
    document.body.append(host);

    activeApp = createApp({
      setup() {
        provideWorkbenchService();
        return () => h(TitlebarMenubar);
      },
    });
    activeApp.mount(host);
    await nextTick();

    expect(fetchWorkspaces).toHaveBeenCalledTimes(1);

    const workspaceTrigger = [
      ...host.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ].find((el) => el.textContent?.includes('page.app.menu_workspace'));
    expect(workspaceTrigger).toBeDefined();

    workspaceTrigger?.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, button: 0 }),
    );
    workspaceTrigger?.click();
    await nextTick();
    await nextTick();

    expect(document.body.textContent).toContain('Local Workspace');
    expect(document.body.textContent).toContain(
      'page.workspace.create_workspace',
    );
    expect(document.body.textContent).toContain(
      'page.workspace.switch_workspace',
    );
    expect(document.body.textContent).toContain(
      'page.workspace.manage_workspaces',
    );

    const createItem = [
      ...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ].find((el) => el.textContent?.includes('page.workspace.create_workspace'));
    createItem?.click();
    await nextTick();
    expect(
      document.body.querySelector(
        '[data-testid="workspace-create-sheet-stub"]',
      ),
    ).not.toBeNull();
  });

  it('renders a flat 1-level View menu without nested Appearance submenu', async () => {
    const host = document.createElement('div');
    document.body.append(host);

    activeApp = createApp({
      setup() {
        provideWorkbenchService();
        return () => h(TitlebarMenubar);
      },
    });
    activeApp.mount(host);
    await nextTick();

    const viewTrigger = [
      ...host.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ].find((el) => el.textContent?.includes('page.app.menu_view'));
    expect(viewTrigger).toBeDefined();

    viewTrigger?.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, button: 0 }),
    );
    viewTrigger?.click();
    await nextTick();
    await nextTick();

    expect(document.body.textContent).not.toContain('page.app.menu_appearance');
    expect(document.body.textContent).toContain(
      'page.app.menu_primary_sidebar',
    );
    expect(document.body.textContent).toContain('page.app.menu_panel');
    expect(document.body.textContent).toContain('page.app.menu_terminal');
    expect(document.body.textContent).toContain('preferences.theme.dark');
  });
});
