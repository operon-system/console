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
  it('defines all five unique canonical ecosystem apps', () => {
    const ids = OPERON_ECOSYSTEM_APPS.map((app) => app.id);
    expect(ids).toEqual(['console', 'store', 'quiz', 'storage', 'account']);
    expect(new Set(OPERON_ECOSYSTEM_APPS.map((app) => app.url)).size).toBe(5);
    expect(OPERON_ECOSYSTEM_APPS.find((app) => app.id === 'console')?.url).toBe(
      'https://operon.tuquet.com',
    );
  });

  it('renders the trigger button with the configured aria-label', async () => {
    const { container, unmount } = mountSwitcher({
      ariaLabel: 'Chuyển ứng dụng Operon',
      currentApp: 'quiz',
      currentBadgeLabel: 'Đang mở',
      heading: 'Hệ sinh thái Operon',
    });

    await nextTick();
    const trigger = container.querySelector(
      '[data-testid="ecosystem-switcher-trigger"]',
    );
    expect(trigger).not.toBeNull();
    expect(trigger?.getAttribute('aria-label')).toBe('Chuyển ứng dụng Operon');
    unmount();
  });
});
