import type { StatusBarTone } from '@operon-core/vscode-layout';

import { defineComponent, h, markRaw } from 'vue';
import { useRouter } from 'vue-router';

import { useBackgroundTasks } from '@operon/kernel';

import {
  useOptionalWorkbenchService,
  useStatusBarItem,
} from '@operon-core/vscode-layout';

import { Activity, Building2, ListTodo, Tag } from '@lucide/vue';

import GatewayStatusPill from '#/components/common/gateway-status-pill.vue';
import { useAppVersion } from '#/composables/use-app-version';
import { useServiceStatuses } from '#/composables/use-service-statuses';
import { $t } from '#/locales';
import { useWorkspaceStore } from '#/store/workspace';

const StatusBarServicesItem = defineComponent({
  name: 'StatusBarServicesItem',
  setup() {
    return () => h(GatewayStatusPill, { placement: 'statusbar' });
  },
});

/**
 * Registers shell runtime status items in the workbench status bar.
 */
export function useShellStatusItems(): void {
  const router = useRouter();
  const workbench = useOptionalWorkbenchService();
  const { healthyCount, overallStatus, totalCount } = useServiceStatuses();
  const backgroundTasks = useBackgroundTasks();
  const workspaceStore = useWorkspaceStore();
  const { version } = useAppVersion();

  useStatusBarItem(() => {
    const status = overallStatus.value;
    const text = $t('page.backgroundTasks.servicesSummary', {
      healthy: healthyCount.value,
      total: totalCount.value,
    });
    let tone: StatusBarTone = 'warning';

    if (status === 'healthy') {
      tone = 'success';
    } else if (status === 'checking') {
      tone = 'default';
    }

    return {
      alignment: 'left',
      ariaLabel: `${text} — ${$t('page.backgroundTasks.servicesTooltip')}`,
      component: markRaw(StatusBarServicesItem),
      icon: Activity,
      id: 'gateway-status',
      live: true,
      priority: 200,
      text,
      tone,
      tooltip: `${text} — ${$t('page.backgroundTasks.servicesTooltip')}`,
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
      onClick: () => {
        if (workbench?.contextKeys.value.canTogglePanel) {
          workbench.openPanel('tasks');
          return;
        }
        backgroundTasks.openDrawer();
      },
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
