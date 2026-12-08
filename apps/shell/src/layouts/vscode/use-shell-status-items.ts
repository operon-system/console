import type { StatusBarTone } from '@operon-core/vscode-layout';

import { useRouter } from 'vue-router';

import { useBackgroundTasks, useDaemonHeartbeat } from '@operon/kernel';

import { useStatusBarItem } from '@operon-core/vscode-layout';

import { Activity, Building2, ListTodo, Tag } from '@lucide/vue';

import { useAppVersion } from '#/composables/use-app-version';
import { $t } from '#/locales';
import { useWorkspaceStore } from '#/store/workspace';

/**
 * Registers shell runtime status items in the workbench status bar.
 */
export function useShellStatusItems(): void {
  const router = useRouter();
  const daemon = useDaemonHeartbeat({ autoStart: false });
  const backgroundTasks = useBackgroundTasks();
  const workspaceStore = useWorkspaceStore();
  const { version } = useAppVersion();

  useStatusBarItem(() => {
    const status = daemon.status.value;
    let text = $t('page.overview.daemonUnreachable');
    let tone: StatusBarTone = 'warning';

    if (status === 'healthy') {
      text = $t('page.overview.daemonHealthy');
      tone = 'success';
    } else if (status === 'checking') {
      text = $t('page.overview.daemonChecking');
      tone = 'default';
    } else if (daemon.retryCount.value > 0) {
      text = `${text} (#${daemon.retryCount.value})`;
    }

    return {
      alignment: 'left',
      ariaLabel: `${$t('page.overview.daemonStatus')}: ${text} — ${$t('page.overview.recheckDaemon')}`,
      icon: Activity,
      id: 'daemon-status',
      live: true,
      onClick: () => {
        void daemon.checkNow(true);
      },
      priority: 200,
      spinning: status === 'checking',
      text,
      tone,
      tooltip: `${$t('page.overview.daemonStatus')}: ${text}`,
    };
  });

  useStatusBarItem(() => {
    const running = backgroundTasks.runningCount.value;
    const total = backgroundTasks.totalActiveCount.value;

    if (total === 0) {
      return null;
    }

    return {
      alignment: 'left',
      ariaLabel: `${$t('page.backgroundTasks.title')} (${total})`,
      badgeCount: total,
      icon: ListTodo,
      id: 'background-tasks',
      onClick: () => backgroundTasks.openDrawer(),
      priority: 100,
      spinning: running > 0,
      text: $t('page.backgroundTasks.title'),
      tone: running > 0 ? 'info' : 'default',
      tooltip: $t('page.backgroundTasks.title'),
    };
  });

  useStatusBarItem(() => {
    const workspace = workspaceStore.activeWorkspace;
    const name = workspace?.name || $t('page.workspace.not_selected');

    return {
      alignment: 'right',
      ariaLabel: `${$t('page.workspace.title')}: ${name}`,
      icon: Building2,
      id: 'active-workspace',
      onClick: () => {
        void router.push('/workspaces');
      },
      priority: 200,
      text: name,
      tone: 'default',
      tooltip: workspace
        ? `${workspace.name} (${workspace.slug})`
        : $t('page.workspace.title'),
    };
  });

  useStatusBarItem(() => {
    if (!version.value) {
      return null;
    }

    return {
      alignment: 'right',
      icon: Tag,
      id: 'app-version',
      priority: 100,
      text: `v${version.value}`,
      tone: 'default',
      tooltip: `${$t('common.version')} ${version.value}`,
    };
  });
}
