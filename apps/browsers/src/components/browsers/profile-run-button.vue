<script setup lang="ts">
import type { ButtonVariants } from '@operon-core/shadcn-ui';

import type { BrowserProfileRecord } from '../../api/browsers';
import type { BrowserActionsExecutor } from '../../composables/use-browser-actions';

import { Button, Spinner } from '@operon-core/shadcn-ui';

import { Play, Square } from '@lucide/vue';

import { $t } from '../../locales';

withDefaults(
  defineProps<{
    actions: Pick<BrowserActionsExecutor, 'toggleRun'>;
    buttonClass?: string;
    mutating: boolean;
    profile: BrowserProfileRecord;
    size?: ButtonVariants['size'];
    testId?: string;
  }>(),
  {
    buttonClass: undefined,
    size: 'xs',
    testId: undefined,
  },
);
</script>

<template>
  <Button
    type="button"
    :size="size"
    :variant="profile.isRunning ? 'destructive' : 'outline'"
    :class="buttonClass"
    :data-testid="testId"
    :disabled="mutating"
    @click="void actions.toggleRun(profile)"
  >
    <Spinner v-if="mutating" data-icon="inline-start" />
    <Square v-else-if="profile.isRunning" data-icon="inline-start" />
    <Play v-else data-icon="inline-start" />
    <span>
      {{
        profile.isRunning
          ? $t('browsers.action_stop')
          : $t('browsers.action_run')
      }}
    </span>
  </Button>
</template>
