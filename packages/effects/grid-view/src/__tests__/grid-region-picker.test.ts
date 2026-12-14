// @vitest-environment happy-dom
import type { DisplayMonitorInfo } from '@operon/sdk';

import { createApp, h, nextTick, ref } from 'vue';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import GridRegionPicker from '../GridRegionPicker.vue';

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
    margin?: number;
    modelValue?: {
      offsetX: number;
      offsetY: number;
      screenHeight: number;
      screenWidth: number;
    };
    monitors?: DisplayMonitorInfo[];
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
          margin: options?.margin ?? 8,
          modelValue: model.value,
          monitors: options?.monitors,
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

  it('applies presets, spans all monitors when All monitors + Full is clicked, and resets off-screen regions', async () => {
    const monitors: DisplayMonitorInfo[] = [
      {
        bounds: { height: 1080, width: 1920, x: 0, y: 0 },
        id: 'DISPLAY1',
        index: 0,
        isPrimary: true,
        name: 'DISPLAY1',
        physicalBounds: { height: 1080, width: 1920, x: 0, y: 0 },
        physicalWorkArea: { height: 1040, width: 1920, x: 0, y: 0 },
        scaleFactor: 1,
        workArea: { height: 1040, width: 1920, x: 0, y: 0 },
      },
      {
        bounds: { height: 1080, width: 1920, x: 1920, y: 0 },
        id: 'DISPLAY2',
        index: 1,
        isPrimary: false,
        name: 'DISPLAY2',
        physicalBounds: { height: 1080, width: 1920, x: 1920, y: 0 },
        physicalWorkArea: { height: 1040, width: 1920, x: 1920, y: 0 },
        scaleFactor: 1,
        workArea: { height: 1040, width: 1920, x: 1920, y: 0 },
      },
    ];

    const { app, updates } = mountPicker({
      columns: 4,
      monitors,
      modelValue: {
        offsetX: 5000,
        offsetY: 0,
        screenHeight: 600,
        screenWidth: 1200,
      },
      rows: 2,
      scaleFactor: 1,
    });
    await nextTick();

    expect(
      document.querySelector(
        '[data-testid="grid-region-out-of-monitors-warn"]',
      ),
    ).not.toBeNull();
    expect(
      document.querySelector(
        '[data-testid="browser-settings-grid-min-width-warn"]',
      ),
    ).not.toBeNull();

    // Reset button (only rendered while out-of-monitors) returns to primary monitor workArea
    document
      .querySelector<HTMLButtonElement>(
        '[data-testid="grid-region-reset-screen"]',
      )
      ?.click();
    await nextTick();
    expect(updates.at(-1)).toEqual({
      monitorIndex: 0,
      offsetX: 0,
      offsetY: 0,
      screenHeight: 1040,
      screenWidth: 1920,
    });

    // Selecting Full under default "all" monitor scope spans both monitors (3840x1040)
    document
      .querySelector<HTMLButtonElement>(
        '[data-testid="grid-region-preset-full"]',
      )
      ?.click();
    await nextTick();
    expect(updates.at(-1)).toEqual({
      monitorIndex: 0,
      offsetX: 0,
      offsetY: 0,
      screenHeight: 1040,
      screenWidth: 3840,
    });
    app.unmount();
  });

  it('warns on effective Chromium DIP width when zoom scale exceeds 1x or OS DPI shrinks cells', async () => {
    const ok1x = mountPicker({
      columns: 3,
      margin: 0,
      modelValue: {
        offsetX: 0,
        offsetY: 0,
        screenHeight: 1032,
        screenWidth: 1920,
      },
      rows: 3,
      scaleFactor: 1,
    });
    await nextTick();
    expect(
      document.querySelector(
        '[data-testid="browser-settings-grid-min-width-warn"]',
      ),
    ).toBeNull();
    ok1x.app.unmount();
    document.body.innerHTML = '';

    const warn15x = mountPicker({
      columns: 3,
      margin: 0,
      modelValue: {
        offsetX: 0,
        offsetY: 0,
        screenHeight: 1032,
        screenWidth: 1920,
      },
      rows: 3,
      scaleFactor: 1.5,
    });
    await nextTick();
    expect(
      document.querySelector(
        '[data-testid="browser-settings-grid-min-width-warn"]',
      ),
    ).not.toBeNull();
    warn15x.app.unmount();
    document.body.innerHTML = '';

    const okCompensated = mountPicker({
      columns: 3,
      margin: 0,
      modelValue: {
        offsetX: 0,
        offsetY: 0,
        screenHeight: 688,
        screenWidth: 1280,
      },
      monitors: [
        {
          bounds: { height: 720, width: 1280, x: 0, y: 0 },
          id: 'DISPLAY1',
          index: 0,
          isPrimary: true,
          name: 'DISPLAY1',
          physicalBounds: { height: 1080, width: 1920, x: 0, y: 0 },
          physicalWorkArea: { height: 1032, width: 1920, x: 0, y: 0 },
          scaleFactor: 1.5,
          workArea: { height: 688, width: 1280, x: 0, y: 0 },
        },
      ],
      rows: 3,
      scaleFactor: 0.75,
    });
    await nextTick();
    expect(
      document.querySelector(
        '[data-testid="browser-settings-grid-min-width-warn"]',
      ),
    ).toBeNull();
    okCompensated.app.unmount();
  });
});
