<script setup lang="ts">
import { ref, watch } from 'vue';

import { Button, Spinner } from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { OctagonX, Settings2, XCircle } from '@lucide/vue';

import { $t } from '../../locales';
import NewProfileActions from './new-profile-actions.vue';

const props = withDefaults(
  defineProps<{
    compactMobile?: boolean;
    killingAll: boolean;
    queuedCount?: number;
    runningCount: number;
  }>(),
  {
    compactMobile: false,
    queuedCount: 0,
  },
);

const emit = defineEmits<{
  cancelQueue: [];
  killAll: [];
  newProfile: [];
  openBatch: [];
  openSettings: [];
}>();

const confirmKillAll = ref(false);

watch(
  () => props.runningCount,
  (count) => {
    if (count === 0) {
      confirmKillAll.value = false;
    }
  },
);

function handleKillAllClick() {
  if (!confirmKillAll.value) {
    confirmKillAll.value = true;
    return;
  }
  confirmKillAll.value = false;
  emit('killAll');
}
</script>

<template>
  <div
    class="scrollbar-none flex w-auto max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto sm:flex-wrap sm:gap-2 sm:overflow-visible"
  >
    <Button
      v-if="queuedCount > 0"
      variant="outline"
      size="sm"
      class="border-warning/40 text-warning hover:bg-warning/10 hover:text-warning h-8 shrink-0 whitespace-nowrap text-xs font-normal shadow-none"
      data-testid="browsers-cancel-queue-btn"
      @click="emit('cancelQueue')"
    >
      <XCircle data-icon="inline-start" />
      <span>
        {{ $t('browsers.cmd_cancel_queue', { count: queuedCount }) }}
      </span>
    </Button>

    <Button
      v-if="runningCount > 0"
      :variant="confirmKillAll ? 'destructive' : 'outline'"
      size="sm"
      :class="
        cn(
          'h-8 shrink-0 whitespace-nowrap text-xs font-normal shadow-none',
          !confirmKillAll &&
            'border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive',
        )
      "
      :disabled="killingAll"
      @click="handleKillAllClick"
    >
      <Spinner v-if="killingAll" data-icon="inline-start" />
      <OctagonX v-else data-icon="inline-start" />
      <span>
        {{
          confirmKillAll
            ? $t('browsers.cmd_stop_all_confirm')
            : $t('browsers.cmd_stop_all')
        }}
      </span>
    </Button>

    <Button
      variant="outline"
      size="sm"
      :class="
        cn(
          'hidden shrink-0 whitespace-nowrap font-normal shadow-none sm:inline-flex',
          compactMobile && 'h-9',
        )
      "
      data-testid="browsers-settings-btn"
      @click="emit('openSettings')"
    >
      <Settings2 data-icon="inline-start" />
      <span>{{ $t('browsers.settings_btn') }}</span>
    </Button>

    <NewProfileActions
      :compact-mobile="compactMobile"
      @create="emit('newProfile')"
      @open-batch="emit('openBatch')"
      @open-settings="emit('openSettings')"
    />
  </div>
</template>
