// @vitest-environment happy-dom
import { createApp, h, nextTick } from 'vue';

import { Spinner } from '@operon-core/shadcn-ui';

import { afterEach, describe, expect, it, vi } from 'vitest';

import CheckUpdates from '../check-updates/check-updates.vue';

describe('shared Spinner export and CheckUpdates timers', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('exports inline Loader2Icon Spinner instead of full-screen overlay OperonSpinner', () => {
    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({
      render: () => h(Spinner, { class: 'inline-test' }),
    });
    app.mount(host);

    const svg = host.querySelector('svg[role="status"]');
    expect(svg).not.toBeNull();
    expect(svg?.classList.contains('animate-spin')).toBe(true);
    expect(host.querySelector('.size-full.fixed')).toBeNull();

    app.unmount();
  });

  it('clears prior interval when CheckUpdates restarts on visibilitychange', async () => {
    vi.useFakeTimers();
    const clearIntervalSpy = vi.spyOn(globalThis, 'clearInterval');
    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({
      render: () => h(CheckUpdates, { checkUpdatesInterval: 1 }),
    });
    app.mount(host);
    await nextTick();

    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => true,
    });
    document.dispatchEvent(new Event('visibilitychange'));

    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => false,
    });
    document.dispatchEvent(new Event('visibilitychange'));
    await Promise.resolve();
    await nextTick();

    expect(clearIntervalSpy).toHaveBeenCalled();

    app.unmount();
  });
});
