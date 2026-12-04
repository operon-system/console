import { effectScope, nextTick, ref } from 'vue';

import { describe, expect, it } from 'vitest';

import { createWorkbenchService } from '../context/workbench-context';
import {
  registerStatusBarItem,
  useStatusBarItem,
  useStatusBarItems,
} from '../registry/status-bar-registry';

describe('status-bar-registry', () => {
  it('sorts left items descending and right items ascending by priority', () => {
    const svc = createWorkbenchService();
    const left = useStatusBarItems('left', svc.contextKeys);
    const right = useStatusBarItems('right', svc.contextKeys);

    const disposers = [
      registerStatusBarItem({
        alignment: 'left',
        id: 'left-low',
        priority: 10,
        text: 'Low',
      }),
      registerStatusBarItem({
        alignment: 'left',
        id: 'left-high',
        priority: 100,
        text: 'High',
      }),
      registerStatusBarItem({
        alignment: 'right',
        id: 'right-low',
        priority: 10,
        text: 'R-Low',
      }),
      registerStatusBarItem({
        alignment: 'right',
        id: 'right-high',
        priority: 100,
        text: 'R-High',
      }),
    ];

    try {
      expect(left.value.map((item) => item.id)).toEqual([
        'left-high',
        'left-low',
      ]);
      expect(right.value.map((item) => item.id)).toEqual([
        'right-low',
        'right-high',
      ]);
    } finally {
      for (const dispose of disposers) {
        dispose();
      }
    }
  });

  it('upserts by id and filters reactively with when predicate', () => {
    const svc = createWorkbenchService({ isDesktop: false });
    const isDesktop = ref(false);
    const dynamicSvc = createWorkbenchService({ isDesktop });
    const left = useStatusBarItems('left', dynamicSvc.contextKeys);

    const d1 = registerStatusBarItem({
      alignment: 'left',
      id: 'item-a',
      priority: 50,
      text: 'v1',
    });
    const d2 = registerStatusBarItem({
      alignment: 'left',
      id: 'item-a',
      priority: 50,
      text: 'v2',
    });
    const d3 = registerStatusBarItem({
      alignment: 'left',
      id: 'desktop-only',
      priority: 40,
      text: 'Desktop',
      when: (ctx) => ctx.isDesktop,
    });

    try {
      expect(left.value.map((item) => `${item.id}:${item.text}`)).toEqual([
        'item-a:v2',
      ]);

      // Disposing the overwritten registration must not remove the newer item
      d1();
      expect(left.value.map((item) => item.id)).toEqual(['item-a']);

      isDesktop.value = true;
      expect(left.value.map((item) => item.id)).toEqual([
        'item-a',
        'desktop-only',
      ]);
      expect(svc.contextKeys.value.isDesktop).toBe(false);
    } finally {
      d2();
      d3();
    }
  });

  it('tracks reactive items with useStatusBarItem and disposes on scope stop', async () => {
    const svc = createWorkbenchService();
    const right = useStatusBarItems('right', svc.contextKeys);
    const label = ref('Initial');
    const show = ref(true);

    const scope = effectScope();
    scope.run(() => {
      useStatusBarItem(() =>
        show.value
          ? {
              alignment: 'right',
              id: 'scoped-item',
              priority: 25,
              text: label.value,
            }
          : null,
      );
    });

    expect(right.value.map((item) => item.text)).toEqual(['Initial']);

    label.value = 'Updated';
    await nextTick();
    expect(right.value.map((item) => item.text)).toEqual(['Updated']);

    show.value = false;
    await nextTick();
    expect(right.value).toEqual([]);

    show.value = true;
    await nextTick();
    expect(right.value.map((item) => item.text)).toEqual(['Updated']);

    scope.stop();
    expect(right.value).toEqual([]);
  });
});
