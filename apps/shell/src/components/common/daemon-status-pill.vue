<script lang="ts" setup>
import { computed } from 'vue';

import { useBackgroundTasks, useDaemonHeartbeat } from '@operon/kernel';

import { Badge, Button } from '@operon-core/shadcn-ui';

import { Activity } from '@lucide/vue';

import { $t } from '#/locales';

defineOptions({ name: 'DaemonStatusPill' });

const daemon = useDaemonHeartbeat({ autoStart: false });
const backgroundTasks = useBackgroundTasks();

const isUnreachable = computed(() => daemon.status.value === 'unreachable');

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
        ? `${$t('page.overview.daemonUnreachable')} (#${daemon.retryCount.value})`
        : $t('page.overview.daemonUnreachable');
    }
  }
});

const dotClass = computed(() => {
  switch (daemon.status.value) {
    case 'healthy': {
      return 'bg-success';
    }
    case 'checking': {
      return 'bg-muted-foreground animate-pulse';
    }
    default: {
      return 'bg-warning';
    }
  }
});

const tooltipTitle = computed(
  () =>
    `${$t('page.backgroundTasks.title')} · ${$t('page.overview.daemonStatus')}: ${statusLabel.value}`,
);

function handleClick() {
  if (isUnreachable.value) {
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
    :variant="isUnreachable ? 'outline' : 'ghost'"
    :title="tooltipTitle"
    :aria-label="tooltipTitle"
    :class="
      isUnreachable
        ? 'h-7 gap-1.5 border-warning/40 bg-warning/10 px-2.5 text-xs font-medium text-warning hover:bg-warning/20 hover:text-warning'
        : 'h-8 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground'
    "
    @click="handleClick"
  >
    <template v-if="isUnreachable">
      <span
        class="size-2 shrink-0 rounded-full"
        :class="dotClass"
        aria-hidden="true"
      ></span>
      <span class="hidden sm:inline">{{
        $t('page.overview.daemonUnreachable')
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
