<script setup lang="ts">
import type { BrowserProfileRecord } from '../../api/browsers';

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@operon-core/shadcn-ui';

import {
  CloudUpload,
  Cookie,
  CopyPlus,
  Eye,
  Loader2,
  LockOpen,
  MoreHorizontal,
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

defineProps<{
  actions: BrowserRowCallbacks;
  mutating: boolean;
  profile: BrowserProfileRecord;
}>();
</script>

<template>
  <div class="flex items-center justify-end gap-1" @click.stop>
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

    <DropdownMenu>
      <DropdownMenuTrigger as-child>
        <Button size="icon" variant="ghost" class="size-7">
          <MoreHorizontal class="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" class="w-44">
        <DropdownMenuGroup>
          <DropdownMenuItem @select="actions.onInspect(profile)">
            <Eye />
            <span>{{ $t('browsers.action_inspect') }}</span>
          </DropdownMenuItem>
          <DropdownMenuItem @select="actions.onEdit(profile)">
            <Pencil />
            <span>{{ $t('common.edit') }}</span>
          </DropdownMenuItem>
          <DropdownMenuItem @select="actions.onCookies(profile)">
            <Cookie />
            <span>{{ $t('browsers.action_cookies') }}</span>
          </DropdownMenuItem>
          <DropdownMenuItem @select="actions.onInspectStealth(profile)">
            <ShieldCheck />
            <span>{{ $t('browsers.action_stealth_check') }}</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            v-if="profile.proxy"
            @select="actions.onProbeProxy(profile)"
          >
            <Wifi />
            <span>{{ $t('browsers.action_probe_proxy') }}</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            v-if="profile.source === 'cloud'"
            :disabled="profile.isOnline"
            @select="actions.onSyncSnapshot(profile)"
          >
            <CloudUpload />
            <span>{{ $t('browsers.action_sync_snapshot') }}</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            v-if="profile.source === 'cloud'"
            @select="actions.onForceUnlock(profile)"
          >
            <LockOpen />
            <span>{{ $t('browsers.action_force_unlock') }}</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            :disabled="profile.isDefault"
            @select="actions.onSetDefault(profile)"
          >
            <Star />
            <span>{{ $t('browsers.action_set_default') }}</span>
          </DropdownMenuItem>
          <DropdownMenuItem @select="actions.onDuplicate(profile)">
            <CopyPlus />
            <span>{{ $t('browsers.action_duplicate') }}</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            :disabled="profile.isOnline"
            @select="actions.onUnbind(profile)"
          >
            <Unlink />
            <span>{{ $t('browsers.browser_batch_unbind_btn') }}</span>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem
            class="text-destructive focus:text-destructive"
            @select="actions.onDelete(profile)"
          >
            <Trash2 />
            <span>{{ $t('common.delete') }}</span>
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
</template>
