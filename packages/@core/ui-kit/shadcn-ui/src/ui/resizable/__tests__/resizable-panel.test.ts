// @vitest-environment happy-dom
import type { App } from 'vue';

import { createApp, defineComponent, h, nextTick, ref } from 'vue';

import { afterEach, describe, expect, it } from 'vitest';

import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '../../input-group';
import { ResizablePanel, ResizablePanelGroup } from '../index';

let activeApp: App | undefined;

afterEach(() => {
  activeApp?.unmount();
  activeApp = undefined;
  document.body.innerHTML = '';
});

describe('ResizablePanel expose() & InputGroup layout', () => {
  it('mounts ResizablePanel without calling expose() twice per setup()', async () => {
    const warnings: string[] = [];
    const panelRef = ref<InstanceType<typeof ResizablePanel> | null>(null);

    const Consumer = defineComponent({
      setup() {
        return () =>
          h(
            ResizablePanelGroup,
            { direction: 'horizontal' },
            {
              default: () => [
                h(
                  ResizablePanel,
                  { defaultSize: 30, ref: panelRef },
                  { default: () => 'Left' },
                ),
                h(
                  ResizablePanel,
                  { defaultSize: 70 },
                  { default: () => 'Right' },
                ),
              ],
            },
          );
      },
    });

    const host = document.createElement('div');
    document.body.append(host);
    activeApp = createApp(Consumer);
    activeApp.config.warnHandler = (msg) => {
      warnings.push(msg);
    };
    activeApp.mount(host);
    await nextTick();

    expect(
      warnings.filter((w) => w.includes('expose() should be called only once')),
    ).toEqual([]);
    expect(typeof panelRef.value?.collapse).toBe('function');
    expect(typeof panelRef.value?.expand).toBe('function');
    expect(typeof panelRef.value?.getSize).toBe('function');
    expect(typeof panelRef.value?.resize).toBe('function');
  });

  it('keeps InputGroup inline-start/end addons out of absolute overlap', async () => {
    const Consumer = defineComponent(
      () => () =>
        h(InputGroup, null, {
          default: () => [
            h(
              InputGroupAddon,
              { align: 'inline-start' },
              { default: () => 'S' },
            ),
            h(InputGroupInput, { placeholder: 'Filter tasks...' }),
            h(InputGroupAddon, { align: 'inline-end' }, { default: () => '/' }),
          ],
        }),
    );

    const host = document.createElement('div');
    document.body.append(host);
    activeApp = createApp(Consumer);
    activeApp.mount(host);
    await nextTick();

    const startAddon = host.querySelector('[data-align="inline-start"]');
    const endAddon = host.querySelector('[data-align="inline-end"]');
    const input = host.querySelector('[data-slot="input-group-control"]');

    expect(startAddon?.className).not.toContain('absolute');
    expect(endAddon?.className).not.toContain('absolute');
    expect(input?.tagName).toBe('INPUT');
  });
});
