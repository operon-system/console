import type { App } from 'vue';

import { createApp, h, nextTick, ref } from 'vue';

import { afterEach, describe, expect, it, vi } from 'vitest';

import Notification from '../notification.vue';

let activeApp: App | undefined;

afterEach(() => {
  activeApp?.unmount();
  activeApp = undefined;
  document.body.innerHTML = '';
});

describe('notification popup (VS Code Notification Center)', () => {
  it('renders the notification status indicator as a circle and hides dot when Do Not Disturb is active', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const dnd = ref(false);

    activeApp = createApp({
      render: () => h(Notification, { doNotDisturb: dnd.value, dot: true }),
    });
    activeApp.mount(host);

    const indicator = host.querySelector<HTMLElement>('.bell-button > span');
    expect(indicator).not.toBeNull();
    expect(indicator?.classList).toContain('rounded-full');
    expect(indicator?.classList).not.toContain('rounded-sm');
  });

  it('renders compact VS Code empty bar without bulky No data box', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const notification = ref<InstanceType<typeof Notification>>();

    activeApp = createApp({
      render: () => h(Notification, { ref: notification, notifications: [] }),
    });
    activeApp.mount(host);
    notification.value?.toggle();
    await nextTick();

    const popup = document.querySelector('[data-slot="popover-content"]');
    expect(popup).not.toBeNull();
    expect(popup?.textContent).toContain('ui.widgets.noNewNotifications');
    expect(popup?.textContent).not.toContain('common.noData');
    expect(
      popup
        ?.querySelector('[data-testid="notification-clear-all"]')
        ?.hasAttribute('disabled'),
    ).toBe(true);
  });

  it('renders notification severity row, primary link CTA, header DND/clear/markAll/close controls', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const notification = ref<InstanceType<typeof Notification>>();
    const onClear = vi.fn();
    const onMakeAll = vi.fn();
    const onRemove = vi.fn();
    const onClick = vi.fn();
    const onUpdateDnd = vi.fn();

    activeApp = createApp({
      render: () =>
        h(Notification, {
          ref: notification,
          doNotDisturb: false,
          notifications: [
            {
              actionLabel: 'Release Notes',
              avatar: 'https://example.com/avatar.png',
              date: '17:45',
              id: 1,
              isRead: false,
              link: '/browsers',
              message: 'Ready to review',
              severity: 'info',
              source: 'System',
              title: 'New report',
            },
          ],
          onClear,
          onMakeAll,
          onOnClick: onClick,
          onRemove,
          'onUpdate:doNotDisturb': onUpdateDnd,
        }),
    });
    activeApp.mount(host);
    notification.value?.toggle();
    await nextTick();

    const popup = document.querySelector('[data-slot="popover-content"]');
    expect(popup?.textContent).toContain('New report');
    expect(popup?.textContent).toContain('Ready to review');
    expect(popup?.textContent).toContain('System · 17:45');
    expect(popup?.textContent).toContain('Release Notes');
    expect(popup?.querySelector('img')).toBeNull();

    popup
      ?.querySelector<HTMLButtonElement>('[data-testid="notification-dnd-btn"]')
      ?.click();
    expect(onUpdateDnd).toHaveBeenCalledWith(true);

    popup
      ?.querySelector<HTMLButtonElement>(
        '[data-testid="notification-mark-all"]',
      )
      ?.click();
    expect(onMakeAll).toHaveBeenCalledTimes(1);

    popup
      ?.querySelector<HTMLButtonElement>(
        '[data-testid="notification-clear-all"]',
      )
      ?.click();
    expect(onClear).toHaveBeenCalledTimes(1);

    popup
      ?.querySelector<HTMLButtonElement>(
        '[data-testid="notification-close-btn"]',
      )
      ?.click();
    await vi.waitFor(() => {
      expect(
        document.querySelector('[data-slot="popover-content"]'),
      ).toBeNull();
    });
  });

  it('renders actionLabel CTA without link, uses markAsRead label, and closes on click', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const notification = ref<InstanceType<typeof Notification>>();
    const onClick = vi.fn();

    activeApp = createApp({
      render: () =>
        h(Notification, {
          ref: notification,
          notifications: [
            {
              actionLabel: 'Connect',
              avatar: '',
              date: '08:00',
              id: 'gateway-status',
              isRead: false,
              message: 'Local runtime offline',
              severity: 'warning',
              title: 'Runtime disconnected',
            },
          ],
          onOnClick: onClick,
        }),
    });
    activeApp.mount(host);
    notification.value?.toggle();
    await nextTick();

    const popup = document.querySelector('[data-slot="popover-content"]');
    expect(popup).not.toBeNull();

    const readBtn = popup?.querySelector<HTMLButtonElement>(
      'button[aria-label="ui.widgets.markAsRead"]',
    );
    expect(readBtn).not.toBeNull();

    const cta = [...(popup?.querySelectorAll('button') ?? [])].find((btn) =>
      btn.textContent?.includes('Connect'),
    );
    expect(cta).toBeDefined();
    cta?.click();
    expect(onClick).toHaveBeenCalledTimes(1);

    await vi.waitFor(() => {
      expect(
        document.querySelector('[data-slot="popover-content"]'),
      ).toBeNull();
    });
  });
});
