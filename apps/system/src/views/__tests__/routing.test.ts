import { createApp, defineComponent, h } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { describe, expect, it, vi } from 'vitest';

import SystemView from '../index.vue';

vi.mock('@operon/kernel', () => ({
  useKernel: () => ({
    auth: { roles: ['local_operator'], workspaceId: 'local-default' },
    events: { notify: vi.fn() },
  }),
}));
vi.mock('@operon-core/shadcn-ui', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@operon-core/shadcn-ui')>();
  return {
    ...actual,
    Badge: defineComponent({ template: '<span><slot /></span>' }),
    Card: defineComponent({ template: '<div><slot /></div>' }),
  };
});

describe('system screen routing', () => {
  it('renders local operator overview without legacy cloud tabs', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/',
          children: [
            {
              path: '/system',
              children: [
                {
                  path: 'overview',
                  name: 'SystemOverview',
                  component: SystemView,
                },
              ],
            },
          ],
        },
      ],
    });
    await router.push('/system/overview');
    const host = document.createElement('div');
    const app = createApp({ render: () => h(SystemView) });
    app.use(router);
    app.mount(host);
    expect(host.textContent).toContain('System Overview & Diagnostics');
    expect(host.textContent).toContain('@operon/system');
    expect(host.textContent).toContain('local-default');
    expect(host.textContent).not.toContain('User Management');
    expect(host.textContent).not.toContain('system.');
    app.unmount();
  });
});
