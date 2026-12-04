import type { UIMessage } from '@tanstack/ai';

import type {
  AttachmentDraft,
  ChatCheckpointEntry,
  ChatInteractionMode,
  ChatThreadSummary,
  EngineSettings,
} from '../types';

import { computed, ref, shallowRef, watch } from 'vue';

import { useDaemonHeartbeat, useKernel } from '@operon/kernel';

import { toast } from '@operon-core/shadcn-ui';

import { localStoragePersistence, useChat } from '@tanstack/ai-vue';
import { tryOnScopeDispose, useDebounceFn } from '@vueuse/core';

import { CHAT_MODELS } from '../ai/catalog';
import { resolveChatConnection } from '../ai/local-ops-adapter';
import { createOperonClientTools } from '../ai/operon-tools';
import { $t } from '../locales';

const STORAGE_THREADS_KEY = 'operon:chat:threads';
const STORAGE_ACTIVE_THREAD_KEY = 'operon:chat:active-thread';
const STORAGE_SETTINGS_KEY = 'operon:chat:engine-settings';
const STORAGE_CHECKPOINTS_KEY = 'operon:chat:checkpoints';

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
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

export function useChatWorkspaceState() {
  const initialThreads = loadJson<ChatThreadSummary[]>(STORAGE_THREADS_KEY, []);
  const threads = shallowRef<ChatThreadSummary[]>(
    initialThreads.length > 0 ? initialThreads : [createThreadSummary()],
  );
  const activeThreadId = ref<string>(
    loadJson<string>(
      STORAGE_ACTIVE_THREAD_KEY,
      threads.value[0]?.id ?? 'thread_default',
    ),
  );

  const firstThreadId = threads.value[0]?.id ?? 'thread_default';
  if (!threads.value.some((t) => t.id === activeThreadId.value)) {
    activeThreadId.value = firstThreadId;
  }

  const defaultModel = CHAT_MODELS[0] ?? {
    contextWindow: 128_000,
    description: 'Built-in daemon & workspace operations engine',
    id: 'operon-ops-v1',
    model: 'operon-ops-v1',
    name: 'Operon Ops Copilot',
    provider: 'operon-ops' as const,
    providerLogo: 'vercel',
  };

  const settings = ref<EngineSettings>(
    loadJson<EngineSettings>(STORAGE_SETTINGS_KEY, {
      apiKey: '',
      baseUrl: '',
      customModel: '',
      selectedModelId: defaultModel.id,
      sseUrl: '/api/v1/chat',
    }),
  );

  const mode = ref<ChatInteractionMode>('auto');
  const checkpointsByThread = shallowRef<Record<string, ChatCheckpointEntry[]>>(
    loadJson<Record<string, ChatCheckpointEntry[]>>(
      STORAGE_CHECKPOINTS_KEY,
      {},
    ),
  );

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

  const persistThreads = useDebounceFn(() => {
    saveJson(STORAGE_THREADS_KEY, threads.value);
  }, 250);
  const persistActiveThread = useDebounceFn(() => {
    saveJson(STORAGE_ACTIVE_THREAD_KEY, activeThreadId.value);
  }, 250);
  const persistSettings = useDebounceFn(() => {
    saveJson(STORAGE_SETTINGS_KEY, settings.value);
  }, 250);
  const persistCheckpoints = useDebounceFn(() => {
    saveJson(STORAGE_CHECKPOINTS_KEY, checkpointsByThread.value);
  }, 250);

  function saveMetadataNow() {
    saveJson(STORAGE_THREADS_KEY, threads.value);
    saveJson(STORAGE_ACTIVE_THREAD_KEY, activeThreadId.value);
    saveJson(STORAGE_SETTINGS_KEY, settings.value);
    saveJson(STORAGE_CHECKPOINTS_KEY, checkpointsByThread.value);
  }

  tryOnScopeDispose(() => {
    saveMetadataNow();
  });

  watch(threads, () => {
    void persistThreads();
  });
  watch(activeThreadId, () => {
    void persistActiveThread();
  });
  watch(
    settings,
    () => {
      void persistSettings();
    },
    { deep: true },
  );
  watch(checkpointsByThread, () => {
    void persistCheckpoints();
  });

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

    threads.value = threads.value.map((t) =>
      t.id === activeThreadId.value
        ? {
            ...t,
            messageCount: messages.length,
            title: nextTitle,
            updatedAt: new Date().toISOString(),
          }
        : t,
    );
  }

  function createNewThread() {
    const created = createThreadSummary();
    threads.value = [created, ...threads.value];
    activeThreadId.value = created.id;
  }

  function selectThread(id: string) {
    if (activeThreadId.value !== id) {
      activeThreadId.value = id;
    }
  }

  function deleteThread(id: string) {
    const remaining = threads.value.filter((t) => t.id !== id);
    if (id in checkpointsByThread.value) {
      const { [id]: _removed, ...restCheckpoints } = checkpointsByThread.value;
      checkpointsByThread.value = restCheckpoints;
    }
    try {
      localStorage.removeItem(`operon-ai:${id}`);
    } catch {
      // ignore
    }
    if (remaining.length === 0) {
      const fresh = createThreadSummary();
      threads.value = [fresh];
      activeThreadId.value = fresh.id;
    } else {
      threads.value = remaining;
      if (activeThreadId.value === id) {
        activeThreadId.value = remaining[0]?.id ?? firstThreadId;
      }
    }
    saveMetadataNow();
  }

  function addCheckpoint(
    threadId: string,
    messages: ReadonlyArray<UIMessage>,
    label?: string,
  ) {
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
    saveMetadataNow();
    toast.success($t('chat.checkpointSaved', { label: entry.label }));
  }

  function updateEngineSettings(next: Partial<EngineSettings>) {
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
}) {
  const kernel = useKernel();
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
    persistence: localStoragePersistence({ keyPrefix: 'operon-ai:' }),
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

    drafts.value = [];
    await chat.sendMessage(`${trimmed}${attachmentContext}`.trim(), {
      body: { mode: params.mode() },
    });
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
