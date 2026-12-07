import type { App } from 'vue';

import type { WorkspaceRecord } from '../../stores/workspaces';

import { createApp, defineComponent, h, nextTick, ref } from 'vue';

import { afterEach, describe, expect, it, vi } from 'vitest';

const createWorkspace = vi.fn().mockResolvedValue({ id: 'ws-new' });
const updateWorkspace = vi.fn().mockResolvedValue({ id: 'ws-1' });

vi.mock('../../locales', () => ({
  $t: (key: string) => key,
}));

vi.mock('../../stores/workspaces', () => ({
  useWorkspacesStore: () => ({
    createWorkspace,
    updateWorkspace,
  }),
}));

const { default: WorkspaceFormSheet } =
  await import('../workspace-form-sheet.vue');

let activeApp: App | undefined;

afterEach(() => {
  activeApp?.unmount();
  activeApp = undefined;
  document.body.innerHTML = '';
  vi.clearAllMocks();
});

describe('workspaceFormSheet (SchemaSheet)', () => {
  it('creates workspace in Sheet mode with auto-slug generation', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const open = ref(true);

    const Root = defineComponent({
      setup() {
        return () =>
          h(WorkspaceFormSheet, {
            'onUpdate:open': (val: boolean) => {
              open.value = val;
            },
            open: open.value,
            target: null,
          });
      },
    });

    activeApp = createApp(Root);
    activeApp.mount(host);
    await nextTick();
    await nextTick();

    const inputs = [...document.querySelectorAll<HTMLInputElement>('input')];
    const [nameInput, slugInput] = inputs;
    if (!nameInput || !slugInput) {
      throw new Error('Expected name and slug inputs');
    }

    nameInput.value = 'Ops Lab';
    nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();
    expect(slugInput.value).toBe('ops-lab');

    document
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    await vi.waitFor(() => {
      expect(createWorkspace).toHaveBeenCalledWith({
        name: 'Ops Lab',
        plan: 'local',
        slug: 'ops-lab',
      });
      expect(open.value).toBe(false);
    });
  });

  it('edits existing workspace record when target is provided', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const target: WorkspaceRecord = {
      avatarUrl: null,
      createdAt: '2026-01-01T00:00:00Z',
      createdBy: 'local',
      id: 'ws-1',
      name: 'Old Name',
      plan: 'pro',
      slug: 'old-name',
      status: 'active',
      updatedAt: '2026-01-01T00:00:00Z',
    };

    const Root = defineComponent({
      setup() {
        return () =>
          h(WorkspaceFormSheet, {
            open: true,
            target,
          });
      },
    });

    activeApp = createApp(Root);
    activeApp.mount(host);
    await nextTick();
    await nextTick();

    const inputs = [...document.querySelectorAll<HTMLInputElement>('input')];
    const [nameInput] = inputs;
    if (!nameInput) {
      throw new Error('Expected name input');
    }
    expect(nameInput.value).toBe('Old Name');

    nameInput.value = 'Renamed Lab';
    nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();

    document
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    await vi.waitFor(() => {
      expect(updateWorkspace).toHaveBeenCalledWith('ws-1', {
        name: 'Renamed Lab',
        plan: 'pro',
        slug: 'old-name',
        status: 'active',
      });
    });
  });
});
