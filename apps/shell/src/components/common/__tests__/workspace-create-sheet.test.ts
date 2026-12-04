import type { App } from 'vue';

import { createApp, defineComponent, h, nextTick, ref } from 'vue';

import { afterEach, describe, expect, it, vi } from 'vitest';

const createWorkspace = vi.fn().mockResolvedValue({
  id: 'local-new',
  name: 'Acme Lab',
  plan: 'pro',
  slug: 'acme-lab',
  status: 'active',
});

vi.mock('#/locales', () => ({
  $t: (key: string) => key,
}));

vi.mock('#/api/core/workspace', () => ({
  WORKSPACE_PLAN: {
    ENTERPRISE: 'enterprise',
    FREE: 'free',
    PRO: 'pro',
  },
}));

vi.mock('#/store/workspace', () => ({
  normalizeSlug: (raw: string) =>
    raw
      .toLowerCase()
      .trim()
      .replaceAll(/[^\w\s-]/g, '')
      .replaceAll(/[\s_]+/g, '-')
      .replaceAll(/-+/g, '-')
      .replaceAll(/^-+|-+$/g, ''),
  useWorkspaceStore: () => ({
    createWorkspace,
    workspaces: [
      { id: 'local-default', name: 'Local', slug: 'local', status: 'active' },
    ],
  }),
}));

const { default: WorkspaceCreateSheet } =
  await import('../workspace-create-sheet.vue');

let activeApp: App | undefined;

afterEach(() => {
  activeApp?.unmount();
  activeApp = undefined;
  document.body.innerHTML = '';
  vi.clearAllMocks();
});

describe('workspaceCreateSheet (SchemaSheet)', () => {
  it('auto-generates slug, validates duplicates, and creates workspace via SchemaSheet', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const open = ref(true);

    const Root = defineComponent({
      setup() {
        return () =>
          h(WorkspaceCreateSheet, {
            'onUpdate:open': (val: boolean) => {
              open.value = val;
            },
            open: open.value,
          });
      },
    });

    activeApp = createApp(Root);
    activeApp.mount(host);
    await nextTick();
    await nextTick();

    const inputs = [...document.querySelectorAll<HTMLInputElement>('input')];
    expect(inputs.length).toBe(2);

    const [nameInput, slugInput] = inputs;
    if (!nameInput || !slugInput) {
      throw new Error('Expected name and slug inputs');
    }

    // Duplicate slug 'local' should fail client rule validation before submit
    nameInput.value = 'Local';
    nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();
    expect(slugInput.value).toBe('local');

    const form = document.querySelector('form');
    form?.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    await nextTick();
    expect(createWorkspace).not.toHaveBeenCalled();

    // Valid name auto-slugs and creates workspace, closing sheet
    nameInput.value = 'Acme Lab';
    nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();
    expect(slugInput.value).toBe('acme-lab');

    form?.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    await nextTick();
    await nextTick();

    await vi.waitFor(() => {
      expect(createWorkspace).toHaveBeenCalledWith({
        name: 'Acme Lab',
        plan: 'pro',
        slug: 'acme-lab',
      });
      expect(open.value).toBe(false);
    });
  });
});
