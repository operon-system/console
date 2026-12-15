import type { KernelContext } from '@operon/kernel';

import { toolDefinition } from '@tanstack/ai';
import { z } from 'zod';

const emptySchema = z.object({});

export function createOperonClientTools(kernel: KernelContext) {
  const inspectGatewayHealthDef = toolDefinition({
    description:
      'Check local Operon gateway (:8765) health, version, system CPU/RAM metrics, and active runners.',
    inputSchema: emptySchema,
    name: 'inspect_gateway_health',
  });

  const inspectGatewayHealth = inspectGatewayHealthDef.client(async () => {
    try {
      const [health, metrics] = await Promise.all([
        kernel.api.localGatewayFetch<{
          message?: string;
          status: string;
          version?: string;
        }>('/api/v1/health'),
        kernel.api
          .localGatewayFetch<{
            activeRunners?: number;
            cpuUsage?: number;
            memoryFree?: number;
            memoryTotal?: number;
          }>('/api/v1/system/metrics')
          .catch(() => null),
      ]);
      return {
        health,
        metrics,
        reachable: health?.status === 'ok',
        port: kernel.api.gatewayPort,
      };
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : String(error),
        reachable: false,
        port: kernel.api.gatewayPort,
        startCommand: 'opn gateway start',
      };
    }
  });

  const listBrowserProfilesDef = toolDefinition({
    description:
      'List managed anti-detect browser profiles in the active workspace from the local gateway.',
    inputSchema: emptySchema,
    name: 'list_browser_profiles',
  });

  const listBrowserProfiles = listBrowserProfilesDef.client(async () => {
    const workspaceId = kernel.workspace.activeId || '';
    const params: Record<string, string> = { scope: 'workspace' };
    if (workspaceId) params.workspaceId = workspaceId;
    const qs = new URLSearchParams(params).toString();
    const items = await kernel.api.localGatewayFetch<
      Array<Record<string, unknown>>
    >(`/api/v1/browsers?${qs}`);
    return {
      count: Array.isArray(items) ? items.length : 0,
      profiles: Array.isArray(items) ? items.slice(0, 20) : [],
      workspaceId: workspaceId || null,
    };
  });

  const launchBrowserProfileDef = toolDefinition({
    description: 'Start an isolated browser profile session by profile ID.',
    inputSchema: z.object({
      profileId: z.string().min(1),
    }),
    name: 'launch_browser_profile',
  });

  const launchBrowserProfile = launchBrowserProfileDef.client(
    async ({ profileId }) => {
      const res = await kernel.api.localGatewayFetch<Record<string, unknown>>(
        `/api/v1/browsers/${encodeURIComponent(profileId)}/start`,
        {
          body: JSON.stringify({}),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        },
      );
      return { profileId, session: res, started: true };
    },
  );

  const stopAllBrowsersDef = toolDefinition({
    description:
      'Terminate all active managed Chromium browser sessions on this device.',
    inputSchema: emptySchema,
    name: 'stop_all_browsers',
    needsApproval: true,
  });

  const stopAllBrowsers = stopAllBrowsersDef.client(async () => {
    const res = await kernel.api.localGatewayFetch<Record<string, unknown>>(
      '/api/v1/browsers/sessions',
      { method: 'DELETE' },
    );
    return { killed: true, result: res };
  });

  const listTasksDef = toolDefinition({
    description:
      'Fetch tasks and browser assignments for the active workspace from the local gateway.',
    inputSchema: emptySchema,
    name: 'list_tasks',
  });

  const listTasks = listTasksDef.client(async () => {
    const workspaceId = kernel.workspace.activeId || '';
    const qs = workspaceId
      ? `?${new URLSearchParams({ workspaceId }).toString()}`
      : '';
    const tasks = await kernel.api.localGatewayFetch<
      Array<Record<string, unknown>>
    >(`/api/v1/tasks${qs}`);
    return {
      count: Array.isArray(tasks) ? tasks.length : 0,
      tasks: Array.isArray(tasks) ? tasks.slice(0, 20) : [],
      workspaceId: workspaceId || null,
    };
  });

  const probeProxyDef = toolDefinition({
    description:
      'Probe an HTTP or SOCKS5 proxy via the local gateway to verify exit IP and latency.',
    inputSchema: z.object({
      proxy: z.string().min(3),
    }),
    name: 'probe_proxy',
  });

  const probeProxy = probeProxyDef.client(async ({ proxy }) => {
    const result = await kernel.api.localGatewayFetch<Record<string, unknown>>(
      '/api/v1/browsers/proxy/probe',
      {
        body: JSON.stringify({ proxy }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      },
    );
    return { proxy, result };
  });

  const inspectCiRunsDef = toolDefinition({
    description:
      'Inspect local CI logs, cache status, and running suites from /api/v1/system/ci-logs.',
    inputSchema: emptySchema,
    name: 'inspect_ci_runs',
  });

  const inspectCiRuns = inspectCiRunsDef.client(async () => {
    return await kernel.api.localGatewayFetch<Record<string, unknown>>(
      '/api/v1/system/ci-logs',
    );
  });

  const listWorkspacesDef = toolDefinition({
    description:
      'Inspect or switch the active Operon workspace via kernel.workspace.',
    inputSchema: z.object({
      switchToId: z.string().optional(),
    }),
    name: 'manage_workspaces',
  });

  const manageWorkspaces = listWorkspacesDef.client(async ({ switchToId }) => {
    if (switchToId) {
      kernel.workspace.switchWorkspace?.(switchToId);
    }
    return {
      activeId: kernel.workspace.activeId,
      activeName: kernel.workspace.activeName,
      items: kernel.workspace.items.map((w) => ({
        id: w.id,
        name: w.name,
        slug: w.slug,
        status: w.status,
      })),
    };
  });

  return [
    inspectGatewayHealth,
    listBrowserProfiles,
    launchBrowserProfile,
    stopAllBrowsers,
    listTasks,
    probeProxy,
    inspectCiRuns,
    manageWorkspaces,
  ] as const;
}
