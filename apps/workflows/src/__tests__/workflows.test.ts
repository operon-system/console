import { createApp, h, nextTick } from 'vue';

import { setupOperonVxeTable } from '@operon/common-ui';

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import BuilderPanel from '../components/BuilderPanel.vue';
import { useWorkflowsStore } from '../stores/workflows';
import WorkflowsIndexView from '../views/index.vue';

const mockFetch = vi.fn();
const mockNotify = vi.fn();

vi.mock('@operon/kernel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@operon/kernel')>();
  return {
    ...actual,
    useKernel: () => ({
      api: { gatewayPort: 8765, localGatewayFetch: mockFetch },
      auth: { workspaceId: 'ws_1' },
      events: { navigate: vi.fn(), notify: mockNotify },
      workspace: { activeId: 'ws_1' },
    }),
  };
});

describe('@operon/workflows store and UI', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mockFetch.mockReset();
    mockNotify.mockReset();
  });

  it('loads workspace blocks, workflows, runs, and browsers with workspaceId query', async () => {
    mockFetch.mockImplementation(async (endpoint: string) => {
      if (endpoint.startsWith('/api/v1/automation/blocks')) {
        return {
          blocks: [
            {
              activeVersion: 1,
              candidateSteps: null,
              candidateVersion: 2,
              createdAt: '2026-12-16T00:00:00Z',
              description: 'Comment post',
              domainPattern: 'facebook.com',
              id: 'blk_1',
              isSensitive: true,
              name: 'FB Comment',
              paramsSchema: [],
              steps: [],
              uniqueId: 'fb.comment.v1',
              updatedAt: '2026-12-16T00:00:00Z',
              version: 1,
              workspaceId: 'ws_1',
            },
          ],
        };
      }
      if (endpoint.startsWith('/api/v1/automation/workflows')) {
        return { workflows: [] };
      }
      if (endpoint.startsWith('/api/v1/automation/runs')) {
        return {
          runs: [
            {
              browserId: 'prf_1',
              createdAt: '2026-12-16T00:00:00Z',
              id: 'run_1',
              logs: [],
              name: 'Batch Comment',
              pendingGate: {
                actionKind: 'approval_gate',
                requestedAt: '2026-12-16T00:00:00Z',
                stepId: 'gate_1',
                stepLabel: 'Confirm comment submit',
                targetPreview: 'button[type=submit]',
              },
              status: 'awaiting_approval',
              updatedAt: '2026-12-16T00:00:00Z',
              workflowId: 'wf_1',
              workspaceId: 'ws_1',
            },
          ],
        };
      }
      if (endpoint.startsWith('/api/v1/browsers')) {
        return [
          {
            id: 'prf_1',
            isRunning: true,
            name: 'Profile 1',
            workspaceId: 'ws_1',
          },
        ];
      }
      if (endpoint.startsWith('/api/v1/skills')) {
        return {
          skills: [
            {
              description: 'Collect and replay Facebook blocks',
              enabled: true,
              id: 'sk_1',
              name: 'FB Harness Skill',
              slug: 'fb-harness',
              usageCount: 3,
              version: 1,
            },
          ],
        };
      }
      return {};
    });

    const store = useWorkflowsStore();
    await store.loadAll();

    expect(store.blocks).toHaveLength(1);
    expect(store.pendingGateCount).toBe(1);
    expect(store.profiles).toHaveLength(1);
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v1/automation/blocks?workspaceId=ws_1',
      undefined,
    );
  });

  it('supports prompt drafting, recording lifecycle, promote/rollback, and approval gates', async () => {
    mockFetch.mockResolvedValue({
      active: true,
      activeVersion: 2,
      browserId: 'prf_1',
      events: [],
      id: 'blk_1',
      logs: [],
      name: 'Comment Flow',
      pendingGate: null,
      runIds: ['run_1'],
      sessionId: 'rec_1',
      status: 'running',
      steps: [],
      uniqueId: 'fb.comment.v1',
      workspaceId: 'ws_1',
    });

    const store = useWorkflowsStore();
    await store.draftFromPrompt(
      'Collect comment blocks',
      'https://facebook.com',
    );
    await store.startRecording('prf_1', 'https://facebook.com');
    await store.pollRecording('prf_1');
    await store.stopRecording('prf_1', 'fb.comment.v1', 'FB Comment');
    await store.promoteHeal('blk_1');
    await store.discardHeal('blk_1');
    await store.runWorkflow('batch-flow', ['prf_1']);
    await store.approveRun('run_1', 'allow');

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v1/automation/blocks/draft-from-prompt',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v1/automation/runs/run_1/approve',
      expect.objectContaining({
        body: JSON.stringify({
          decision: 'allow',
          reason: undefined,
          workspaceId: 'ws_1',
        }),
        method: 'POST',
      }),
    );
  });

  it('mounts WorkflowsIndexView inside Page shell and displays all 4 header tabs', async () => {
    mockFetch.mockResolvedValue({ blocks: [], runs: [], workflows: [] });
    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({ render: () => h(WorkflowsIndexView) });
    setupOperonVxeTable(app);
    app.config.globalProperties.$t = (key: string) => key;
    app.use(createPinia());
    app.mount(host);
    await nextTick();
    await nextTick();

    expect(
      host.querySelector('[data-layout-region="page-header"]'),
    ).not.toBeNull();
    expect(
      host.querySelector('[data-layout-region="page-content"]'),
    ).not.toBeNull();
    expect(host.textContent).toContain('workflows.tabWorkflows');
    expect(host.textContent).toContain('workflows.tabBlocks');
    expect(host.textContent).toContain('workflows.tabBuilder');
    expect(host.textContent).toContain('workflows.tabRuns');
    expect(host.textContent).not.toContain(
      '00000000-0000-4000-8000-000000000001',
    );
    app.unmount();
    host.remove();
  });

  it('renders MCP server config, sample prompts, and workspace skills in BuilderPanel', async () => {
    mockFetch.mockResolvedValue({
      skills: [
        {
          description: 'Collect FB blocks',
          enabled: true,
          id: 'sk_1',
          name: 'FB Harness Skill',
          slug: 'fb-harness',
          usageCount: 1,
          version: 1,
        },
      ],
    });
    const pinia = createPinia();
    setActivePinia(pinia);
    const store = useWorkflowsStore();
    await store.loadAll();

    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({ render: () => h(BuilderPanel) });
    setupOperonVxeTable(app);
    app.config.globalProperties.$t = (key: string) => key;
    app.use(pinia);
    app.mount(host);
    await nextTick();

    expect(host.textContent).toContain('workflows.pipelineTitle');
    expect(host.textContent).toContain('workflows.saveWorkflow');
    expect(host.textContent).toContain('workflows.samplePromptsTitle');
    expect(host.textContent).toContain('workflows.mcpTitle');
    expect(host.textContent).toContain('workflow_block_draft');
    expect(host.textContent).toContain('browser_screenshot');
    expect(host.textContent).toContain('FB Harness Skill');

    await store.saveWorkflow({
      description: '',
      failClosed: true,
      maxConcurrency: 2,
      name: 'Chain Flow',
      paramsSchema: [],
      pipeline: [
        {
          blockId: 'blk_1',
          id: 'stage_1',
          label: 'FB Comment',
          maxRetries: 0,
          params: {},
          requireApproval: true,
        },
      ],
      slug: 'chain-flow',
    });
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v1/automation/workflows',
      expect.objectContaining({ method: 'POST' }),
    );
    app.unmount();
    host.remove();
  });
});
