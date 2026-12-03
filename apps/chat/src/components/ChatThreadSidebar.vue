<script setup lang="ts">
import type { ChatThreadSummary } from '../types';

import { computed, ref } from 'vue';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  ScrollArea,
} from '@operon-core/shadcn-ui';

import { MessageSquare, Plus, Search, Trash2 } from '@lucide/vue';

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

const query = ref('');
const pendingDeleteId = ref<null | string>(null);
const deleteDialogOpen = ref(false);

function requestDelete(id: string) {
  pendingDeleteId.value = id;
  deleteDialogOpen.value = true;
}

function confirmDelete() {
  if (!pendingDeleteId.value) return;
  emit('remove', pendingDeleteId.value);
  pendingDeleteId.value = null;
  deleteDialogOpen.value = false;
}

const filteredThreads = computed(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return props.threads;
  return props.threads.filter((t) => t.title.toLowerCase().includes(q));
});
</script>

<template>
  <aside
    class="flex size-full min-h-0 flex-col border-r border-border/60 bg-card/40"
  >
    <div
      class="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2.5"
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
      <Empty v-if="filteredThreads.length === 0" class="py-8">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <MessageSquare />
          </EmptyMedia>
          <EmptyTitle>{{ $t('chat.noThreadsTitle') }}</EmptyTitle>
          <EmptyDescription>
            {{ $t('chat.noThreadsDesc') }}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>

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
            <Trash2 class="size-3.5" />
          </Button>
        </div>
      </div>
    </ScrollArea>

    <AlertDialog v-model:open="deleteDialogOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {{ $t('chat.deleteThreadConfirmTitle') }}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {{ $t('chat.deleteThreadConfirmDesc') }}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{{ $t('chat.cancel') }}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" @click="confirmDelete">
            {{ $t('chat.delete') }}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </aside>
</template>
