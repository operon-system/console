<script lang="ts" setup>
import type { PanelTabId } from '@operon-core/vscode-layout';

import { computed, nextTick, ref, watch } from 'vue';

import { useBackgroundTasks } from '@operon/kernel';

import {
  Badge,
  Button,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';
import { useWorkbenchService } from '@operon-core/vscode-layout';

import {
  Activity,
  ChevronDown,
  ChevronUp,
  ScrollText,
  Server,
  Terminal,
  X,
} from '@lucide/vue';

import { useServiceStatuses } from '#/composables/use-service-statuses';
import { $t } from '#/locales';

import PanelOutputTab from './panel-output-tab.vue';
import PanelProcessesTab from './panel-processes-tab.vue';
import PanelServicesTab from './panel-services-tab.vue';
import PanelTerminalTab from './panel-terminal-tab.vue';

defineOptions({ name: 'WorkbenchPanel' });

const workbench = useWorkbenchService();
const tasks = useBackgroundTasks({ autoStart: false });
const { healthyCount, totalCount } = useServiceStatuses();

const terminalTabRef = ref<InstanceType<typeof PanelTerminalTab> | null>(null);
const visitedTabs = ref<Set<PanelTabId>>(
  new Set([workbench.activePanelTab.value]),
);

const activeTab = computed<PanelTabId>({
  get: () => workbench.activePanelTab.value,
  set: (value) => {
    workbench.setActivePanelTab(value);
  },
});

watch(
  [
    () => workbench.contextKeys.value.panelVisible,
    () => workbench.activePanelTab.value,
  ],
  async ([visible, tab]) => {
    visitedTabs.value.add(tab);
    if (visible && tab === 'terminal') {
      await nextTick();
      terminalTabRef.value?.focusActive();
    }
    if (visible && tab === 'tasks') {
      void tasks.refresh(true);
    }
  },
  { immediate: true },
);
</script>

<template>
  <Tabs
    v-model="activeTab"
    class="flex min-h-0 flex-1 flex-col gap-0"
    data-testid="workbench-panel"
  >
    <div
      class="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-sidebar px-2"
    >
      <TabsList
        class="h-8 gap-1 rounded-none bg-transparent p-0"
        aria-label="Workbench Panel Views"
      >
        <TabsTrigger
          value="terminal"
          data-testid="panel-tab-terminal"
          class="h-8 rounded-none border-b-2 border-transparent px-2.5 text-xs font-normal text-muted-foreground shadow-none data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
        >
          <Terminal class="size-3.5" />
          <span>{{ $t('page.backgroundTasks.panelTerminal') }}</span>
        </TabsTrigger>

        <TabsTrigger
          value="output"
          data-testid="panel-tab-output"
          class="h-8 rounded-none border-b-2 border-transparent px-2.5 text-xs font-normal text-muted-foreground shadow-none data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
        >
          <ScrollText class="size-3.5" />
          <span>{{ $t('page.backgroundTasks.panelOutput') }}</span>
        </TabsTrigger>

        <TabsTrigger
          value="tasks"
          data-testid="panel-tab-tasks"
          class="h-8 rounded-none border-b-2 border-transparent px-2.5 text-xs font-normal text-muted-foreground shadow-none data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
        >
          <Activity class="size-3.5" />
          <span>{{ $t('page.backgroundTasks.panelTasks') }}</span>
          <Badge
            v-if="tasks.totalActiveCount.value > 0"
            variant="secondary"
            class="h-4 min-w-4 px-1 text-[10px] tabular-nums"
          >
            {{ tasks.totalActiveCount.value }}
          </Badge>
        </TabsTrigger>

        <TabsTrigger
          value="services"
          data-testid="panel-tab-services"
          class="h-8 rounded-none border-b-2 border-transparent px-2.5 text-xs font-normal text-muted-foreground shadow-none data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
        >
          <Server class="size-3.5" />
          <span>{{ $t('page.backgroundTasks.panelServices') }}</span>
          <Badge
            variant="secondary"
            class="h-4 px-1 text-[10px] tabular-nums"
          >
            {{ healthyCount }}/{{ totalCount }}
          </Badge>
        </TabsTrigger>
      </TabsList>

      <div class="flex shrink-0 items-center gap-0.5">
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          data-testid="panel-maximize-btn"
          :aria-label="
            workbench.contextKeys.value.panelMaximized
              ? $t('page.backgroundTasks.panelRestore')
              : $t('page.backgroundTasks.panelMaximize')
          "
          :title="
            workbench.contextKeys.value.panelMaximized
              ? $t('page.backgroundTasks.panelRestore')
              : $t('page.backgroundTasks.panelMaximize')
          "
          @click="workbench.togglePanelMaximize()"
        >
          <ChevronDown v-if="workbench.contextKeys.value.panelMaximized" />
          <ChevronUp v-else />
        </Button>

        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          data-testid="panel-close-btn"
          :aria-label="$t('page.backgroundTasks.panelClose')"
          :title="$t('page.backgroundTasks.panelClose')"
          @click="workbench.togglePanel()"
        >
          <X />
        </Button>
      </div>
    </div>

    <TabsContent
      value="terminal"
      force-mount
      class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden data-[state=inactive]:hidden"
    >
      <PanelTerminalTab
        v-if="visitedTabs.has('terminal')"
        ref="terminalTabRef"
      />
    </TabsContent>

    <TabsContent
      value="output"
      force-mount
      class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden data-[state=inactive]:hidden"
    >
      <PanelOutputTab v-if="visitedTabs.has('output')" />
    </TabsContent>

    <TabsContent
      value="tasks"
      force-mount
      class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden data-[state=inactive]:hidden"
    >
      <PanelProcessesTab v-if="visitedTabs.has('tasks')" />
    </TabsContent>

    <TabsContent
      value="services"
      force-mount
      class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden data-[state=inactive]:hidden"
    >
      <PanelServicesTab v-if="visitedTabs.has('services')" />
    </TabsContent>
  </Tabs>
</template>
