import { createApp, h, nextTick, ref } from 'vue';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import GridRegionPicker from '../grid-region-picker.vue';

function createPointerEvent(
  type: string,
  opts: { clientX: number; clientY: number },
): Event {
  const ev = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: opts.clientX,
    clientY: opts.clientY,
  });
  Object.defineProperty(ev, 'pointerId', { configurable: true, value: 1 });
  return ev;
}

describe('gridRegionPicker', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  function mountPicker(options?: {
    columns?: number;
    gridMode?: 'auto' | 'fixed';
    modelValue?: {
      offsetX: number;
      offsetY: number;
      screenHeight: number;
      screenWidth: number;
    };
    rows?: number;
    scaleFactor?: number;
  }) {
    const host = document.createElement('div');
    document.body.append(host);
    const updates: Array<{
      offsetX: number;
      offsetY: number;
      screenHeight: number;
      screenWidth: number;
    }> = [];
    const model = ref(
      options?.modelValue ?? {
        offsetX: 0,
        offsetY: 0,
        screenHeight: 1080,
        screenWidth: 1920,
      },
    );

    const app = createApp({
      render() {
        return h(GridRegionPicker, {
          columns: options?.columns ?? 3,
          gridMode: options?.gridMode ?? 'fixed',
          margin: 8,
          modelValue: model.value,
          'onUpdate:modelValue': (next) => {
            model.value = next;
            updates.push(next);
          },
          rows: options?.rows ?? 2,
          scaleFactor: options?.scaleFactor ?? 1,
        });
      },
    });
    app.mount(host);
    return { app, model, updates };
  }

  function mockCanvasRect() {
    const canvas = document.querySelector(
      '[data-testid="grid-region-canvas"]',
    ) as HTMLElement;
    canvas.getBoundingClientRect = () =>
      ({
        bottom: 540,
        height: 540,
        left: 0,
        right: 960,
        toJSON: () => ({}),
        top: 0,
        width: 960,
        x: 0,
        y: 0,
      }) as DOMRect;
    canvas.setPointerCapture = vi.fn();
    canvas.releasePointerCapture = vi.fn();
    return canvas;
  }

  it('normalizes inverse bottom-right to top-left drag and clamps minimum region size', async () => {
    const { app, updates } = mountPicker();
    await nextTick();
    const canvas = mockCanvasRect();

    // Inverse drag: (500, 300) client => (1000, 600) screen, up-left to (150, 90) client => (300, 180) screen
    canvas.dispatchEvent(
      createPointerEvent('pointerdown', { clientX: 500, clientY: 300 }),
    );
    canvas.dispatchEvent(
      createPointerEvent('pointermove', { clientX: 150, clientY: 90 }),
    );
    canvas.dispatchEvent(
      createPointerEvent('pointerup', { clientX: 150, clientY: 90 }),
    );
    await nextTick();

    expect(updates).toHaveLength(1);
    expect(updates[0]).toEqual({
      monitorIndex: 0,
      offsetX: 300,
      offsetY: 180,
      screenHeight: 420,
      screenWidth: 700,
    });

    // Tiny drag (20x20 screen units, >12px client drag threshold) clamps to min 360x260
    canvas.dispatchEvent(
      createPointerEvent('pointerdown', { clientX: 100, clientY: 100 }),
    );
    canvas.dispatchEvent(
      createPointerEvent('pointermove', { clientX: 118, clientY: 110 }),
    );
    canvas.dispatchEvent(
      createPointerEvent('pointerup', { clientX: 118, clientY: 110 }),
    );
    await nextTick();

    expect(updates).toHaveLength(2);
    expect(updates[1]?.screenWidth).toBeGreaterThanOrEqual(360);
    expect(updates[1]?.screenHeight).toBeGreaterThanOrEqual(260);
    app.unmount();
  });

  it('ignores accidental micro-clicks under 12px without overwriting region', async () => {
    const { app, updates } = mountPicker();
    await nextTick();
    const canvas = mockCanvasRect();

    canvas.dispatchEvent(
      createPointerEvent('pointerdown', { clientX: 200, clientY: 200 }),
    );
    canvas.dispatchEvent(
      createPointerEvent('pointermove', { clientX: 204, clientY: 203 }),
    );
    canvas.dispatchEvent(
      createPointerEvent('pointerup', { clientX: 204, clientY: 203 }),
    );
    await nextTick();

    expect(updates).toHaveLength(0);
    app.unmount();
  });

  it('applies presets, warns on narrow slots, and shows reset button for off-screen regions', async () => {
    const { app, updates } = mountPicker({
      columns: 4,
      modelValue: {
        offsetX: 2400,
        offsetY: 0,
        screenHeight: 600,
        screenWidth: 1200,
      },
      rows: 2,
      scaleFactor: 1,
    });
    await nextTick();

    expect(
      document.querySelector('[data-testid="browser-settings-grid-min-width-warn"]'),
    ).not.toBeNull();
    const resetBtn = document.querySelector(
      '[data-testid="grid-region-reset-screen"]',
    ) as HTMLButtonElement | null;
    expect(resetBtn).not.toBeNull();

    const leftPreset = document.querySelector(
      '[data-testid="grid-region-preset-left"]',
    ) as HTMLButtonElement;
    leftPreset.click();
    await nextTick();

    expect(updates.at(-1)?.screenWidth).toBe(
      Math.max(360, Math.floor(Math.max(320, Math.round(window.screen.availWidth || 1920)) / 2)),
    );

    resetBtn?.click();
    await nextTick();
    expect(updates.at(-1)).toEqual({
      monitorIndex: 0,
      offsetX: 0,
      offsetY: 0,
      screenHeight: Math.max(240, Math.round(window.screen.availHeight || 1080)),
      screenWidth: Math.max(320, Math.round(window.screen.availWidth || 1920)),
    });
    app.unmount();
  });
});
