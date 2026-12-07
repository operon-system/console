import { createApp, h, nextTick, ref } from 'vue';

import { ELEMENT_ID_SECONDARY_SIDEBAR_SLOT } from '@operon/constants';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { getSecondarySidebarBridge } from '../bridge';
import SecondarySidebarHost from '../SecondarySidebarHost.vue';
import SecondarySidebarPortal from '../SecondarySidebarPortal.vue';
import SecondarySidebarSection from '../SecondarySidebarSection.vue';

describe('secondary-sidebar slot & portal', () => {
  afterEach(() => {
    const bridge = getSecondarySidebarBridge();
    bridge.hostController.value = null;
    bridge.targetMounted.value = false;
    bridge.fallbackOpen.value = false;
    document.body.innerHTML = '';
  });

  it('teleports custom screen content into SecondarySidebarHost when host & target are mounted', async () => {
    const bridge = getSecondarySidebarBridge();
    const isOpen = ref(true);
    bridge.hostController.value = {
      close: () => {
        isOpen.value = false;
      },
      isOpen: () => isOpen.value,
      open: () => {
        isOpen.value = true;
      },
      toggle: () => {
        isOpen.value = !isOpen.value;
      },
    };

    const contentChanges: boolean[] = [];
    const portalMounted = ref(true);

    const root = document.createElement('div');
    document.body.append(root);

    const app = createApp({
      render: () =>
        h('div', [
          h(SecondarySidebarHost, {
            onContentChange: (val: boolean) => contentChanges.push(val),
          }),
          portalMounted.value
            ? h(
                SecondarySidebarPortal,
                { open: isOpen.value, title: 'Live Panel' },
                {
                  default: () =>
                    h('div', { 'data-testid': 'custom-slot' }, 'Custom Panel'),
                },
              )
            : null,
        ]),
    });
    app.mount(root);
    await nextTick();
    await nextTick();

    const slotHost = root.querySelector(
      `#${ELEMENT_ID_SECONDARY_SIDEBAR_SLOT}`,
    );
    expect(slotHost).not.toBeNull();
    expect(bridge.targetMounted.value).toBe(true);
    expect(
      slotHost?.querySelector('[data-testid="custom-slot"]')?.textContent,
    ).toBe('Custom Panel');

    portalMounted.value = false;
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(slotHost?.querySelector('[data-testid="custom-slot"]')).toBeNull();
    expect(contentChanges.at(-1)).toBe(false);

    app.unmount();
    expect(bridge.targetMounted.value).toBe(false);
  });

  it('renders right Sheet fallback when no shell host controller is registered', async () => {
    const open = ref(false);
    const root = document.createElement('div');
    document.body.append(root);

    const app = createApp({
      render: () =>
        h(
          SecondarySidebarPortal,
          {
            'onUpdate:open': (val: boolean) => {
              open.value = val;
            },
            open: open.value,
            title: 'Standalone Panel',
          },
          {
            default: () =>
              h(
                'div',
                { 'data-testid': 'standalone-slot' },
                'Standalone Content',
              ),
          },
        ),
    });
    app.mount(root);
    await nextTick();

    expect(
      document.body.querySelector(
        '[data-testid="secondary-sidebar-fallback-sheet"]',
      ),
    ).toBeNull();

    open.value = true;
    await nextTick();
    await nextTick();

    const sheet = document.body.querySelector(
      '[data-testid="secondary-sidebar-fallback-sheet"]',
    );
    expect(sheet).not.toBeNull();
    expect(sheet?.textContent).toContain('Standalone Panel');
    expect(sheet?.textContent).toContain('Standalone Content');

    app.unmount();
  });

  it('toggles widget content consistently without triggering on #actions clicks', async () => {
    const onAction = vi.fn();
    const root = document.createElement('div');
    document.body.append(root);

    const app = createApp({
      render: () =>
        h(
          SecondarySidebarSection,
          { title: 'Active Sessions' },
          {
            actions: () =>
              h(
                'button',
                {
                  'data-testid': 'section-action-btn',
                  onClick: onAction,
                  type: 'button',
                },
                'Refresh',
              ),
            default: () =>
              h('div', { 'data-testid': 'section-body' }, 'Running items'),
          },
        ),
    });
    app.mount(root);
    await nextTick();

    const trigger = root.querySelector<HTMLButtonElement>(
      '[data-slot="collapsible-trigger"]',
    );
    expect(trigger?.getAttribute('aria-expanded')).toBe('true');
    expect(
      root.querySelector('[data-testid="section-body"]')?.textContent,
    ).toBe('Running items');

    const actionBtn = root.querySelector<HTMLButtonElement>(
      '[data-testid="section-action-btn"]',
    );
    actionBtn?.click();
    await nextTick();
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(trigger?.getAttribute('aria-expanded')).toBe('true');

    trigger?.click();
    await nextTick();
    expect(trigger?.getAttribute('aria-expanded')).toBe('false');

    app.unmount();
  });
});
