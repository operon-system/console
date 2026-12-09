import type { UIMessage } from '@tanstack/ai';
import type { ChatClientPersistence, ChatPersistedState } from '@tanstack/ai-client';

import type {
  AttachmentDraft,
  ChatCheckpointEntry,
  ChatInteractionMode,
  ChatThreadSummary,
  EngineSettings,
} from '../types';

import { computed, getCurrentInstance, ref, shallowRef, watch } from 'vue';

import {
  createKernelDaemonClient,
  createMockKernel,
  useDaemonHeartbeat,
  useKernel,
} from '@operon/kernel';

import { toast } from '@operon-core/shadcn-ui';

import { useChat } from '@tanstack/ai-vue';
import { useDebounceFn } from '@vueuse/core';

import { CHAT_MODELS } from '../ai/catalog';
import { resolveChatConnection } from '../ai/local-ops-adapter';
import { createOperonClientTools } from '../ai/operon-tools';
import { $t } from '../locales';

function resolveSafeKernel(injected?: ReturnType<typeof createMockKernel>) {
  if (injected) return injected;
  return getCurrentInstance() ? useKernel() : createMockKernel();
}

function createThreadSummary(title = 'New Session'): ChatThreadSummary {
  const now = new Date().toISOString();
  return {
    createdAt: now,
    id: `thread_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    messageCount: 0,
    title,
    updatedAt: now,
  };
}

function createSqliteChatPersistence(
  client: ReturnType<typeof createKernelDaemonClient>,
  getThreadTitle: (threadId: string) => string | undefined,
): ChatClientPersistence {
  return {
    async getItem(id: string): Promise<ChatPersistedState | null> {
      try {
        const res = await client.chat.threads.getState(id);
        const state = res?.state as ChatPersistedState | null | undefined;
        if (state && Array.isArray(state.messages)) {
          return state;
        }
      } catch {
        // Offline daemon / unmocked unit test falls back to fresh empty thread.
      }
      return null;
    },

    async removeItem(id: string): Promise<void> {
      try {
        await client.chat.threads.remove(id);
      } catch {
        // Ignore offline errors cleanly.
      }
    },

    async setItem(id: string, state: ChatPersistedState): Promise<void> {
      try {
        await client.chat.threads.saveState(id, {
          state: state as unknown as Record<string, unknown>,
          title: getThreadTitle(id) ?? null,
        });
      } catch {
        // Ignore offline errors cleanly.
      }
    },
  };
}

export function useChatWorkspaceState(
  injectedKernel?: ReturnType<typeof createMockKernel>,
) {
  const kernel = resolveSafeKernel(injectedKernel);
  const chatClient = createKernelDaemonClient(kernel.api).chat;

  const initialThread = createThreadSummary();
  const threads = shallowRef<ChatThreadSummary[]>([initialThread]);
  const activeThreadId = ref<string>(initialThread.id);
  let mutatedBeforeHydrate = false;

  const defaultModel = CHAT_MODELS[0] ?? {
    contextWindow: 128_000,
    description: 'Built-in daemon & workspace operations engine',
    id: 'operon-ops-v1',
    model: 'operon-ops-v1',
    name: 'Operon Ops Copilot',
    provider: 'operon-ops' as const,
    providerLogo: 'vercel',
  };

  const settings = ref<EngineSettings>({
    apiKey: '',
    baseUrl: '',
    customModel: '',
    selectedModelId: defaultModel.id,
    sseUrl: '/api/v1/chat',
  });

  const mode = ref<ChatInteractionMode>('auto');
  const checkpointsByThread = shallowRef<Record<string, ChatCheckpointEntry[]>>(
    {},
  );

  async function hydrateWorkspace() {
    try {
      const remote = await chatClient.workspace.get();
      if (mutatedBeforeHydrate || !remote) return;

      if (Array.isArray(remote.threads) && remote.threads.length > 0) {
        threads.value = remote.threads;
        const resolvedActive =
          remote.activeThreadId &&
          remote.threads.some((t) => t.id === remote.activeThreadId)
            ? remote.activeThreadId
            : (remote.threads[0]?.id ?? initialThread.id);
        activeThreadId.value = resolvedActive;
      }

      if (remote.settings) {
        settings.value = {
          apiKey: remote.settings.apiKey ?? '',
          baseUrl: remote.settings.baseUrl ?? '',
          customModel: remote.settings.customModel ?? '',
          selectedModelId: remote.settings.selectedModelId || defaultModel.id,
          sseUrl: remote.settings.sseUrl || '/api/v1/chat',
        };
      }

      if (
        remote.checkpointsByThread &&
        typeof remote.checkpointsByThread === 'object'
      ) {
        checkpointsByThread.value = remote.checkpointsByThread as Record<
          string,
          ChatCheckpointEntry[]
        >;
      }
    } catch {
      // Daemon offline / standalone unit tests keep in-memory session cleanly.
    }
  }

  void hydrateWorkspace();

  const selectedModel = computed(
    () =>
      CHAT_MODELS.find((m) => m.id === settings.value.selectedModelId) ??
      defaultModel,
  );

  const sessionKey = computed(
    () =>
      `${activeThreadId.value}:${selectedModel.value.id}:${settings.value.baseUrl}:${settings.value.sseUrl}:${settings.value.customModel}`,
  );

  const activeCheckpoints = computed(
    () => checkpointsByThread.value[activeThreadId.value] ?? [],
  );

  const syncActiveThreadToSqlite = useDebounceFn((id: string) => {
    void chatClient.workspace.update({ activeThreadId: id }).catch(() => {});
  }, 150);

  const syncSettingsToSqlite = useDebounceFn((next: EngineSettings) => {
    void chatClient.workspace
      .update({
        settings: {
          apiKey: next.apiKey,
          baseUrl: next.baseUrl,
          customModel: next.customModel,
          selectedModelId: next.selectedModelId,
          sseUrl: next.sseUrl,
        },
      })
      .catch(() => {});
  }, 250);

  watch(activeThreadId, (id) => {
    void syncActiveThreadToSqlite(id);
  });

  watch(
    settings,
    (next) => {
      void syncSettingsToSqlite(next);
    },
    { deep: true },
  );

  function updateActiveThreadMeta(messages: ReadonlyArray<UIMessage>) {
    const active = threads.value.find((t) => t.id === activeThreadId.value);
    if (!active) return;

    const firstUser = messages.find((m) => m.role === 'user');
    const firstTitle = firstUser?.parts
      .filter((p) => p.type === 'text')
      .map((p) => p.content)
      .join(' ')
      .trim()
      .slice(0, 48);

    const nextTitle = firstTitle || active.title;
    if (active.messageCount === messages.length && active.title === nextTitle) {
      return;
    }

    mutatedBeforeHydrate = true;
    const updatedAt = new Date().toISOString();
    threads.value = threads.value.map((t) =>
      t.id === activeThreadId.value
        ? {
            ...t,
            messageCount: messages.length,
            title: nextTitle,
            updatedAt,
          }
        : t,
    );
  }

  function createNewThread() {
    mutatedBeforeHydrate = true;
    const created = createThreadSummary();
    threads.value = [created, ...threads.value];
    activeThreadId.value = created.id;
    void chatClient.threads.create(created).catch(() => {});
    void chatClient.workspace
      .update({ activeThreadId: created.id })
      .catch(() => {});
  }

  function selectThread(id: string) {
    mutatedBeforeHydrate = true;
    if (activeThreadId.value !== id) {
      activeThreadId.value = id;
    }
  }

  function deleteThread(id: string) {
    mutatedBeforeHydrate = true;
    const remaining = threads.value.filter((t) => t.id !== id);
    if (id in checkpointsByThread.value) {
      const { [id]: _removed, ...restCheckpoints } = checkpointsByThread.value;
      checkpointsByThread.value = restCheckpoints;
    }
    void chatClient.threads.remove(id).catch(() => {});

    if (remaining.length === 0) {
      const fresh = createThreadSummary();
      threads.value = [fresh];
      activeThreadId.value = fresh.id;
      void chatClient.workspace
        .update({ activeThreadId: fresh.id })
        .catch(() => {});
    } else {
      threads.value = remaining;
      if (activeThreadId.value === id) {
        const nextId = remaining[0]?.id ?? initialThread.id;
        activeThreadId.value = nextId;
        void chatClient.workspace
          .update({ activeThreadId: nextId })
          .catch(() => {});
      }
    }
  }

  function addCheckpoint(
    threadId: string,
    messages: ReadonlyArray<UIMessage>,
    label?: string,
  ) {
    mutatedBeforeHydrate = true;
    const snap = structuredClone(messages) as UIMessage[];
    const prev = checkpointsByThread.value[threadId] ?? [];
    const entry: ChatCheckpointEntry = {
      id: `ckpt_${Date.now().toString(36)}`,
      label:
        label || $t('chat.checkpointDefaultLabel', { count: prev.length + 1 }),
      messageCount: snap.length,
      messages: snap,
      timestamp: new Date().toISOString(),
    };
    checkpointsByThread.value = {
      ...checkpointsByThread.value,
      [threadId]: [...prev, entry],
    };
    void chatClient.threads.addCheckpoint(threadId, entry).catch(() => {});
    toast.success($t('chat.checkpointSaved', { label: entry.label }));
  }

  function updateEngineSettings(next: Partial<EngineSettings>) {
    mutatedBeforeHydrate = true;
    settings.value = { ...settings.value, ...next };
  }

  return {
    activeCheckpoints,
    activeThreadId,
    addCheckpoint,
    createNewThread,
    deleteThread,
    mode,
    selectedModel,
    selectThread,
    sessionKey,
    settings,
    threads,
    updateActiveThreadMeta,
    updateEngineSettings,
  };
}

export function useOperonSession(params: {
  mode: () => ChatInteractionMode;
  modelId: string;
  modelName: string;
  onMessagesChange: (messages: ReadonlyArray<UIMessage>) => void;
  provider: string;
  settings: EngineSettings;
  threadId: string;
  threadTitle?: string;
}) {
  const kernel = useKernel();
  const client = createKernelDaemonClient(kernel.api);
  const daemon = useDaemonHeartbeat({ intervalMs: 5000 });
  const tools = createOperonClientTools(kernel);
  const drafts = shallowRef<AttachmentDraft[]>([]);

  const chat = useChat({
    connection: resolveChatConnection(
      params.settings,
      params.modelId,
      params.modelName,
      params.provider,
    ),
    persistence: createSqliteChatPersistence(
      client,
      () => params.threadTitle,
    ),
    threadId: params.threadId,
    tools: [...tools],
  });

  watch(
    () => chat.messages.value,
    (msgs) => {
      params.onMessagesChange(msgs);
    },
    { flush: 'post', immediate: true },
  );

  async function submitPrompt(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed && drafts.value.length === 0) return;

    const attachmentContext =
      drafts.value.length > 0
        ? `\n\n${drafts.value
            .map(
              (a) =>
                `[Attachment: ${a.name} (${a.size}B)]\n\`\`\`text\n${a.textPreview}\n\`\`\``,
            )
            .join('\n')}`
        : '';

    const content = `${trimmed}${attachmentContext}`.trim();
    drafts.value = [];

    const firstPromptTitle =
      params.threadTitle && params.threadTitle !== 'New Session'
        ? params.threadTitle
        : trimmed.slice(0, 48) || undefined;
    if (firstPromptTitle) {
      // Ensure thread title updates cleanly alongside persistence.
      void client.chat.threads
        .saveState(params.threadId, {
          state: { messages: chat.messages.value },
          title: firstPromptTitle,
        })
        .catch(() => {});
    }

    await chat.sendMessage(content);
  }

  function addAttachment(draft: AttachmentDraft) {
    drafts.value = [...drafts.value, draft];
  }

  function removeAttachment(id: string) {
    drafts.value = drafts.value.filter((d) => d.id !== id);
  }

  return {
    addAttachment,
    chat,
    daemon,
    drafts,
    kernel,
    removeAttachment,
    submitPrompt,
  };
}
