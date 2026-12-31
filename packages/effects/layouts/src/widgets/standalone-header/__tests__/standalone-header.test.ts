import type { App } from 'vue';

import { createApp, h, nextTick } from 'vue';

import { afterEach, describe, expect, it } from 'vitest';

import { StandaloneBrand, StandaloneHeaderControls } from '..';

let activeApp: App | undefined;

afterEach(() => {
  activeApp?.unmount();
  activeApp = undefined;
  document.body.innerHTML = '';
});

describe('standalone header widgets', () => {
  it('renders brand link pointing to the product landing route', () => {
    const host = document.createElement('div');
    document.body.append(host);

    activeApp = createApp({
      render: () =>
        h(StandaloneBrand, {
          appId: 'browser',
          label: 'Browser',
        }),
    });
    activeApp.mount(host);

    const link = host.querySelector<HTMLAnchorElement>(
      '[data-testid="browser-standalone-brand"]',
    );
    expect(link).not.toBeNull();
    expect(link?.getAttribute('href')).toBe(
      'https://operon.tuquet.com/browser',
    );
    expect(link?.textContent).toContain('Browser');
  });

  it('renders desktop controls, slots, and mobile dropdown excluding current app', async () => {
    const host = document.createElement('div');
    document.body.append(host);

    activeApp = createApp({
      render: () =>
        h(
          StandaloneHeaderControls,
          { currentAppId: 'browser' },
          {
            extra: () => h('button', { 'data-testid': 'extra-btn' }, 'Help'),
            'mobile-actions': () =>
              h('div', { 'data-testid': 'mobile-action' }, 'Settings'),
            notification: () =>
              h('button', { 'data-testid': 'bell-slot' }, 'Bell'),
          },
        ),
    });
    activeApp.mount(host);

    expect(
      host.querySelector('[data-testid="standalone-lang-toggle"]'),
    ).not.toBeNull();
    expect(
      host.querySelector('[data-testid="standalone-theme-toggle"]'),
    ).not.toBeNull();
    expect(host.querySelector('[data-testid="extra-btn"]')).not.toBeNull();
    expect(host.querySelectorAll('[data-testid="bell-slot"]')).toHaveLength(2);

    const moreBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="standalone-more-actions"]',
    );
    expect(moreBtn).not.toBeNull();
    moreBtn?.click();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 10));

    const menu = document.querySelector('[role="menu"]');
    expect(menu).not.toBeNull();
    expect(menu?.textContent).toContain('Settings');
    expect(
      menu?.querySelector(
        '[data-testid="standalone-mobile-ecosystem-browser"]',
      ),
    ).toBeNull();
    expect(
      menu?.querySelector('[data-testid="standalone-mobile-ecosystem-quiz"]'),
    ).not.toBeNull();
    expect(
      menu?.querySelector('[data-testid="standalone-mobile-ecosystem-store"]'),
    ).not.toBeNull();
  });
});
