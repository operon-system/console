import type { SystemPlugin } from './system';
import type { Workspace } from './workspace';

import { getDaemonStatus } from '@operon/kernel';
import { i18n } from '@operon/locales';

import { listSystemPlugins } from './system';
import { listWorkspaces } from './workspace';

export interface PlanBreakdown {
  enterprise: number;
  free: number;
  pro: number;
}

export interface GrowthPoint {
  count: number;
  date: string;
  name: string;
}

export interface RealAnalyticsData {
  daemon: {
    loopbackPort: number;
    status: 'offline' | 'ready' | 'standby';
  };
  plugins: {
    coreCount: number;
    items: SystemPlugin[];
    moduleCount: number;
    total: number;
  };
  system: {
    edgeProvider: string;
    latencyMs: number;
    status: 'degraded' | 'healthy' | 'offline';
  };
  workspaces: {
    activeCount: number;
    growth: GrowthPoint[];
    items: Workspace[];
    planBreakdown: PlanBreakdown;
    total: number;
  };
}

/**
 * Collect and aggregate local workspace, plugin, and daemon telemetry.
 */
export async function getRealAnalyticsData(
  daemonPort = 8765,
): Promise<RealAnalyticsData> {
  const startTime = performance.now();

  const [workspacesResult, pluginsResult] = await Promise.allSettled([
    listWorkspaces(),
    listSystemPlugins(),
  ]);

  const latencyMs = Math.round(performance.now() - startTime);

  const workspacesFulfilled = workspacesResult.status === 'fulfilled';
  const pluginsFulfilled = pluginsResult.status === 'fulfilled';
  const workspaces: Workspace[] = workspacesFulfilled
    ? workspacesResult.value
    : [];
  const plugins: SystemPlugin[] = pluginsFulfilled ? pluginsResult.value : [];

  let systemStatus: RealAnalyticsData['system']['status'] = 'offline';
  if (workspacesFulfilled && pluginsFulfilled) {
    systemStatus = 'healthy';
  } else if (workspacesFulfilled || pluginsFulfilled) {
    systemStatus = 'degraded';
  }

  const rawDaemonStatus = getDaemonStatus(daemonPort);
  let daemonStatus: RealAnalyticsData['daemon']['status'] = 'offline';
  if (rawDaemonStatus === 'healthy') {
    daemonStatus = 'ready';
  } else if (rawDaemonStatus === 'checking') {
    daemonStatus = 'standby';
  }

  // Plan breakdown
  const planBreakdown: PlanBreakdown = { enterprise: 0, free: 0, pro: 0 };
  for (const t of workspaces) {
    const plan = (t.metadata?.plan || 'pro').toLowerCase();
    if (plan.includes('enterprise')) {
      planBreakdown.enterprise += 1;
    } else if (plan.includes('free')) {
      planBreakdown.free += 1;
    } else {
      planBreakdown.pro += 1;
    }
  }

  // Growth timeline
  const sortedWorkspaces = workspaces.toSorted(
    (a, b) =>
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );

  const activeLocale = String(i18n.global.locale.value || '').trim() || 'en-US';
  let cumulative = 0;
  const growth: GrowthPoint[] = sortedWorkspaces.map((t) => {
    cumulative += 1;
    const dateFormatted = new Date(t.created_at).toLocaleDateString(
      activeLocale,
      {
        day: '2-digit',
        month: '2-digit',
      },
    );
    return {
      count: cumulative,
      date: dateFormatted,
      name: t.name,
    };
  });

  // Plugins count
  const coreCount = plugins.filter((p) => p.is_core ?? p.is_system).length;
  const moduleCount = plugins.filter((p) => !(p.is_core ?? p.is_system)).length;

  return {
    daemon: {
      loopbackPort: daemonPort,
      status: daemonStatus,
    },
    plugins: {
      coreCount,
      items: plugins,
      moduleCount,
      total: plugins.length,
    },
    system: {
      edgeProvider: 'Local Loopback Daemon',
      latencyMs: Math.max(12, latencyMs),
      status: systemStatus,
    },
    workspaces: {
      activeCount: workspaces.filter((t) => t.status === 'active').length,
      growth,
      items: workspaces,
      planBreakdown,
      total: workspaces.length,
    },
  };
}
