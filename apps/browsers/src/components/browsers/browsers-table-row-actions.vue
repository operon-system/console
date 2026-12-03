<script setup lang="ts">
import type { TableRowActionGroup } from '@operon/common-ui';

import type { BrowserProfileRecord } from '../../api/browsers';

import { computed } from 'vue';

import { TableRowActions } from '@operon/common-ui';

import { Button } from '@operon-core/shadcn-ui';

import {
  CloudUpload,
  Cookie,
  CopyPlus,
  Eye,
  Loader2,
  LockOpen,
  Pencil,
  Play,
  ShieldCheck,
  Square,
  Star,
  Trash2,
  Unlink,
  Wifi,
} from '@lucide/vue';

import { $t } from '../../locales';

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

const actionGroups = computed<TableRowActionGroup[]>(() => [
  {
    id: 'primary',
    items: [
      {
        icon: Eye,
        id: 'inspect',
        label: $t('browsers.action_inspect'),
        onSelect: () => props.actions.onInspect(props.profile),
      },
      {
        icon: Pencil,
        id: 'edit',
        label: $t('common.edit'),
        onSelect: () => props.actions.onEdit(props.profile),
      },
      {
        icon: Cookie,
        id: 'cookies',
        label: $t('browsers.action_cookies'),
        onSelect: () => props.actions.onCookies(props.profile),
      },
      {
        icon: ShieldCheck,
        id: 'stealth',
        label: $t('browsers.action_stealth_check'),
        onSelect: () => props.actions.onInspectStealth(props.profile),
      },
      {
        hidden: !props.profile.proxy,
        icon: Wifi,
        id: 'probe-proxy',
        label: $t('browsers.action_probe_proxy'),
        onSelect: () => props.actions.onProbeProxy(props.profile),
      },
      {
        disabled: props.profile.isOnline,
        hidden: props.profile.source !== 'cloud',
        icon: CloudUpload,
        id: 'sync-snapshot',
        label: $t('browsers.action_sync_snapshot'),
        onSelect: () => props.actions.onSyncSnapshot(props.profile),
      },
      {
        hidden: props.profile.source !== 'cloud',
        icon: LockOpen,
        id: 'force-unlock',
        label: $t('browsers.action_force_unlock'),
        onSelect: () => props.actions.onForceUnlock(props.profile),
      },
      {
        disabled: props.profile.isDefault,
        icon: Star,
        id: 'set-default',
        label: $t('browsers.action_set_default'),
        onSelect: () => props.actions.onSetDefault(props.profile),
      },
      {
        icon: CopyPlus,
        id: 'duplicate',
        label: $t('browsers.action_duplicate'),
        onSelect: () => props.actions.onDuplicate(props.profile),
      },
      {
        disabled: props.profile.isOnline,
        icon: Unlink,
        id: 'unbind',
        label: $t('browsers.browser_batch_unbind_btn'),
        onSelect: () => props.actions.onUnbind(props.profile),
      },
    ],
  },
  {
    id: 'danger',
    items: [
      {
        destructive: true,
        icon: Trash2,
        id: 'delete',
        label: $t('common.delete'),
        onSelect: () => props.actions.onDelete(props.profile),
      },
    ],
  },
]);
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
