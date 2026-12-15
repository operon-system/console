<script setup lang="ts">
import type { ChatRecallMatch, ChatThreadSummary } from '../types';

import { computed, getCurrentInstance, ref, watch } from 'vue';

import { confirm, EmptyState } from '@operon/common-ui';
import {
  createKernelGatewayClient,
  createMockKernel,
  useKernel,
} from '@operon/kernel';

import {
  Badge,
  Button,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  ScrollArea,
} from '@operon-core/shadcn-ui';

import { MessageSquare, Plus, Search, Trash2 } from '@lucide/vue';
import { useDebounceFn } from '@vueuse/core';

import { $t } from '../locales';

const props = defineProps<{
  activeThreadId: string;
  threads: ChatThreadSummary[];
}>();

const emit = defineEmits<{
  create: [];
  remove: [id: string];
  select: [id: string];
}>();

const kernel = getCurrentInstance() ? useKernel() : createMockKernel();
const client = createKernelGatewayClient(kernel.api);

const query = ref('');
const recallMatches = ref<ChatRecallMatch[] | null>(null);

const runFtsRecall = useDebounceFn(async (raw: string) => {
  const q = raw.trim();
  if (q.length < 2) {
    recallMatches.value = null;
    return;
  }
  try {
    const res = await client.chat.recall({
      limit: 20,
      q,
      workspaceId: kernel.workspace.activeId || undefined,
    });
    recallMatches.value = res.matches;
  } catch {
    recallMatches.value = null;
  }
}, 220);

watch(query, (next) => {
  if (!next.trim()) {
    recallMatches.value = null;
    return;
  }
  void runFtsRecall(next);
});

async function requestDelete(id: string) {
  await confirm({
    beforeClose: ({ isConfirm }) => {
      if (isConfirm) emit('remove', id);
      return true;
    },
    cancelText: $t('chat.cancel'),
    confirmText: $t('chat.delete'),
    content: $t('chat.deleteThreadConfirmDesc'),
    icon: 'warning',
    title: $t('chat.deleteThreadConfirmTitle'),
  }).catch(() => {});
}

interface SidebarThreadRow extends ChatThreadSummary {
  snippet?: string;
}

const filteredThreads = computed<SidebarThreadRow[]>(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return props.threads;
  if (recallMatches.value !== null) {
    return recallMatches.value.map((m) => ({
      createdAt: m.updatedAt,
      id: m.threadId,
      messageCount: m.messageCount,
      snippet: m.snippet,
      title: m.title,
      updatedAt: m.updatedAt,
      workspaceId: m.workspaceId,
    }));
  }
  return props.threads.filter((t) => t.title.toLowerCase().includes(q));
});
</script>

<template>
  <aside
    class="flex size-full min-h-0 flex-col border-r border-border bg-card/40"
  >
    <div
      class="flex items-center justify-between gap-2 border-b border-border px-3 py-2.5"
    >
      <span
        class="truncate text-xs font-semibold tracking-wide text-muted-foreground uppercase"
      >
        {{ $t('chat.threadsTitle') }}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        :title="$t('chat.newChat')"
        @click="emit('create')"
      >
        <Plus />
        <span class="sr-only">{{ $t('chat.newChat') }}</span>
      </Button>
    </div>

    <div class="p-2.5">
      <InputGroup class="h-8">
        <InputGroupAddon align="inline-start">
          <Search />
        </InputGroupAddon>
        <InputGroupInput
          v-model="query"
          class="h-8 text-xs"
          :placeholder="$t('chat.searchThreads')"
        />
      </InputGroup>
    </div>

    <ScrollArea class="min-h-0 flex-1 px-2 pb-2">
      <EmptyState
        v-if="filteredThreads.length === 0"
        class="py-8"
        :description="$t('chat.noThreadsDesc')"
        :icon="MessageSquare"
        :title="$t('chat.noThreadsTitle')"
      />

      <div v-else class="flex flex-col gap-1">
        <div
          v-for="thread in filteredThreads"
          :key="thread.id"
          class="group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition-colors"
          :class="
            thread.id === activeThreadId
              ? 'bg-accent text-accent-foreground'
              : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
          "
        >
          <button
            type="button"
            class="flex min-w-0 flex-1 flex-col gap-0.5 text-left"
            @click="emit('select', thread.id)"
          >
            <span class="truncate font-medium text-foreground">
              {{ thread.title }}
            </span>
            <span
              v-if="thread.snippet"
              class="line-clamp-2 text-[11px] text-muted-foreground"
            >
              {{ thread.snippet }}
            </span>
            <span
              class="flex items-center gap-1.5 text-xs text-muted-foreground"
            >
              <Badge
                variant="outline"
                class="h-4 px-1 text-xs font-mono tabular-nums"
              >
                {{ thread.messageCount }}
              </Badge>
              <span class="truncate">
                {{
                  new Date(thread.updatedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                }}
              </span>
            </span>
          </button>

          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            class="shrink-0 opacity-0 transition-opacity group-hover:opacity-100"
            :title="$t('chat.deleteThread')"
            @click.stop="requestDelete(thread.id)"
          >
            <Trash2 />
          </Button>
        </div>
      </div>
    </ScrollArea>
  </aside>
</template>
