<script lang="ts" setup>
import type { Component } from 'vue';

import { onMounted, ref } from 'vue';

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
  Plus,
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
    :unmount-on-hide="true"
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
          <Badge variant="outline">
            {{
              $t('workflows.workspaceBadge', {
                id: store.activeWorkspaceId,
              })
            }}
          </Badge>
          <Button
            v-if="activeTab !== 'builder'"
            size="sm"
            variant="default"
            @click="activeTab = 'builder'"
          >
            <Plus class="mr-1 size-3.5" />
            {{ $t('workflows.newWorkflowAction') }}
          </Button>
          <Button
            :disabled="store.loading"
            size="sm"
            variant="outline"
            @click="store.loadAll()"
          >
            <RefreshCw class="mr-1.5 size-3.5" />
            {{ $t('workflows.refresh') }}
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
          <BlocksTablePanel @open-builder="activeTab = 'builder'" />
        </TabsContent>

        <TabsContent
          value="builder"
          class="mt-0 flex min-h-0 flex-1 flex-col overflow-y-auto pr-1"
        >
          <BuilderPanel />
        </TabsContent>

        <TabsContent
          value="runs"
          class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <RunsPanel />
        </TabsContent>
      </div>
    </Page>
  </Tabs>
</template>
