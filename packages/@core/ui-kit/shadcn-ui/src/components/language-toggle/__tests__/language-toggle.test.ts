import { createApp, h, nextTick } from 'vue';

import { describe, expect, it } from 'vitest';

import { OperonLanguageToggle } from '..';

describe('OperonLanguageToggle', () => {
  const options = [
    { label: 'Tiếng Việt', shortLabel: 'VI', value: 'vi-VN' },
    { label: 'English', shortLabel: 'EN', value: 'en-US' },
  ];

  it('renders short label when enabled and emits selected locale from menu', async () => {
    const emitted: string[] = [];
    const container = document.createElement('div');
    document.body.append(container);
    const app = createApp({
      render: () =>
        h(OperonLanguageToggle, {
          'aria-label': 'Switch language',
          'data-testid': 'test-lang-toggle',
          modelValue: 'vi-VN',
          'onUpdate:modelValue': (val: string) => emitted.push(val),
          options,
          showShortLabel: true,
          triggerSize: 'sm',
        }),
    });
    app.mount(container);
    await nextTick();

    const trigger = container.querySelector(
      '[data-testid="test-lang-toggle"]',
    ) as HTMLButtonElement | null;
    expect(trigger).not.toBeNull();
    expect(trigger?.textContent).toContain('VI');
    expect(trigger?.getAttribute('aria-label')).toBe('Switch language');

    trigger?.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, button: 0 }),
    );
    trigger?.click();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 30));
    await nextTick();

    const enOption = document.querySelector(
      '[data-testid="lang-option-en-US"]',
    ) as HTMLElement | null;
    if (!enOption) {
      throw new Error('missing en-US option in dropdown');
    }
    enOption.click();
    await nextTick();

    expect(emitted).toEqual(['en-US']);
    app.unmount();
    container.remove();
  });
});
