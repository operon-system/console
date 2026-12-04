<script setup lang="ts">
import { computed, ref } from 'vue';

import { SecondarySidebarHost } from '@operon/common-ui';
import { useBackgroundTasks, useDaemonHeartbeat } from '@operon/kernel';

import {
  Badge,
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Separator,
} from '@operon-core/shadcn-ui';
import { useWorkbenchService } from '@operon-core/vscode-layout';

import { Activity, ChevronDown, ExternalLink, RefreshCw, X } from '@lucide/vue';

import { $t } from '#/locales';

defineOptions({ name: 'AuxiliaryActivityPanel' });

const workbench = useWorkbenchService();
const daemon = useDaemonHeartbeat({ autoStart: false });
const tasks = useBackgroundTasks({ autoStart: false });

const daemonStatusText = computed(() => {
  switch (daemon.status.value) {
    case 'checking': {
      return $t('page.overview.daemonChecking');
    }
    case 'healthy': {
      return $t('page.overview.daemonHealthy');
    }
    default: {
      return $t('page.overview.daemonOffline');
    }
  }
});

const daemonDotClass = computed(() => {
  switch (daemon.status.value) {
    case 'checking': {
      return 'bg-muted-foreground animate-pulse';
    }
    case 'healthy': {
      return 'bg-success';
    }
    default: {
      return 'bg-warning';
    }
  }
});

const recentProcesses = computed(() => tasks.processes.value.slice(0, 8));

const hasScreenSlot = ref(false);
const userToggledTasks = ref<boolean | null>(null);
const tasksSectionOpen = computed({
  get: () => {
    if (!hasScreenSlot.value) {
      return true;
    }
    if (userToggledTasks.value !== null) {
      return userToggledTasks.value;
    }
    return tasks.totalActiveCount.value > 0;
  },
  set: (value: boolean) => {
    userToggledTasks.value = value;
  },
});
</script>

<template>
  <div class="flex h-full flex-col">
    <div
      data-layout-region="workbench-auxiliary-topbar"
      class="sticky top-0 z-10 flex h-9 shrink-0 items-center justify-between border-b border-sidebar-border/60 bg-sidebar/95 px-3 text-xs font-medium text-muted-foreground backdrop-blur-sm"
    >
      <span class="truncate uppercase tracking-wider">
        {{
          hasScreenSlot
            ? $t('page.app.menu_secondary_sidebar')
            : $t('page.backgroundTasks.title')
        }}
      </span>
      <div class="flex items-center gap-0.5">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          :title="$t('page.backgroundTasks.refresh')"
          :aria-label="$t('page.backgroundTasks.refresh')"
          @click="tasks.refresh()"
        >
          <RefreshCw />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          :title="$t('page.backgroundTasks.title')"
          :aria-label="$t('page.backgroundTasks.title')"
          @click="tasks.openDrawer()"
        >
          <ExternalLink />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          :title="$t('page.app.toggle_sidebar_right')"
          :aria-label="$t('page.app.toggle_sidebar_right')"
          @click="workbench.toggleAuxiliary()"
        >
          <X />
        </Button>
      </div>
    </div>

    <SecondarySidebarHost @content-change="hasScreenSlot = $event" />

    <Collapsible
      v-model:open="tasksSectionOpen"
      :disabled="!hasScreenSlot"
      :class="hasScreenSlot && 'border-t border-sidebar-border/60'"
    >
      <CollapsibleTrigger
        v-if="hasScreenSlot"
        class="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:bg-sidebar-accent/50 hover:text-foreground"
      >
        <span class="flex min-w-0 items-center gap-1.5">
          <ChevronDown
            class="size-3.5 shrink-0 transition-transform duration-150"
            :class="!tasksSectionOpen && '-rotate-90'"
          />
          <span class="truncate">{{ $t('page.backgroundTasks.title') }}</span>
        </span>
        <span class="flex shrink-0 items-center gap-1.5">
          <span
            class="size-2 shrink-0 rounded-full"
            :class="daemonDotClass"
          ></span>
          <Badge
            v-if="tasks.totalActiveCount.value > 0"
            variant="secondary"
            class="h-4 px-1.5 text-[10px] tabular-nums"
          >
            {{ tasks.totalActiveCount.value }}
          </Badge>
        </span>
      </CollapsibleTrigger>

      <CollapsibleContent class="flex flex-col gap-3 p-3 text-xs">
        <div
          class="flex items-center justify-between rounded-md border border-sidebar-border/60 bg-background/40 px-2.5 py-2"
        >
          <div class="flex min-w-0 items-center gap-2">
            <span
              class="size-2 shrink-0 rounded-full"
              :class="daemonDotClass"
            ></span>
            <div class="min-w-0">
              <p class="truncate font-medium text-foreground">
                {{ $t('page.overview.daemonStatus') }}
              </p>
              <p class="truncate text-muted-foreground">
                {{ daemonStatusText }}
              </p>
            </div>
          </div>
          <Button
            v-if="daemon.status.value === 'offline'"
            type="button"
            variant="outline"
            size="xs"
            @click="daemon.checkNow(true)"
          >
            {{ $t('page.overview.retryCheck') }}
          </Button>
        </div>

        <Separator v-if="!hasScreenSlot" />

        <div
          v-if="!hasScreenSlot"
          class="flex items-center justify-between text-muted-foreground"
        >
          <span class="font-medium text-foreground">
            {{ $t('page.backgroundTasks.processesTitle') }}
          </span>
          <Badge
            v-if="tasks.totalActiveCount.value > 0"
            variant="secondary"
            class="tabular-nums"
          >
            {{ tasks.totalActiveCount.value }}
          </Badge>
        </div>

        <Empty v-if="recentProcesses.length === 0" class="py-5">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Activity />
            </EmptyMedia>
            <EmptyTitle class="text-xs">
              {{ $t('page.backgroundTasks.emptyTitle') }}
            </EmptyTitle>
            <EmptyDescription class="text-xs">
              {{ $t('page.backgroundTasks.emptyDesc') }}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>

        <div v-else class="flex flex-col gap-1.5">
          <button
            v-for="proc in recentProcesses"
            :key="proc.runId"
            type="button"
            class="flex w-full items-center justify-between gap-2 rounded-md border border-sidebar-border/60 bg-background/40 px-2.5 py-2 text-left transition-colors hover:bg-accent"
            @click="tasks.openDrawer()"
          >
            <span class="min-w-0 flex-1 truncate font-medium text-foreground">
              {{ proc.label }}
            </span>
            <Badge variant="outline" class="shrink-0 capitalize">
              {{ proc.status }}
            </Badge>
          </button>
        </div>
      </CollapsibleContent>
    </Collapsible>
  </div>
</template>
