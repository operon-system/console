<script lang="ts" setup>
import { computed } from 'vue';

import { useBackgroundTasks, useDaemonHeartbeat } from '@operon/kernel';

import { Badge, Button } from '@operon-core/shadcn-ui';

import { Activity } from '@lucide/vue';

import { $t } from '#/locales';

defineOptions({ name: 'DaemonStatusPill' });

const daemon = useDaemonHeartbeat({ autoStart: false });
const backgroundTasks = useBackgroundTasks();

const isOffline = computed(() => daemon.status.value === 'offline');

const statusLabel = computed(() => {
  switch (daemon.status.value) {
    case 'healthy': {
      return $t('page.overview.daemonHealthy');
    }
    case 'checking': {
      return $t('page.overview.daemonChecking');
    }
    default: {
      return daemon.retryCount.value > 0
        ? `${$t('page.overview.daemonOffline')} (#${daemon.retryCount.value})`
        : $t('page.overview.daemonOffline');
    }
  }
});

const dotClass = computed(() => {
  switch (daemon.status.value) {
    case 'healthy': {
      return 'bg-emerald-500';
    }
    case 'checking': {
      return 'bg-muted-foreground animate-pulse';
    }
    default: {
      return 'bg-amber-500';
    }
  }
});

const tooltipTitle = computed(
  () =>
    `${$t('page.backgroundTasks.title')} · ${$t('page.overview.daemonStatus')}: ${statusLabel.value}`,
);

function handleClick() {
  if (isOffline.value) {
    daemon.openDialog();
    void daemon.checkNow(true);
    return;
  }
  backgroundTasks.openDrawer();
}
</script>

<template>
  <Button
    type="button"
    size="sm"
    data-testid="header-daemon-status"
    :variant="isOffline ? 'outline' : 'ghost'"
    :title="tooltipTitle"
    :aria-label="tooltipTitle"
    :class="
      isOffline
        ? 'h-7 gap-1.5 border-amber-500/40 bg-amber-500/10 px-2.5 text-xs font-medium text-amber-600 hover:bg-amber-500/20 hover:text-amber-700 dark:text-amber-400 dark:hover:text-amber-300'
        : 'h-8 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground'
    "
    @click="handleClick"
  >
    <template v-if="isOffline">
      <span
        class="size-2 shrink-0 rounded-full"
        :class="dotClass"
        aria-hidden="true"
      ></span>
      <span class="hidden sm:inline">{{
        $t('page.overview.daemonOffline')
      }}</span>
    </template>

    <template v-else>
      <span class="relative inline-flex size-4 items-center justify-center">
        <Activity
          class="size-4"
          :class="[backgroundTasks.runningCount.value > 0 && 'text-primary']"
        />
        <span
          class="ring-header absolute -right-0.5 -bottom-0.5 size-1.5 rounded-full ring-2"
          :class="dotClass"
          aria-hidden="true"
        ></span>
      </span>
      <Badge
        v-if="backgroundTasks.totalActiveCount.value > 0"
        variant="secondary"
        class="h-4 min-w-4 px-1 text-[10px] tabular-nums"
      >
        {{ backgroundTasks.totalActiveCount.value }}
      </Badge>
    </template>
  </Button>
</template>
