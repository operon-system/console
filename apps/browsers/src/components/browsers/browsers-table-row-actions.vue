<script setup lang="ts">
import type { BrowserProfileRecord } from '../../api/browsers';

import { computed } from 'vue';

import { TableRowActions } from '@operon/common-ui';

import { Button } from '@operon-core/shadcn-ui';

import { Loader2, Play, Square } from '@lucide/vue';

import { $t } from '../../locales';
import { createBrowserRowActionGroups } from './columns';

export interface BrowserRowCallbacks {
  onCookies: (profile: BrowserProfileRecord) => void;
  onDelete: (profile: BrowserProfileRecord) => void;
  onDuplicate: (profile: BrowserProfileRecord) => void;
  onEdit: (profile: BrowserProfileRecord) => void;
  onForceUnlock: (profile: BrowserProfileRecord) => void;
  onInspect: (profile: BrowserProfileRecord) => void;
  onInspectStealth: (profile: BrowserProfileRecord) => void;
  onProbeProxy: (profile: BrowserProfileRecord) => void;
  onSetDefault: (profile: BrowserProfileRecord) => void;
  onSyncSnapshot: (profile: BrowserProfileRecord) => void;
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
        size="sm"
        :variant="profile.isOnline ? 'destructive' : 'outline'"
        class="h-7 gap-1 px-2.5 shadow-none"
        :disabled="mutating"
        @click="actions.onToggleRun(profile)"
      >
        <Loader2 v-if="mutating" class="size-3 animate-spin" />
        <Square v-else-if="profile.isOnline" class="size-3" />
        <Play v-else class="size-3" />
        <span>
          {{
            profile.isOnline
              ? $t('browsers.action_stop')
              : $t('browsers.action_run')
          }}
        </span>
      </Button>
    </template>
  </TableRowActions>
</template>
