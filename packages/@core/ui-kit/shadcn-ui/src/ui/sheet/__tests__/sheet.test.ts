// @vitest-environment happy-dom
import type { App } from 'vue';

import { computed, createApp, defineComponent, h, nextTick } from 'vue';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { Sheet, SheetContent, SheetDescription, SheetTitle } from '../index';

vi.mock('@operon-core/composables', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    useScrollLock: () =>
      computed({
        get: () => false,
        set: () => {},
      }),
  };
});

let activeApp: App | undefined;

afterEach(() => {
  activeApp?.unmount();
  activeApp = undefined;
  document.body.innerHTML = '';
});

describe('shadcn Sheet overlay & z-index layering', () => {
  it('renders SheetOverlay automatically from root open context when :open and modal are omitted', async () => {
    const Consumer = defineComponent(
      () => () =>
        h(
          Sheet,
          { open: true },
          {
            default: () =>
              h(
                SheetContent,
                { zIndex: 54 },
                {
                  default: () => [
                    h(SheetTitle, null, { default: () => 'Tasks' }),
                    h(SheetDescription, null, { default: () => 'Details' }),
                  ],
                },
              ),
          },
        ),
    );

    const host = document.createElement('div');
    document.body.append(host);
    activeApp = createApp(Consumer);
    activeApp.mount(host);
    await nextTick();
    await nextTick();

    const overlay = document.body.querySelector(
      '[data-slot="sheet-overlay"]',
    ) as HTMLElement | null;
    const content = document.body.querySelector(
      '[data-slot="sheet-content"]',
    ) as HTMLElement | null;

    expect(overlay).toBeInstanceOf(HTMLElement);
    expect(content).toBeInstanceOf(HTMLElement);
    expect(overlay?.style.zIndex).toBe('53');
    expect(content?.style.zIndex).toBe('54');
  });

  it('omits SheetOverlay when modal is explicitly false', async () => {
    const Consumer = defineComponent(
      () => () =>
        h(
          Sheet,
          { open: true },
          {
            default: () =>
              h(
                SheetContent,
                { modal: false },
                {
                  default: () => [
                    h(SheetTitle, null, { default: () => 'Non-modal' }),
                    h(SheetDescription, null, { default: () => 'Body' }),
                  ],
                },
              ),
          },
        ),
    );

    const host = document.createElement('div');
    document.body.append(host);
    activeApp = createApp(Consumer);
    activeApp.mount(host);
    await nextTick();
    await nextTick();

    const overlay = document.body.querySelector('[data-slot="sheet-overlay"]');
    expect(overlay).toBeNull();
  });
});
