import type { KernelContext } from '@operon/kernel';

import { createKernelGatewayClient } from '@operon/kernel';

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

  const gatewayClient = createKernelGatewayClient(kernel.api);
  const resolveWorkspaceId = () => kernel.workspace.activeId || 'ws_default';

  const listSkillsDef = toolDefinition({
    description:
      'List compact metadata for workspace SKILL.md procedures or search skills via SQLite FTS5.',
    inputSchema: z.object({
      enabledOnly: z.boolean().optional(),
      q: z.string().optional(),
    }),
    name: 'list_skills',
  });

  const listSkills = listSkillsDef.client(async ({ enabledOnly, q }) => {
    const res = await gatewayClient.skills.list({
      enabledOnly,
      q: q?.trim() || undefined,
      workspaceId: resolveWorkspaceId(),
    });
    return { count: res.skills.length, skills: res.skills };
  });

  const loadSkillDef = toolDefinition({
    description:
      'Load the full SKILL.md body of a workspace skill by ID or slug on demand.',
    inputSchema: z.object({
      idOrSlug: z.string().min(1),
    }),
    name: 'load_skill',
  });

  const loadSkill = loadSkillDef.client(async ({ idOrSlug }) => {
    return await gatewayClient.skills.get(idOrSlug.trim(), {
      trackUsage: true,
      workspaceId: resolveWorkspaceId(),
    });
  });

  const saveSkillDef = toolDefinition({
    description:
      'Create or refine a portable workspace SKILL.md procedure after completing a repeatable task.',
    inputSchema: z.object({
      body: z.string().min(1),
      description: z.string().optional(),
      enabled: z.boolean().optional(),
      name: z.string().min(1),
      slug: z.string().min(1),
      triggers: z.array(z.string()).optional(),
    }),
    name: 'save_skill',
  });

  const saveSkill = saveSkillDef.client(
    async ({ body, description, enabled, name, slug, triggers }) => {
      return await gatewayClient.skills.save({
        body,
        description: description ?? '',
        enabled: enabled ?? true,
        name,
        slug,
        triggers: triggers ?? [],
        workspaceId: resolveWorkspaceId(),
      });
    },
  );

  const recallSessionsDef = toolDefinition({
    description:
      'Search past local chat threads and message bodies via SQLite FTS5.',
    inputSchema: z.object({
      limit: z.number().int().min(1).max(30).optional(),
      q: z.string().min(1),
    }),
    name: 'recall_sessions',
  });

  const recallSessions = recallSessionsDef.client(async ({ limit, q }) => {
    const res = await gatewayClient.chat.recall({
      limit: limit ?? 10,
      q: q.trim(),
      workspaceId: resolveWorkspaceId(),
    });
    return { count: res.matches.length, matches: res.matches };
  });

  const listWorkspaceMemoryDef = toolDefinition({
    description:
      'Read curated, character-bounded memory entries for the active workspace.',
    inputSchema: emptySchema,
    name: 'list_workspace_memory',
  });

  const listWorkspaceMemory = listWorkspaceMemoryDef.client(async () => {
    return await gatewayClient.memory.list(resolveWorkspaceId());
  });

  const saveWorkspaceMemoryDef = toolDefinition({
    description:
      'Save a concise workspace fact, preference, or rule in bounded local SQLite memory.',
    inputSchema: z.object({
      category: z.enum(['fact', 'preference', 'rule']).optional(),
      content: z.string().min(1),
      pinned: z.boolean().optional(),
    }),
    name: 'save_workspace_memory',
  });

  const saveWorkspaceMemory = saveWorkspaceMemoryDef.client(
    async ({ category, content, pinned }) => {
      return await gatewayClient.memory.create({
        category: category ?? 'fact',
        content,
        pinned: pinned ?? false,
        workspaceId: resolveWorkspaceId(),
      });
    },
  );

  const deleteWorkspaceMemoryDef = toolDefinition({
    description: 'Delete a workspace memory entry by ID.',
    inputSchema: z.object({
      id: z.string().min(1),
    }),
    name: 'delete_workspace_memory',
  });

  const deleteWorkspaceMemory = deleteWorkspaceMemoryDef.client(
    async ({ id }) => {
      return await gatewayClient.memory.remove(id.trim());
    },
  );

  return [
    inspectGatewayHealth,
    listBrowserProfiles,
    launchBrowserProfile,
    stopAllBrowsers,
    listTasks,
    probeProxy,
    inspectCiRuns,
    manageWorkspaces,
    listSkills,
    loadSkill,
    saveSkill,
    recallSessions,
    listWorkspaceMemory,
    saveWorkspaceMemory,
    deleteWorkspaceMemory,
  ] as const;
}
