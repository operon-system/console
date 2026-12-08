<script setup lang="ts">
import type { BrowserProfileRecord } from '../../api/browsers';

import { computed } from 'vue';

import { TableRowActions } from '@operon/common-ui';

import { Button, Spinner } from '@operon-core/shadcn-ui';

import { Play, Square } from '@lucide/vue';

import { $t } from '../../locales';
import { createBrowserRowActionGroups } from './columns';

export interface BrowserRowCallbacks {
  onCookies: (profile: BrowserProfileRecord) => void;
  onDelete: (profile: BrowserProfileRecord) => void;
  onDuplicate: (profile: BrowserProfileRecord) => void;
  onEdit: (profile: BrowserProfileRecord) => void;
  onInspect: (profile: BrowserProfileRecord) => void;
  onInspectStealth: (profile: BrowserProfileRecord) => void;
  onProbeProxy: (profile: BrowserProfileRecord) => void;
  onSetDefault: (profile: BrowserProfileRecord) => void;
  onToggleRun: (profile: BrowserProfileRecord) => void;
  onUnbind: (profile: BrowserProfileRecord) => void;
}

const props = defineProps<{
  actions: BrowserRowCallbacks;
  mutating: boolean;
  profile: BrowserProfileRecord;
}>();

const actionGroups = computed(() =>
  createBrowserRowActionGroups(props.profile, props.actions, {
    mutating: props.mutating,
  }),
);
</script>

<template>
  <TableRowActions :groups="actionGroups" justify="end">
    <template #leading>
      <Button
        size="xs"
        :variant="profile.isRunning ? 'destructive' : 'outline'"
        class="shadow-none"
        :disabled="mutating"
        @click="actions.onToggleRun(profile)"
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
  </TableRowActions>
</template>
