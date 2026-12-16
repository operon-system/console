import type { KernelApiContext } from '@operon/kernel';
import type {
  ActionBlockDto,
  ActionBlockListResponse,
  ApproveRunRequest,
  AutomationRunDto,
  AutomationRunListResponse,
  BrowserResponse,
  PromptDraftRequest,
  PromptDraftResponse,
  RecordingSessionResponse,
  RunWorkflowRequest,
  RunWorkflowResponse,
  SkillListResponse,
  SkillSummary,
  StartRecordingRequest,
  StopRecordingRequest,
  UpsertActionBlockRequest,
  UpsertWorkflowRequest,
  WorkflowDefinitionDto,
  WorkflowListResponse,
} from '@operon/sdk';

import { computed, ref } from 'vue';

import { useKernel } from '@operon/kernel';

import { defineStore } from 'pinia';

export interface WorkspaceBrowserItem {
  id: string;
  name: string;
  status: string;
  workspace_id: string;
}

function tryUseKernel() {
  try {
    return useKernel();
  } catch {
    return null;
  }
}

export const useWorkflowsStore = defineStore('workflows:automation', () => {
  const kernel = tryUseKernel();
  const api: KernelApiContext | null =
    kernel?.api && typeof kernel.api.localGatewayFetch === 'function'
      ? kernel.api
      : null;

  const blocks = ref<ActionBlockDto[]>([]);
  const workflows = ref<WorkflowDefinitionDto[]>([]);
  const runs = ref<AutomationRunDto[]>([]);
  const selectedRun = ref<AutomationRunDto | null>(null);
  const profiles = ref<WorkspaceBrowserItem[]>([]);
  const skills = ref<SkillSummary[]>([]);
  const recording = ref<null | RecordingSessionResponse>(null);
  const loading = ref(false);
  const errorMessage = ref<null | string>(null);

  const activeWorkspaceId = computed(
    () =>
      kernel?.workspace?.activeId || kernel?.auth?.workspaceId || 'ws-default',
  );

  const pendingGateCount = computed(
    () => runs.value.filter((r) => r.status === 'awaiting_approval').length,
  );

  function notify(
    type: 'error' | 'info' | 'success' | 'warning',
    message: string,
  ) {
    kernel?.events?.notify?.(type, message);
  }

  function openAgentChat() {
    kernel?.events?.navigate?.('/chat');
  }

  async function request<T>(endpoint: string, init?: RequestInit): Promise<T> {
    if (!api) {
      throw new Error('Gateway client unavailable outside host shell');
    }
    return api.localGatewayFetch<T>(endpoint, init);
  }

  async function loadAll() {
    if (!api) return;
    loading.value = true;
    errorMessage.value = null;
    const ws = encodeURIComponent(activeWorkspaceId.value);
    try {
      const [blocksRes, wfRes, runsRes, browsersRes, skillsRes] =
        await Promise.all([
          request<ActionBlockListResponse>(
            `/api/v1/automation/blocks?workspaceId=${ws}`,
          ),
          request<WorkflowListResponse>(
            `/api/v1/automation/workflows?workspaceId=${ws}`,
          ),
          request<AutomationRunListResponse>(
            `/api/v1/automation/runs?workspaceId=${ws}&limit=40`,
          ),
          request<BrowserResponse[]>(
            `/api/v1/browsers?workspaceId=${ws}`,
          ).catch(() => [] as BrowserResponse[]),
          request<SkillListResponse>(`/api/v1/skills?workspaceId=${ws}`).catch(
            () => ({ skills: [] }) as SkillListResponse,
          ),
        ]);
      blocks.value = blocksRes.blocks ?? [];
      workflows.value = wfRes.workflows ?? [];
      runs.value = runsRes.runs ?? [];
      skills.value = skillsRes.skills ?? [];
      profiles.value = (Array.isArray(browsersRes) ? browsersRes : []).map(
        (b) => ({
          id: b.id,
          name: b.name,
          status: b.isRunning ? 'running' : 'stopped',
          workspace_id: b.workspaceId,
        }),
      );
      if (selectedRun.value) {
        await inspectRun(selectedRun.value.id);
      }
    } catch (error) {
      errorMessage.value =
        error instanceof Error ? error.message : String(error);
    } finally {
      loading.value = false;
    }
  }

  async function draftFromPrompt(
    prompt: string,
    targetUrl?: string,
  ): Promise<PromptDraftResponse> {
    const body: PromptDraftRequest = {
      prompt,
      targetUrl: targetUrl?.trim() || undefined,
      workspaceId: activeWorkspaceId.value,
    };
    return request<PromptDraftResponse>(
      '/api/v1/automation/blocks/draft-from-prompt',
      {
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      },
    );
  }

  async function saveActionBlock(
    payload: Omit<UpsertActionBlockRequest, 'workspaceId'>,
  ): Promise<ActionBlockDto> {
    const saved = await request<ActionBlockDto>('/api/v1/automation/blocks', {
      body: JSON.stringify({
        ...payload,
        workspaceId: activeWorkspaceId.value,
      }),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    });
    await loadAll();
    return saved;
  }

  async function deleteActionBlock(idOrUnique: string) {
    const ws = encodeURIComponent(activeWorkspaceId.value);
    await request(
      `/api/v1/automation/blocks/${encodeURIComponent(idOrUnique)}?workspaceId=${ws}`,
      { method: 'DELETE' },
    );
    await loadAll();
  }

  async function promoteHeal(idOrUnique: string) {
    const updated = await request<ActionBlockDto>(
      `/api/v1/automation/blocks/${encodeURIComponent(idOrUnique)}/promote`,
      {
        body: JSON.stringify({ workspaceId: activeWorkspaceId.value }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      },
    );
    await loadAll();
    return updated;
  }

  async function discardHeal(idOrUnique: string) {
    const updated = await request<ActionBlockDto>(
      `/api/v1/automation/blocks/${encodeURIComponent(idOrUnique)}/rollback`,
      {
        body: JSON.stringify({ workspaceId: activeWorkspaceId.value }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      },
    );
    await loadAll();
    return updated;
  }

  async function startRecording(browserId: string, startUrl?: string) {
    const body: StartRecordingRequest = {
      browserId,
      startUrl: startUrl?.trim() || undefined,
      workspaceId: activeWorkspaceId.value,
    };
    const res = await request<RecordingSessionResponse>(
      '/api/v1/automation/blocks/record/start',
      {
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      },
    );
    recording.value = res;
    return res;
  }

  async function pollRecording(browserId: string) {
    const ws = encodeURIComponent(activeWorkspaceId.value);
    const res = await request<RecordingSessionResponse>(
      `/api/v1/automation/blocks/record/${encodeURIComponent(browserId)}?workspaceId=${ws}`,
    );
    recording.value = res;
    return res;
  }

  async function stopRecording(
    browserId: string,
    uniqueId: string,
    name: string,
    description = '',
  ): Promise<ActionBlockDto> {
    const body: StopRecordingRequest = {
      browserId,
      description,
      name,
      uniqueId,
      workspaceId: activeWorkspaceId.value,
    };
    const saved = await request<ActionBlockDto>(
      '/api/v1/automation/blocks/record/stop',
      {
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      },
    );
    recording.value = null;
    await loadAll();
    return saved;
  }

  async function saveWorkflow(
    payload: Omit<UpsertWorkflowRequest, 'workspaceId'>,
  ): Promise<WorkflowDefinitionDto> {
    const saved = await request<WorkflowDefinitionDto>(
      '/api/v1/automation/workflows',
      {
        body: JSON.stringify({
          ...payload,
          workspaceId: activeWorkspaceId.value,
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      },
    );
    await loadAll();
    return saved;
  }

  async function deleteWorkflow(idOrSlug: string) {
    const ws = encodeURIComponent(activeWorkspaceId.value);
    await request(
      `/api/v1/automation/workflows/${encodeURIComponent(idOrSlug)}?workspaceId=${ws}`,
      { method: 'DELETE' },
    );
    await loadAll();
  }

  async function runWorkflow(
    workflowIdOrSlug: string,
    browserIds: string[],
    params: Record<string, string> = {},
  ): Promise<RunWorkflowResponse> {
    const body: RunWorkflowRequest = {
      browserIds,
      params,
      workspaceId: activeWorkspaceId.value,
    };
    const res = await request<RunWorkflowResponse>(
      `/api/v1/automation/workflows/${encodeURIComponent(workflowIdOrSlug)}/run`,
      {
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      },
    );
    await loadAll();
    return res;
  }

  async function inspectRun(runId: string) {
    const ws = encodeURIComponent(activeWorkspaceId.value);
    const detail = await request<AutomationRunDto>(
      `/api/v1/automation/runs/${encodeURIComponent(runId)}?workspaceId=${ws}`,
    );
    selectedRun.value = detail;
    return detail;
  }

  async function approveRun(
    runId: string,
    decision: 'allow' | 'block',
    reason?: string,
  ): Promise<AutomationRunDto> {
    const body: ApproveRunRequest = {
      decision,
      reason,
      workspaceId: activeWorkspaceId.value,
    };
    const updated = await request<AutomationRunDto>(
      `/api/v1/automation/runs/${encodeURIComponent(runId)}/approve`,
      {
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      },
    );
    selectedRun.value = updated;
    await loadAll();
    return updated;
  }

  return {
    activeWorkspaceId,
    approveRun,
    blocks,
    deleteActionBlock,
    deleteWorkflow,
    discardHeal,
    draftFromPrompt,
    errorMessage,
    inspectRun,
    loadAll,
    loading,
    notify,
    openAgentChat,
    pendingGateCount,
    pollRecording,
    profiles,
    promoteHeal,
    recording,
    runWorkflow,
    runs,
    saveActionBlock,
    saveWorkflow,
    selectedRun,
    skills,
    startRecording,
    stopRecording,
    workflows,
  };
});
