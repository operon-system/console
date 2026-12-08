import { effectScope, nextTick, ref } from 'vue';

import {
  createWorkbenchService,
  useStatusBarItems,
} from '@operon-core/vscode-layout';

import { describe, expect, it, vi } from 'vitest';

const daemonStatus = ref<'checking' | 'healthy' | 'unreachable'>('unreachable');
const retryCount = ref(0);
const runningCount = ref(0);
const totalActiveCount = ref(0);
const checkNow = vi.fn();
const openDrawer = vi.fn();
const push = vi.fn();
const activeWorkspace = ref<null | { id: string; name: string; slug: string }>({
  id: 'local-default',
  name: 'Local Workspace',
  slug: 'local',
});
const version = ref('2.1.0');

vi.mock('vue-router', () => ({
  useRouter: () => ({ push }),
}));

vi.mock('@operon/kernel', () => ({
  useBackgroundTasks: () => ({
    openDrawer,
    runningCount,
    totalActiveCount,
  }),
  useDaemonHeartbeat: () => ({
    checkNow,
    retryCount,
    status: daemonStatus,
  }),
}));

vi.mock('#/store/workspace', () => ({
  useWorkspaceStore: () => ({
    activeWorkspace: activeWorkspace.value,
  }),
}));

vi.mock('#/composables/use-app-version', () => ({
  useAppVersion: () => ({ version }),
}));

vi.mock('#/locales', () => ({
  $t: (key: string) => key,
}));

const { useShellStatusItems } = await import('../use-shell-status-items');

describe('useShellStatusItems', () => {
  it('registers left and right shell status items and cleans up on scope stop', async () => {
    const svc = createWorkbenchService({ isDesktop: true });
    const left = useStatusBarItems('left', svc.contextKeys);
    const right = useStatusBarItems('right', svc.contextKeys);

    const scope = effectScope();
    scope.run(() => {
      useShellStatusItems();
    });

    expect(left.value.map((item) => item.id)).toEqual(['daemon-status']);
    expect(right.value.map((item) => item.id)).toEqual([
      'app-version',
      'active-workspace',
    ]);

    expect(left.value[0]?.tone).toBe('warning');
    expect(right.value[0]?.text).toBe('v2.1.0');
    expect(right.value[1]?.text).toBe('Local Workspace');

    daemonStatus.value = 'healthy';
    runningCount.value = 2;
    totalActiveCount.value = 3;
    version.value = '';
    await nextTick();

    expect(left.value.map((item) => item.id)).toEqual([
      'daemon-status',
      'background-tasks',
    ]);
    expect(left.value[0]?.tone).toBe('success');
    expect(left.value[1]?.badgeCount).toBe(3);
    expect(left.value[1]?.tone).toBe('info');
    expect(right.value.map((item) => item.id)).toEqual(['active-workspace']);

    left.value[0]?.onClick?.();
    expect(checkNow).toHaveBeenCalledTimes(1);
    expect(openDrawer).not.toHaveBeenCalled();

    left.value[1]?.onClick?.();
    expect(openDrawer).toHaveBeenCalledTimes(1);

    totalActiveCount.value = 0;
    await nextTick();
    expect(left.value.map((item) => item.id)).toEqual(['daemon-status']);

    scope.stop();
    expect(left.value).toEqual([]);
    expect(right.value).toEqual([]);
  });
});
