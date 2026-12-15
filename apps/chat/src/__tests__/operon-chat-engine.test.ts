import type { StreamChunk, UIMessage } from '@tanstack/ai';

import type { KernelContext } from '@operon/kernel';

import { EventType } from '@tanstack/ai';
import { describe, expect, it, vi } from 'vitest';

import { createOperonOpsConnection } from '../ai/local-ops-adapter';
import { createOperonClientTools } from '../ai/operon-tools';
import { useChatWorkspaceState } from '../composables/use-operon-chat';

function createMockKernel(): KernelContext {
  return {
    api: {
      gatewayPort: 8765,
      localGatewayFetch: vi.fn(async (endpoint: string) => {
        if (endpoint === '/api/v1/health') {
          return { message: 'ok', status: 'ok', version: '5.8.0' };
        }
        if (endpoint === '/api/v1/system/metrics') {
          return {
            activeRunners: 2,
            cpuUsage: 12.5,
            memoryFree: 8 * 1024 ** 3,
            memoryTotal: 16 * 1024 ** 3,
          };
        }
        if (endpoint.startsWith('/api/v1/browsers')) {
          return [{ id: 'prf_1', name: 'Ops Alpha', status: 'idle' }];
        }
        return {};
      }) as KernelContext['api']['localGatewayFetch'],
    },
    auth: {
      accessToken: null,
      isSuperadmin: false,
      roles: ['local_operator'],
      userId: 'local-operator',
      workspaceId: 'local-default',
    },
    events: {
      navigate: vi.fn(),
      notify: vi.fn(),
    },
    notifications: {
      getPermission: vi.fn(),
      platform: 'web',
      push: vi.fn(),
      requestPermission: vi.fn(),
    },
    workspace: {
      activeId: 'local-default',
      activeName: 'Local Workspace',
      activeSlug: 'local',
      createWorkspace: vi.fn(),
      deleteWorkspace: vi.fn(),
      isLoading: false,
      items: [
        {
          avatarUrl: null,
          createdAt: new Date().toISOString(),
          createdBy: 'local',
          id: 'local-default',
          name: 'Local Workspace',
          slug: 'local',
          status: 'active',
          updatedAt: new Date().toISOString(),
        },
      ],
      refresh: vi.fn(),
      switchWorkspace: vi.fn(),
      updateWorkspace: vi.fn(),
    },
  };
}

