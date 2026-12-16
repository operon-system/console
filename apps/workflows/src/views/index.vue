<script lang="ts" setup>
import { onMounted, ref } from 'vue';

import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';

import { Layers, RefreshCw } from '@lucide/vue';

import BuilderPanel from '../components/BuilderPanel.vue';
import LibraryPanel from '../components/LibraryPanel.vue';
import RunsPanel from '../components/RunsPanel.vue';
import { $t } from '../locales';
import { useWorkflowsStore } from '../stores/workflows';

defineOptions({ name: 'WorkflowsIndexView' });

const store = useWorkflowsStore();
const activeTab = ref('builder');

onMounted(() => {
  void store.loadAll();
});
</script>

<template>
  <div class="flex flex-col gap-4 p-6">
    <Card class="border-border shadow-none">
      <CardHeader class="flex flex-row items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <Layers class="text-primary size-5" />
          <div>
            <CardTitle class="text-lg">
              {{ $t('workflows.title') }}
            </CardTitle>
            <CardDescription>
              {{ $t('workflows.description') }}
            </CardDescription>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <Badge variant="outline">
            {{
              $t('workflows.workspaceBadge', {
                id: store.activeWorkspaceId,
              })
            }}
          </Badge>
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
      </CardHeader>
    </Card>

    <Tabs v-model="activeTab" class="w-full">
      <TabsList>
        <TabsTrigger value="builder">
          {{ $t('workflows.tabBuilder') }}
        </TabsTrigger>
        <TabsTrigger value="library">
          {{ $t('workflows.tabLibrary') }} ({{ store.blocks.length }} /
          {{ store.workflows.length }})
        </TabsTrigger>
        <TabsTrigger value="runs">
          {{ $t('workflows.tabRuns') }}
          <Badge
            v-if="store.pendingGateCount > 0"
            class="ml-1.5"
            variant="destructive"
          >
            {{ store.pendingGateCount }}
          </Badge>
        </TabsTrigger>
      </TabsList>

      <TabsContent class="mt-4" value="builder">
        <BuilderPanel />
      </TabsContent>
      <TabsContent class="mt-4" value="library">
        <LibraryPanel @runs-queued="activeTab = 'runs'" />
      </TabsContent>
      <TabsContent class="mt-4" value="runs">
        <RunsPanel />
      </TabsContent>
    </Tabs>
  </div>
</template>
