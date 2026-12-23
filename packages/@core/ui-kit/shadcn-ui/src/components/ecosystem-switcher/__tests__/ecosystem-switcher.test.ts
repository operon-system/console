import { createApp, h, nextTick } from 'vue';

import { describe, expect, it } from 'vitest';

import { OPERON_ECOSYSTEM_APPS } from '../ecosystem-apps';
import OperonEcosystemSwitcher from '../ecosystem-switcher.vue';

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
  it('defines all three unique canonical ecosystem apps', () => {
    const ids = OPERON_ECOSYSTEM_APPS.map((app) => app.id);
    expect(ids).toEqual(['browser', 'quiz', 'store']);
    expect(new Set(OPERON_ECOSYSTEM_APPS.map((app) => app.url)).size).toBe(3);
    expect(OPERON_ECOSYSTEM_APPS.find((app) => app.id === 'browser')?.url).toBe(
      'https://operon.tuquet.com/browser',
    );
  });

  it('renders the trigger button with the configured aria-label', async () => {
    const { container, unmount } = mountSwitcher({
      ariaLabel: 'Chuyển ứng dụng',
      currentApp: 'quiz',
      currentBadgeLabel: 'Đang mở',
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

  it('renders cleanly when currentApp is omitted', async () => {
    const { container, unmount } = mountSwitcher({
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