describe('@operon/chat TanStack AI engine', () => {
  it('registers real client tools with needsApproval on destructive action', async () => {
    const kernel = createMockKernel();
    const tools = createOperonClientTools(kernel);

    const healthTool = tools.find((t) => t.name === 'inspect_gateway_health');
    const killTool = tools.find((t) => t.name === 'stop_all_browsers');

    expect(healthTool).toBeDefined();
    expect(killTool?.needsApproval).toBe(true);

    const res = (await healthTool?.execute?.({})) as Record<string, any>;
    expect(res.reachable).toBe(true);
    expect(res.port).toBe(8765);
    expect(res.metrics.activeRunners).toBe(2);

    const browsersTool = tools.find((t) => t.name === 'list_browser_profiles');
    const brRes = (await browsersTool?.execute?.({})) as Record<string, any>;
    expect(brRes.workspaceId).toBe('local-default');
    expect(kernel.api.localGatewayFetch).toHaveBeenCalledWith(
      '/api/v1/browsers?scope=workspace&workspaceId=local-default',
    );
  });

  it('streams AG-UI reasoning, tool-call, and subagent events cleanly', async () => {
    const adapter = createOperonOpsConnection();
    const messages: UIMessage[] = [
      {
        id: 'u1',
        parts: [{ content: '/subagent', type: 'text' }],
        role: 'user',
      },
    ];

    const chunks: StreamChunk[] = [];
    for await (const chunk of adapter.connect(
      messages,
      undefined,
      new AbortController().signal,
      { runId: 'run_1', threadId: 'thread_1' },
    )) {
      chunks.push(chunk);
    }

    const types = chunks.map((c) => c.type);
    expect(types[0]).toBe(EventType.RUN_STARTED);
    expect(types).toContain(EventType.REASONING_MESSAGE_CONTENT);
    expect(types).toContain(EventType.SUBAGENT_STARTED);
    expect(types).toContain(EventType.SUBAGENT_FINISHED);
    expect(types).toContain(EventType.TOOL_CALL_START);
    expect(types.at(-1)).toBe(EventType.RUN_FINISHED);
  });

  it('summarizes continuation when tool-result part is present', async () => {
    const adapter = createOperonOpsConnection();
    const messages: UIMessage[] = [
      {
        id: 'a1',
        parts: [
          {
            arguments: '{}',
            id: 'tc_1',
            name: 'list_browser_profiles',
            state: 'input-complete',
            type: 'tool-call',
          },
          {
            content: JSON.stringify({
              count: 1,
              profiles: [{ id: 'prf_1', name: 'Ops Alpha', status: 'idle' }],
            }),
            state: 'complete',
            toolCallId: 'tc_1',
            type: 'tool-result',
          },
        ],
        role: 'assistant',
      },
    ];

    const chunks: StreamChunk[] = [];
    for await (const chunk of adapter.connect(
      messages,
      undefined,
      new AbortController().signal,
      { runId: 'run_2', threadId: 'thread_1' },
    )) {
      chunks.push(chunk);
    }

    const fullText = chunks
      .filter((c) => c.type === EventType.TEXT_MESSAGE_CONTENT)
      .map((c) => (c as { delta: string }).delta)
      .join('');
    expect(fullText).toContain('Ops Alpha');
    expect(fullText).toContain('prf_1');
  });

  it('prunes checkpoints for deleted threads', () => {
    const state = useChatWorkspaceState();
    const firstId = state.activeThreadId.value;
    state.addCheckpoint(firstId, [
      { id: 'm1', parts: [{ content: 'hi', type: 'text' }], role: 'user' },
    ]);
    expect(state.activeCheckpoints.value).toHaveLength(1);

    state.createNewThread();
    const secondId = state.activeThreadId.value;
    state.addCheckpoint(secondId, [
      {
        id: 'm2',
        parts: [{ content: 'keep', type: 'text' }],
        role: 'user',
      },
    ]);

    state.deleteThread(firstId);
    state.selectThread(firstId);
    expect(state.activeCheckpoints.value).toHaveLength(0);

    state.selectThread(secondId);
    expect(state.activeCheckpoints.value).toHaveLength(1);
  });

  it('keeps chat state out of browser localStorage and routes through SQLite APIs', async () => {
    const getItemSpy = vi.fn(() => null);
    const setItemSpy = vi.fn();
    vi.stubGlobal('localStorage', {
      getItem: getItemSpy,
      removeItem: vi.fn(),
      setItem: setItemSpy,
    });
    try {
      const kernel = createMockKernel();
      const state = useChatWorkspaceState(kernel);
      state.createNewThread();
      const createdId = state.activeThreadId.value;
      state.addCheckpoint(createdId, [
        { id: 'm1', parts: [{ content: 'hi', type: 'text' }], role: 'user' },
      ]);
      await Promise.resolve();

      expect(getItemSpy).not.toHaveBeenCalled();
      expect(setItemSpy).not.toHaveBeenCalled();
      const calledEndpoints = (
        kernel.api.localGatewayFetch as ReturnType<typeof vi.fn>
      ).mock.calls.map(([endpoint]) => String(endpoint));
      expect(calledEndpoints).toContain('/api/v1/chat/workspace');
      expect(calledEndpoints).toContain('/api/v1/chat/threads');
      expect(calledEndpoints).toContain(
        `/api/v1/chat/threads/${createdId}/checkpoints`,
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
