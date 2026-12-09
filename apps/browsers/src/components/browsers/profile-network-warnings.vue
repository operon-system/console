<script lang="ts" setup>
import { Alert, AlertDescription } from '@operon-core/shadcn-ui';

import { AlertTriangle } from '@lucide/vue';

import { $t } from '../../locales';

defineOptions({ name: 'ProfileNetworkWarnings' });

withDefaults(
  defineProps<{
    hasProxy: boolean;
    localeMismatch?: boolean;
    localeMismatchTestId?: string;
    webrtcLeakTestId?: string;
    webrtcMode?: string;
  }>(),
  {
    localeMismatch: false,
    localeMismatchTestId: 'warn-proxy-locale-mismatch',
    webrtcLeakTestId: 'warn-webrtc-leak',
    webrtcMode: 'proxy_shielded',
  },
);
</script>

<template>
  <div
    v-if="hasProxy && (webrtcMode === 'default' || localeMismatch)"
    class="col-span-full flex flex-col gap-2"
  >
    <Alert
      v-if="webrtcMode === 'default'"
      variant="destructive"
      :data-testid="webrtcLeakTestId"
    >
      <AlertTriangle />
      <AlertDescription>
        {{ $t('browsers.warn_webrtc_leak') }}
      </AlertDescription>
    </Alert>
    <Alert
      v-if="localeMismatch"
      class="border-warning/40 bg-warning/10 text-warning"
      :data-testid="localeMismatchTestId"
    >
      <AlertTriangle />
      <AlertDescription>
        {{ $t('browsers.warn_proxy_locale_mismatch') }}
      </AlertDescription>
    </Alert>
  </div>
</template>
