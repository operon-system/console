import type { VxeGridProps } from 'vxe-table';

import { flushPromises, mount } from '@vue/test-utils';
import { effectScope, nextTick, ref } from 'vue';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  OperonVxeFooterMetrics,
  OperonVxeGrid,
  OperonVxeToolbar,
  setupOperonVxeTable,
} from '..';
import { useDelayedLoading } from '../../../composables';

describe('component-level vxe skeleton, always-on thead, and silent refresh', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('suppresses skeleton on fast responses under delay threshold', () => {
    const active = ref(true);
    const scope = effectScope();
    const visible = scope.run(() =>
      useDelayedLoading(active, { delayMs: 120, minDurationMs: 180 }),
    );
    expect(visible).toBeDefined();
    if (!visible) return;

    expect(visible.value).toBe(false);
    vi.advanceTimersByTime(60);
    expect(visible.value).toBe(false);

    active.value = false;
    vi.advanceTimersByTime(200);
    expect(visible.value).toBe(false);
    scope.stop();
  });

  it('activates skeleton after delay and holds minimum duration once shown', () => {
    const active = ref(true);
    const scope = effectScope();
    const visible = scope.run(() =>
      useDelayedLoading(active, { delayMs: 120, minDurationMs: 180 }),
    );
    expect(visible).toBeDefined();
    if (!visible) return;

    vi.advanceTimersByTime(125);
    expect(visible.value).toBe(true);

    active.value = false;
    expect(visible.value).toBe(true);

    // 5ms already elapsed since shownAt (120ms -> 125ms), so 175ms remain of 180ms
    vi.advanceTimersByTime(170);
    expect(visible.value).toBe(true);

    vi.advanceTimersByTime(10);
    expect(visible.value).toBe(false);
    scope.stop();
  });

  it('renders real thead from frame zero across initial loading and empty states', async () => {
    const initialLoading = ref(true);
    const options = ref<VxeGridProps<any>>({
      columns: [
        { type: 'checkbox', width: 44 },
        { field: 'name', title: 'Profile', width: 200 },
        { field: 'status', title: 'Status', width: 120 },
      ],
      data: [],
      loading: false,
      size: 'mini',
    });

    const wrapper = mount(
      {
        components: { OperonVxeFooterMetrics, OperonVxeGrid },
        setup() {
          return { initialLoading, options };
        },
        template: `
          <OperonVxeGrid
            :initial-loading="initialLoading"
            :options="options"
            :skeleton-delay-ms="120"
            :skeleton-rows="4"
          >
            <template #toolbar>
              <div data-testid="persistent-toolbar">toolbar</div>
            </template>
            <template #empty>
              <div data-testid="empty-content">no data</div>
            </template>
            <template #footer>
              <OperonVxeFooterMetrics
                :initial-loading="initialLoading"
                :items="[{ key: 'total', label: 'Total', value: 0 }]"
              />
            </template>
          </OperonVxeGrid>
        `,
      },
      {
        global: {
          plugins: [
            {
              install(testApp) {
                setupOperonVxeTable(testApp);
              },
            },
          ],
        },
      },
    );

    await flushPromises();
    await nextTick();

    expect(wrapper.find('[data-testid="persistent-toolbar"]').exists()).toBe(
      true,
    );
    expect(wrapper.find('thead').text()).toContain('Profile');
    expect(wrapper.find('thead').text()).toContain('Status');
    expect(wrapper.find('[data-testid="empty-content"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="vxe-grid-skeleton"]').exists()).toBe(
      false,
    );
    expect(
      wrapper.find('[data-testid="metric-footer-total-skeleton"]').exists(),
    ).toBe(true);

    vi.advanceTimersByTime(130);
    await nextTick();

    expect(wrapper.find('thead').text()).toContain('Profile');
    expect(wrapper.findAll('[data-testid="vxe-grid-skeleton"]')).toHaveLength(
      1,
    );

    // Refreshing while rows have not yet loaded or when empty never mounts blocking overlay
    options.value = { ...options.value, loading: true };
    await nextTick();
    expect(wrapper.find('[data-testid="vxe-grid-loading"]').exists()).toBe(
      false,
    );

    initialLoading.value = false;
    vi.advanceTimersByTime(200);
    await flushPromises();

    expect(wrapper.find('thead').text()).toContain('Profile');
    expect(wrapper.find('[data-testid="vxe-grid-skeleton"]').exists()).toBe(
      false,
    );
    expect(wrapper.findAll('[data-testid="empty-content"]')).toHaveLength(1);
    expect(wrapper.find('[data-testid="vxe-grid-loading"]').exists()).toBe(
      false,
    );
    expect(
      wrapper.find('[data-testid="metric-footer-total-skeleton"]').exists(),
    ).toBe(false);

    wrapper.unmount();
  });

  it('keeps rows live and unmasked without overlay when refreshing via right toolbar', async () => {
    const refreshDeferred = ref<(() => void) | null>(null);
    const onRefresh = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          refreshDeferred.value = resolve;
        }),
    );

    const wrapper = mount(
      {
        components: { OperonVxeGrid, OperonVxeToolbar },
        setup() {
          return { onRefresh };
        },
        template: `
          <OperonVxeGrid
            :initial-loading="false"
            :options="{
              columns: [{ field: 'name', title: 'Name' }],
              data: [{ id: '1', name: 'Live Row' }],
              loading: true,
            }"
          >
            <template #toolbar>
              <OperonVxeToolbar :on-refresh="onRefresh" />
            </template>
          </OperonVxeGrid>
        `,
      },
      {
        global: {
          plugins: [
            {
              install(testApp) {
                setupOperonVxeTable(testApp);
              },
            },
          ],
        },
      },
    );

    await flushPromises();
    await nextTick();

    expect(wrapper.find('[data-testid="vxe-grid-loading"]').exists()).toBe(
      false,
    );
    expect(wrapper.find('.vxe-loading').exists()).toBe(false);
    expect(wrapper.find('tbody').text()).toContain('Live Row');

    const refreshBtn = wrapper.find('[data-testid="vxe-toolbar-refresh"]');
    await refreshBtn.trigger('click');
    await nextTick();

    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(refreshBtn.attributes('aria-busy')).toBe('true');
    expect(refreshBtn.find('svg').classes()).toContain('animate-spin');

    refreshDeferred.value?.();
    await flushPromises();
    await nextTick();

    expect(refreshBtn.attributes('aria-busy')).toBe('false');
    wrapper.unmount();
  });
});
