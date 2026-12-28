import { createApp, h, nextTick } from 'vue';

import { describe, expect, it } from 'vitest';

import { OperonThemeToggleButton } from '..';

describe('OperonThemeToggleButton', () => {
  it('forwards aria-label, title, and data-testid and toggles modelValue without view transitions', async () => {
    const emitted: boolean[] = [];
    const container = document.createElement('div');
    document.body.append(container);
    const app = createApp({
      render: () =>
        h(OperonThemeToggleButton, {
          'aria-label': 'Toggle light/dark theme',
          'data-testid': 'test-theme-toggle',
          modelValue: false,
          'onUpdate:modelValue': (val: boolean) => emitted.push(val),
        }),
    });
    app.mount(container);
    await nextTick();

    const btn = container.querySelector(
      '[data-testid="test-theme-toggle"]',
    ) as HTMLButtonElement | null;
    expect(btn).not.toBeNull();
    expect(btn?.getAttribute('aria-label')).toBe('Toggle light/dark theme');
    expect(btn?.getAttribute('title')).toBe('Toggle light/dark theme');

    btn?.click();
    await nextTick();
    expect(emitted).toEqual([true]);

    app.unmount();
    container.remove();
  });
});
