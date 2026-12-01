<script lang="ts" setup>
import { computed } from 'vue';
import { useRouter } from 'vue-router';

import { useBackgroundTasks, useDaemonHeartbeat } from '@operon/kernel';

import { Button } from '@operon-core/shadcn-ui';

import { $t } from '#/locales';

defineOptions({ name: 'DaemonStatusPill' });

const props = withDefaults(defineProps<{ collapsed?: boolean }>(), {
  collapsed: false,
});

const router = useRouter();
const daemon = useDaemonHeartbeat({ intervalMs: 5000 });
const backgroundTasks = useBackgroundTasks({ autoStart: false });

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
      return 'bg-emerald-600 dark:bg-emerald-400';
    }
    case 'checking': {
      return 'bg-muted-foreground animate-pulse';
    }
    default: {
      return 'bg-amber-600 dark:bg-amber-400';
    }
  }
});

function handleClick() {
  if (daemon.status.value === 'healthy') {
    backgroundTasks.openDrawer();
    return;
  }
  daemon.openDialog();
  if (daemon.status.value !== 'checking') {
    void daemon.checkNow(true);
  }
  if (!router.currentRoute.value.path) {
    void router.push('/dashboard/overview');
  }
}
</script>

<template>
  <div>
    <Button
      type="button"
      variant="ghost"
      :size="props.collapsed ? 'icon' : 'sm'"
      :title="`${$t('page.overview.daemonStatus')}: ${statusLabel}`"
      class="w-full gap-2.5 text-ui-caption text-muted-foreground hover:bg-accent/60 hover:text-foreground"
      :class="props.collapsed ? 'justify-center px-0' : 'justify-start px-2'"
      @click="handleClick"
    >
      <span
        class="size-2 shrink-0 rounded-full"
        :class="dotClass"
        aria-hidden="true"
      ></span>
      <span v-if="!props.collapsed" class="truncate font-medium">
        {{ statusLabel }}
      </span>
    </Button>
  </div>
</template>
