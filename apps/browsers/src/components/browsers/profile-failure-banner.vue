<script lang="ts" setup>
import type { BrowserProfileRecord } from '../../api/browsers';
import type {
  BrowserActionsExecutor,
  DriverFailureBannerPayload,
} from '../../composables/use-browser-actions';

import { Alert, AlertDescription, Button } from '@operon-core/shadcn-ui';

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
  <Alert
    variant="destructive"
    class="mb-2 py-2.5 text-xs"
    data-testid="driver-launch-recovery-banner"
  >
    <AlertTriangle />
    <AlertDescription
      class="flex flex-wrap items-center justify-between gap-2 text-xs"
    >
      <div class="flex min-w-0 flex-wrap items-center gap-1.5">
        <span class="font-medium">{{ banner.profile.name }}</span>
        <span class="text-muted-foreground">{{ banner.message }}</span>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <Button
          type="button"
          size="xs"
          variant="outline"
          data-testid="driver-recovery-retry"
          @click="actions.toggleRun(banner.profile)"
        >
          <RotateCcw data-icon="inline-start" />
          <span>{{ $t('browsers.driver_retry_btn') }}</span>
        </Button>
        <template v-if="banner.code === 'PROXY_FAIL_CLOSED'">
          <Button
            v-if="isProfileProxied(banner.profile)"
            type="button"
            size="xs"
            variant="outline"
            data-testid="proxy-recovery-probe"
            @click="actions.probeProxy(banner.profile)"
          >
            <Wifi data-icon="inline-start" />
            <span>{{ $t('browsers.action_probe_proxy') }}</span>
          </Button>
          <Button
            type="button"
            size="xs"
            variant="outline"
            data-testid="proxy-recovery-edit"
            @click="handleEditProxy"
          >
            <Pencil data-icon="inline-start" />
            <span>{{ $t('browsers.edit_profile_btn') }}</span>
          </Button>
        </template>
        <Button
          v-else
          type="button"
          size="xs"
          variant="outline"
          data-testid="driver-recovery-open-drivers"
          @click="handleOpenDrivers"
        >
          <Cpu data-icon="inline-start" />
          <span>{{ $t('browsers.driver_open_drivers_btn') }}</span>
        </Button>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          :aria-label="$t('common.close')"
          @click="emit('clear')"
        >
          <X />
        </Button>
      </div>
    </AlertDescription>
  </Alert>
</template>
