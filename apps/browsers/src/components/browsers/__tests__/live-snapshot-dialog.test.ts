import { createApp, h, ref } from 'vue';

import { createPinia } from 'pinia';
import { describe, expect, it, vi } from 'vitest';

import LiveSnapshotDialog from '../live-snapshot-dialog.vue';

const mockCaptureProfileScreenshot = vi.fn();
const mockOperateProfileTab = vi.fn();
const mockStoreItems = ref([
  {
    createdAt: '2026-01-01T00:00:00Z',
    debuggingPort: 9222,
    extensions: [],
    groupName: 'default',
    id: 'prf_snap_1',
    isDefault: false,
    isRunning: true,
    name: 'Snap Profile 1',
    startupFlags: [],
    tags: [],
    updatedAt: '2026-01-01T00:00:00Z',
    workspaceId: 'local-default',
    wsUrl: 'ws://127.0.0.1:9222/devtools/browser/1',
  },
]);

vi.mock('../../../locales', () => ({
  $t: (key: string) => key,
}));

vi.mock('../../../stores/browsers', () => ({
  useBrowsersStore: () => ({
    captureProfileScreenshot: mockCaptureProfileScreenshot,
    items: mockStoreItems.value,
    operateProfileTab: mockOperateProfileTab,
  }),
}));

vi.mock('@operon/common-ui', () => ({
  EmptyState: { template: '<div />' },
}));

vi.mock('@operon-core/shadcn-ui', () => ({
  Badge: { template: '<span><slot /></span>' },
  Button: {
    emits: ['click'],
    props: ['disabled', 'ariaLabel', 'title'],
    template:
      '<button type="button" :disabled="disabled" :aria-label="ariaLabel" @click="$emit(\'click\')"><slot /></button>',
  },
  Dialog: {
    props: ['open'],
    template: '<div v-if="open"><slot /></div>',
  },
  DialogContent: { template: '<div><slot /></div>' },
  DialogDescription: { template: '<p><slot /></p>' },
  DialogFooter: { template: '<div><slot /></div>' },
  DialogHeader: { template: '<div><slot /></div>' },
  DialogTitle: { template: '<h2><slot /></h2>' },
  Spinner: { template: '<span>spinner</span>' },
}));

describe('liveSnapshotDialog cache & fresh capture handling', () => {
  it('fetches fresh screenshot on reopen and updates without stale retention', async () => {
    mockCaptureProfileScreenshot
      .mockResolvedValueOnce({
        browserId: 'prf_snap_1',
        capturedAt: '2026-12-14T10:00:00Z',
        dataUrl: 'data:image/jpeg;base64,FIRST_SHOT',
        format: 'jpeg',
        height: 720,
        targetId: 't1',
        width: 1280,
      })
      .mockResolvedValueOnce({
        browserId: 'prf_snap_1',
        capturedAt: '2026-12-14T10:00:05Z',
        dataUrl: 'data:image/jpeg;base64,SECOND_SHOT',
        format: 'jpeg',
        height: 720,
        targetId: 't1',
        width: 1280,
      })
      .mockResolvedValueOnce({
        browserId: 'prf_snap_1',
        capturedAt: '2026-12-14T10:00:10Z',
        dataUrl: 'data:image/jpeg;base64,THIRD_SHOT',
        format: 'jpeg',
        height: 720,
        targetId: 't1',
        width: 1280,
      });

    const open = ref(true);
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({
      render: () =>
        h(LiveSnapshotDialog, {
          'onUpdate:open': (val: boolean) => {
            open.value = val;
          },
          open: open.value,
          targets: mockStoreItems.value as any,
        }),
    });
    app.use(createPinia());
    app.mount(host);

    await vi.waitFor(() => {
      expect(host.querySelector('img')?.getAttribute('src')).toBe(
        'data:image/jpeg;base64,FIRST_SHOT',
      );
    });
    expect(mockCaptureProfileScreenshot).toHaveBeenCalledTimes(1);

    const refreshBtn = host.querySelector<HTMLButtonElement>(
      'button[aria-label="common.refresh"]',
    );
    refreshBtn?.click();
    await vi.waitFor(() => {
      expect(host.querySelector('img')?.getAttribute('src')).toBe(
        'data:image/jpeg;base64,SECOND_SHOT',
      );
    });
    expect(mockCaptureProfileScreenshot).toHaveBeenCalledTimes(2);

    open.value = false;
    await vi.waitFor(() => {
      expect(host.querySelector('img')).toBeNull();
    });
    open.value = true;
    await vi.waitFor(() => {
      expect(host.querySelector('img')?.getAttribute('src')).toBe(
        'data:image/jpeg;base64,THIRD_SHOT',
      );
    });
    expect(mockCaptureProfileScreenshot).toHaveBeenCalledTimes(3);

    app.unmount();
    host.remove();
  });
});
