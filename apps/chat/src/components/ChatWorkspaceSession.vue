<script setup lang="ts">
import type { UIMessage } from '@tanstack/ai';

import type {
  ChatCheckpointEntry,
  ChatInteractionMode,
  ChatModelOption,
  EngineSettings,
} from '../types';

import { computed, ref } from 'vue';

import { MessageScrollerProvider } from '@operon-core/shadcn-ui';

import { useOperonSession } from '../composables/use-operon-chat';
import ChatComposer from './ChatComposer.vue';
import ChatEmptyState from './ChatEmptyState.vue';
import ChatMessageList from './ChatMessageList.vue';
import ChatTopBar from './ChatTopBar.vue';

const props = defineProps<{
  checkpoints: ChatCheckpointEntry[];
  mode: ChatInteractionMode;
  selectedModel: ChatModelOption;
  settings: EngineSettings;
  threadId: string;
  threadTitle: string;
}>();

const emit = defineEmits<{
  messagesChange: [messages: ReadonlyArray<UIMessage>];
  newChat: [];
  saveCheckpoint: [messages: ReadonlyArray<UIMessage>];
  selectModel: [modelId: string];
  toggleSidebar: [];
  'update:mode': [mode: ChatInteractionMode];
  updateSettings: [next: Partial<EngineSettings>];
}>();

const session = useOperonSession({
  mode: () => props.mode,
  modelId: props.selectedModel.id,
  modelName: props.selectedModel.model,
  onMessagesChange: (msgs) => emit('messagesChange', msgs),
  provider: props.selectedModel.provider,
  settings: props.settings,
  threadId: props.threadId,
});

const messages = session.chat.messages;
const isLoading = session.chat.isLoading;
const error = session.chat.error;
const queue = session.chat.queue;

const isHealthy = computed(() => session.daemon.status.value === 'healthy');
const isChecking = computed(
  () =>
    session.daemon.status.value === 'checking' &&
    session.daemon.lastCheckedAt.value === null,
);

const scrollToBottomNonce = ref(0);

async function handleSubmitPrompt(rawText: string) {
  scrollToBottomNonce.value += 1;
  await session.submitPrompt(rawText);
  scrollToBottomNonce.value += 1;
}

function handleRestoreCheckpoint(id: string) {
  const found = props.checkpoints.find((c) => c.id === id);
  if (!found) return;
  session.chat.setMessages(structuredClone(found.messages));
}

function handleApproveInterrupt(approved: boolean) {
  session.chat.resolveInterrupts(approved);
}
</script>

<template>
  <div class="flex size-full min-h-0 flex-col bg-background">
    <ChatTopBar
      :can-save-checkpoint="messages.length > 0 && !isLoading"
      :daemon-checking="isChecking"
      :daemon-healthy="isHealthy"
      :settings="settings"
      :thread-title="threadTitle"
      @new-chat="emit('newChat')"
      @save-checkpoint="emit('saveCheckpoint', messages)"
      @toggle-sidebar="emit('toggleSidebar')"
      @update-settings="emit('updateSettings', $event)"
    />

    <div class="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <ChatEmptyState
        v-if="messages.length === 0"
        :daemon-checking="isChecking"
        :daemon-healthy="isHealthy"
        :workspace-name="
          session.kernel.workspace.activeName || 'Local Workspace'
        "
        @select="handleSubmitPrompt($event)"
      />

      <MessageScrollerProvider
        v-else
        :auto-scroll="true"
        default-scroll-position="end"
      >
        <ChatMessageList
          :checkpoints="checkpoints"
          :error="error"
          :is-loading="isLoading"
          :messages="messages"
          :queue-length="queue.length"
          :scroll-nonce="scrollToBottomNonce"
          @approve-interrupt="handleApproveInterrupt"
          @launch-browser="handleSubmitPrompt(`/start-browser ${$event}`)"
          @reload="session.chat.reload()"
          @restore-checkpoint="handleRestoreCheckpoint"
          @retry-daemon="handleSubmitPrompt('/daemon')"
        />
      </MessageScrollerProvider>
    </div>

    <ChatComposer
      :drafts="session.drafts.value"
      :is-loading="isLoading"
      :mode="mode"
      :selected-model="selectedModel"
      @add-attachment="session.addAttachment"
      @remove-attachment="session.removeAttachment"
      @select-model="emit('selectModel', $event)"
      @stop="session.chat.stop()"
      @submit="handleSubmitPrompt"
      @update:mode="emit('update:mode', $event)"
    />
  </div>
</template>
