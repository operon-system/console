<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';

import { Page } from '@operon/common-ui';

import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@operon-core/shadcn-ui';

import { useMediaQuery } from '@vueuse/core';

import ChatThreadSidebar from '../components/ChatThreadSidebar.vue';
import ChatWorkspaceSession from '../components/ChatWorkspaceSession.vue';
import { useChatWorkspaceState } from '../composables/use-operon-chat';
import { $t, ensureAppLocales } from '../locales';

defineOptions({ name: 'ChatIndexView' });

const isDesktop = useMediaQuery('(min-width: 1024px)');
const sidebarOpen = ref(false);
const mobileSheetOpen = ref(false);

const {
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
} = useChatWorkspaceState();

const activeThreadTitle = computed(
  () =>
    threads.value.find((t) => t.id === activeThreadId.value)?.title ||
    $t('chat.newChat'),
);

onMounted(() => {
  void ensureAppLocales();
});

function handleToggleSidebar() {
  if (isDesktop.value) {
    sidebarOpen.value = !sidebarOpen.value;
  } else {
    mobileSheetOpen.value = !mobileSheetOpen.value;
  }
}

function handleSelectThread(id: string) {
  selectThread(id);
  mobileSheetOpen.value = false;
}
</script>

<template>
  <Page
    :auto-content-height="true"
    content-class="flex min-h-0 flex-1 flex-col overflow-hidden p-0"
  >
    <ResizablePanelGroup
      direction="horizontal"
      class="size-full min-h-0 flex-1"
    >
      <ResizablePanel
        v-if="isDesktop && sidebarOpen"
        :default-size="22"
        :max-size="35"
        :min-size="16"
        class="min-w-0"
      >
        <ChatThreadSidebar
          :active-thread-id="activeThreadId"
          :threads="threads"
          @create="createNewThread"
          @remove="deleteThread"
          @select="handleSelectThread"
        />
      </ResizablePanel>

      <ResizableHandle v-if="isDesktop && sidebarOpen" with-handle />

      <ResizablePanel :default-size="sidebarOpen ? 78 : 100" class="min-w-0">
        <ChatWorkspaceSession
          :key="sessionKey"
          :checkpoints="activeCheckpoints"
          :mode="mode"
          :selected-model="selectedModel"
          :settings="settings"
          :thread-id="activeThreadId"
          :thread-title="activeThreadTitle"
          @messages-change="updateActiveThreadMeta"
          @new-chat="createNewThread"
          @save-checkpoint="addCheckpoint(activeThreadId, $event)"
          @select-model="updateEngineSettings({ selectedModelId: $event })"
          @toggle-sidebar="handleToggleSidebar"
          @update:mode="mode = $event"
          @update-settings="updateEngineSettings"
        />
      </ResizablePanel>
    </ResizablePanelGroup>

    <Sheet v-if="!isDesktop" v-model:open="mobileSheetOpen">
      <SheetContent side="left" class="w-72 p-0">
        <SheetHeader class="sr-only">
          <SheetTitle>{{ $t('chat.threadsTitle') }}</SheetTitle>
          <SheetDescription>{{ $t('chat.threadsTitle') }}</SheetDescription>
        </SheetHeader>
        <ChatThreadSidebar
          :active-thread-id="activeThreadId"
          :threads="threads"
          @create="createNewThread"
          @remove="deleteThread"
          @select="handleSelectThread"
        />
      </SheetContent>
    </Sheet>
  </Page>
</template>
