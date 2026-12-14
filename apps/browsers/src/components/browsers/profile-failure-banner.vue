<script lang="ts" setup>
import type { BrowserProfileRecord } from '../../api/browsers';
import type {
  BrowserActionsExecutor,
  DriverFailureBannerPayload,
} from '../../composables/use-browser-actions';

import { Button } from '@operon-core/shadcn-ui';

import { AlertTriangle, Cpu, Pencil, RotateCcw, Wifi, X } from '@lucide/vue';

import { $t } from '../../locales';
import { isProfileProxied } from './columns';

defineOptions({ name: 'ProfileFailureBanner' });

const props = defineProps<{
  actions: Pick<BrowserActionsExecutor, 'probeProxy' | 'toggleRun'>;
  banner: DriverFailureBannerPayload;
}>();

const emit = defineEmits<{
  clear: [];
  inspectNetwork: [profile: BrowserProfileRecord];
  openDrivers: [];
}>();

function handleEditProxy() {
  const target = props.banner.profile;
  emit('clear');
  emit('inspectNetwork', target);
}

function handleOpenDrivers() {
  emit('openDrivers');
  emit('clear');
}
</script>

<template>
  <div
    class="border-destructive/40 bg-destructive/10 mb-2 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs"
    data-testid="driver-launch-recovery-banner"
  >
    <div class="flex min-w-0 items-center gap-2">
      <AlertTriangle class="text-destructive size-4 shrink-0" />
      <span class="font-medium">{{ banner.profile.name }}</span>
      <span class="text-muted-foreground">{{ banner.message }}</span>
    </div>
    <div class="flex items-center gap-1.5">
      <Button
        type="button"
        size="sm"
        variant="outline"
        class="h-7 gap-1 px-2 text-xs"
        data-testid="driver-recovery-retry"
        @click="actions.toggleRun(banner.profile)"
      >
        <RotateCcw class="size-3" />
        {{ $t('browsers.driver_retry_btn') }}
      </Button>
      <template v-if="banner.code === 'PROXY_FAIL_CLOSED'">
        <Button
          v-if="isProfileProxied(banner.profile)"
          type="button"
          size="sm"
          variant="outline"
          class="h-7 gap-1 px-2 text-xs"
          data-testid="proxy-recovery-probe"
          @click="actions.probeProxy(banner.profile)"
        >
          <Wifi class="size-3" />
          {{ $t('browsers.action_probe_proxy') }}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          class="h-7 gap-1 px-2 text-xs"
          data-testid="proxy-recovery-edit"
          @click="handleEditProxy"
        >
          <Pencil class="size-3" />
          {{ $t('browsers.edit_profile_btn') }}
        </Button>
      </template>
      <Button
        v-else
        type="button"
        size="sm"
        variant="outline"
        class="h-7 gap-1 px-2 text-xs"
        data-testid="driver-recovery-open-drivers"
        @click="handleOpenDrivers"
      >
        <Cpu class="size-3" />
        {{ $t('browsers.driver_open_drivers_btn') }}
      </Button>
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        class="size-6"
        @click="emit('clear')"
      >
        <X class="size-3.5" />
      </Button>
    </div>
  </div>
</template>
