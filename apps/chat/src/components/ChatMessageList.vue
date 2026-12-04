<script setup lang="ts">
import type { UIMessage } from '@tanstack/ai';

import type { ChatCheckpointEntry } from '../types';

import { nextTick, onBeforeUnmount, onMounted, watch } from 'vue';

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Marker,
  MarkerContent,
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerViewport,
  useMessageScroller,
} from '@operon-core/shadcn-ui';

import { AlertCircle } from '@lucide/vue';

import { $t } from '../locales';
import ChatMessageTurn from './ChatMessageTurn.vue';

const props = defineProps<{
  checkpoints: ChatCheckpointEntry[];
  error: Error | null | undefined;
  isLoading: boolean;
  messages: ReadonlyArray<UIMessage>;
  queueLength: number;
  scrollNonce: number;
}>();

const emit = defineEmits<{
  approveInterrupt: [approved: boolean];
  launchBrowser: [profileId: string];
  reload: [];
  restoreCheckpoint: [id: string];
  retryDaemon: [];
}>();

const { scrollToEnd } = useMessageScroller();

function checkpointsForIndex(idx: number): ChatCheckpointEntry[] {
  const count = idx + 1;
  return props.checkpoints.filter((c) => c.messageCount === count);
}

let scrollFrame: number | undefined;

function cancelScrollFrame() {
  if (
    scrollFrame !== undefined &&
    typeof window !== 'undefined' &&
    typeof window.cancelAnimationFrame === 'function'
  ) {
    window.cancelAnimationFrame(scrollFrame);
    scrollFrame = undefined;
  }
}

async function scrollToBottom(behavior: ScrollBehavior = 'smooth') {
  await nextTick();
  scrollToEnd({ behavior });
  if (
    typeof window !== 'undefined' &&
    typeof window.requestAnimationFrame === 'function'
  ) {
    cancelScrollFrame();
    scrollFrame = window.requestAnimationFrame(() => {
      scrollFrame = undefined;
      scrollToEnd({ behavior });
    });
  }
}

onBeforeUnmount(cancelScrollFrame);

onMounted(() => {
  void scrollToBottom('auto');
});

watch(
  () => props.scrollNonce,
  (next, prev) => {
    if (next > 0 && next !== prev) {
      void scrollToBottom('smooth');
    }
  },
  { flush: 'post' },
);

watch(
  () => props.messages.length,
  (next, prev) => {
    if (next > prev && props.messages[next - 1]?.role === 'user') {
      void scrollToBottom('smooth');
    }
  },
  { flush: 'post' },
);
</script>

<template>
  <MessageScroller class="min-h-0 flex-1">
    <MessageScrollerViewport class="px-3 py-4 sm:px-6">
      <MessageScrollerContent
        class="mx-auto flex w-full max-w-4xl flex-col gap-5 pb-4"
      >
        <Marker variant="separator">
          <MarkerContent>
            <span>{{ $t('chat.sessionStarted') }}</span>
          </MarkerContent>
        </Marker>

        <MessageScrollerItem
          v-for="(msg, idx) in messages"
          :key="msg.id"
          :message-id="msg.id"
        >
          <ChatMessageTurn
            :checkpoints-after-turn="checkpointsForIndex(idx)"
            :is-last="idx === messages.length - 1"
            :is-streaming="isLoading"
            :message="msg"
            @approve-interrupt="emit('approveInterrupt', $event)"
            @launch-browser="emit('launchBrowser', $event)"
            @reload="emit('reload')"
            @restore-checkpoint="emit('restoreCheckpoint', $event)"
            @retry-daemon="emit('retryDaemon')"
          />
        </MessageScrollerItem>

        <Alert v-if="error" variant="destructive">
          <AlertCircle class="size-4" />
          <AlertTitle>{{ $t('chat.errorTitle') }}</AlertTitle>
          <AlertDescription>{{ error.message }}</AlertDescription>
        </Alert>

        <div v-if="queueLength > 0" class="flex items-center justify-end gap-2">
          <Badge variant="outline">
            {{ $t('chat.queuedCount', { count: queueLength }) }}
          </Badge>
        </div>
      </MessageScrollerContent>
    </MessageScrollerViewport>

    <MessageScrollerButton />
  </MessageScroller>
</template>
