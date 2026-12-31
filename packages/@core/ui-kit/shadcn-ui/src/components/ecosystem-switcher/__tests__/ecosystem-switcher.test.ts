import { createApp, h, nextTick } from 'vue';

import { describe, expect, it } from 'vitest';

import OperonEcosystemSwitcher from '../ecosystem-switcher.vue';

const FIXTURE_APPS = [
  {
    desc: 'Alpha tool',
    id: 'alpha',
    name: 'Alpha',
    url: 'https://alpha.example.com',
  },
  {
    desc: 'Beta studio',
    id: 'beta',
    name: 'Beta',
    url: 'https://beta.example.com',
  },
];

function mountSwitcher(props: Record<string, unknown>) {
  const container = document.createElement('div');
  document.body.append(container);
  const app = createApp({
    render: () => h(OperonEcosystemSwitcher, props as any),
  });
  app.mount(container);
  return {
    container,
    unmount: () => {
      app.unmount();
      container.remove();
    },
  };
}

describe('OperonEcosystemSwitcher', () => {
  it('renders the trigger button with the configured aria-label', async () => {
    const { container, unmount } = mountSwitcher({
      apps: FIXTURE_APPS,
      ariaLabel: 'Chuyển ứng dụng',
      currentAppId: 'alpha',
      currentBadgeLabel: 'Đang mở',
      footerLink: { label: 'Portal', url: 'https://example.com' },
      heading: 'Hệ sinh thái',
    });

    await nextTick();
    const trigger = container.querySelector(
      '[data-testid="ecosystem-switcher-trigger"]',
    );
    expect(trigger).not.toBeNull();
    expect(trigger?.getAttribute('aria-label')).toBe('Chuyển ứng dụng');
    unmount();
  });

  it('renders cleanly when currentAppId and footerLink are omitted', async () => {
    const { container, unmount } = mountSwitcher({
      apps: FIXTURE_APPS,
      ariaLabel: 'Switch app',
      heading: 'Ecosystem',
    });

    await nextTick();
    const trigger = container.querySelector(
      '[data-testid="ecosystem-switcher-trigger"]',
    );
    expect(trigger).not.toBeNull();
    unmount();
  });
});
