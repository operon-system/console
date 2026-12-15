import type { SystemPlugin } from './system';
import type { Workspace } from './workspace';

import { getGatewayStatus } from '@operon/kernel';
import { i18n } from '@operon/locales';

import { listSystemPlugins } from './system';
import { listWorkspaces } from './workspace';

export interface GrowthPoint {
  count: number;
  date: string;
  name: string;
}

export interface RealAnalyticsData {
  gateway: {
    loopbackPort: number;
    status: 'ready' | 'standby' | 'unreachable';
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
    status: 'degraded' | 'healthy' | 'stopped';
  };
  workspaces: {
    activeCount: number;
    growth: GrowthPoint[];
    items: Workspace[];
    total: number;
  };
}

/**
 * Collect and aggregate local workspace, plugin, and gateway telemetry.
 */
export async function getRealAnalyticsData(
  gatewayPort = 8765,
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

  let systemStatus: RealAnalyticsData['system']['status'] = 'stopped';
  if (workspacesFulfilled && pluginsFulfilled) {
    systemStatus = 'healthy';
  } else if (workspacesFulfilled || pluginsFulfilled) {
    systemStatus = 'degraded';
  }

  const rawGatewayStatus = getGatewayStatus(gatewayPort);
  let gatewayStatus: RealAnalyticsData['gateway']['status'] = 'unreachable';
  if (rawGatewayStatus === 'healthy') {
    gatewayStatus = 'ready';
  } else if (rawGatewayStatus === 'checking') {
    gatewayStatus = 'standby';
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
    gateway: {
      loopbackPort: gatewayPort,
      status: gatewayStatus,
    },
    plugins: {
      coreCount,
      items: plugins,
      moduleCount,
      total: plugins.length,
    },
    system: {
      edgeProvider: 'Local Loopback Gateway',
      latencyMs: Math.max(12, latencyMs),
      status: systemStatus,
    },
    workspaces: {
      activeCount: workspaces.filter((t) => t.status === 'active').length,
      growth,
      items: workspaces,
      total: workspaces.length,
    },
  };
}
