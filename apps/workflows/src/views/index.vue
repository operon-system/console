<script lang="ts" setup>
import type { Component } from 'vue';

import { onMounted, ref, watch } from 'vue';

import { Page } from '@operon/common-ui';

import {
  Badge,
  Button,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';

import {
  Activity,
  Blocks,
  Layers,
  MessageSquare,
  RefreshCw,
  Sparkles,
} from '@lucide/vue';

import BlocksTablePanel from '../components/BlocksTablePanel.vue';
import BuilderPanel from '../components/BuilderPanel.vue';
import RunsPanel from '../components/RunsPanel.vue';
import WorkflowsTablePanel from '../components/WorkflowsTablePanel.vue';
import { $t } from '../locales';
import { useWorkflowsStore } from '../stores/workflows';

defineOptions({ name: 'WorkflowsIndexView' });

type CenterTab = 'blocks' | 'builder' | 'runs' | 'workflows';

interface CenterTabDefinition {
  icon: Component;
  id: CenterTab;
  label: () => string;
}

const store = useWorkflowsStore();
const activeTab = ref<CenterTab>('workflows');
const visitedTabs = ref<Set<CenterTab>>(new Set(['workflows']));

watch(activeTab, (tab) => {
  if (!visitedTabs.value.has(tab)) {
    visitedTabs.value = new Set(visitedTabs.value).add(tab);
  }
});

const centerTabs: readonly CenterTabDefinition[] = [
  {
    icon: Layers,
    id: 'workflows',
    label: () => $t('workflows.tabWorkflows'),
  },
  {
    icon: Blocks,
    id: 'blocks',
    label: () => $t('workflows.tabBlocks'),
  },
  {
    icon: Sparkles,
    id: 'builder',
    label: () => $t('workflows.tabBuilder'),
  },
  {
    icon: Activity,
    id: 'runs',
    label: () => $t('workflows.tabRuns'),
  },
];

onMounted(() => {
  void store.loadAll();
});
</script>

<template>
  <Tabs
    v-model="activeTab"
    :unmount-on-hide="false"
    class="flex h-full min-h-0 flex-col"
  >
    <Page content-class="flex min-h-0 flex-1 flex-col gap-3.5">
      <template #header-left>
        <TabsList
          class="scrollbar-none flex w-full max-w-full flex-nowrap items-center justify-start overflow-x-auto sm:inline-flex sm:w-fit"
        >
          <TabsTrigger
            v-for="tab in centerTabs"
            :key="tab.id"
            :value="tab.id"
            class="text-ui-label shrink-0 whitespace-nowrap"
          >
            <component :is="tab.icon" />
            <span>{{ tab.label() }}</span>
            <Badge
              v-if="tab.id === 'runs' && store.pendingGateCount > 0"
              class="ml-1"
              variant="destructive"
            >
              {{ store.pendingGateCount }}
            </Badge>
          </TabsTrigger>
        </TabsList>
      </template>

      <template #header-right>
        <div class="flex items-center gap-2">
          <Button size="sm" variant="outline" @click="store.openAgentChat()">
            <MessageSquare data-icon="inline-start" />
            <span>{{ $t('workflows.openChatAction') }}</span>
          </Button>
          <Button
            v-if="activeTab === 'builder'"
            :disabled="store.loading"
            size="sm"
            variant="outline"
            @click="store.loadAll()"
          >
            <RefreshCw data-icon="inline-start" />
            <span>{{ $t('workflows.refresh') }}</span>
          </Button>
        </div>
      </template>

      <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <TabsContent
          value="workflows"
          class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <WorkflowsTablePanel
            @open-builder="activeTab = 'builder'"
            @runs-queued="activeTab = 'runs'"
          />
        </TabsContent>

        <TabsContent
          value="blocks"
          class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <BlocksTablePanel
            v-if="visitedTabs.has('blocks')"
            @open-builder="activeTab = 'builder'"
          />
        </TabsContent>

        <TabsContent
          value="builder"
          class="mt-0 flex min-h-0 flex-1 flex-col overflow-y-auto pr-1"
        >
          <BuilderPanel v-if="visitedTabs.has('builder')" />
        </TabsContent>

        <TabsContent
          value="runs"
          class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <RunsPanel v-if="visitedTabs.has('runs')" />
        </TabsContent>
      </div>
    </Page>
  </Tabs>
</template>
