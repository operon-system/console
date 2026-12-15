<script lang="ts" setup>
import type { SchemaSheetDefinition } from '@operon/common-ui';
import type { BrowsersSettings, RunnerIdentityResponse } from '@operon/sdk';

import { computed, ref, watch } from 'vue';

import { SchemaSheet, useAsyncAction } from '@operon/common-ui';
import { createKernelGatewayClient, useKernel } from '@operon/kernel';

import {
  Alert,
  AlertDescription,
  Button,
  Spinner,
} from '@operon-core/shadcn-ui';

import { AlertTriangle, RotateCcw } from '@lucide/vue';

import { $t } from '../../locales';
import {
  buildSaveBrowserSettingsPayload,
  computeHostCapacity,
} from './browser-settings-payload';
import { buildBrowserSettingsSchema } from './browser-settings-schema';

defineOptions({ name: 'BrowserSettingsSheet' });

const emit = defineEmits<{
  saved: [];
}>();

const open = defineModel<boolean>('open', { default: false });

const kernel = useKernel();
const client = computed(() => createKernelGatewayClient(kernel.api));
const { execute: executeLoad, isLoading: loading } = useAsyncAction();

const loadedSettings = ref<BrowsersSettings | null>(null);
const machineInfo = ref<null | RunnerIdentityResponse['machine']>(null);
const loadError = ref(false);

const capacity = computed(() => computeHostCapacity(machineInfo.value));

async function loadSettings() {
  loadError.value = false;
  const settingsResult = await executeLoad(
    () => client.value.browsers.settings.get(),
    {
      showErrorToast: false,
      tracking: { action: 'loadBrowserSettings', view: 'BrowserSettingsSheet' },
    },
  );

  if (settingsResult.ok && settingsResult.data) {
    loadedSettings.value = settingsResult.data;
    try {
      const infoRes = await client.value.system.info();
      if (infoRes?.machine) {
        machineInfo.value = infoRes.machine;
      }
    } catch {
      // Optional host guardrails fall back cleanly when /system/info fails.
    }
  } else {
    loadError.value = true;
  }
}

watch(
  open,
  (isOpen) => {
    if (isOpen) {
      void loadSettings();
    }
  },
  { immediate: true },
);

const settingsSchema = computed<
  SchemaSheetDefinition<BrowsersSettings, Record<string, any>>
>(() =>
  buildBrowserSettingsSchema({
    getCapacity: () => capacity.value,
    getHasMachineInfo: () => Boolean(machineInfo.value),
    onSubmit: async (values) => {
      const payload = buildSaveBrowserSettingsPayload(
        values,
        loadedSettings.value,
      );
      loadedSettings.value =
        await client.value.browsers.settings.update(payload);
      emit('saved');
    },
  }),
);
</script>

<template>
  <SchemaSheet
    v-model:open="open"
    mode="edit"
    :record="loadedSettings"
    :schema="settingsSchema"
  >
    <template #status-panel>
      <div
        v-if="loading"
        class="text-muted-foreground flex items-center gap-2 text-xs"
        data-testid="browser-settings-loading"
      >
        <Spinner class="size-3.5" />
        <span>{{ $t('common.loading') }}</span>
      </div>
      <Alert v-else-if="loadError" variant="destructive">
        <AlertTriangle class="size-4" />
        <AlertDescription class="flex items-center justify-between gap-2">
          <span>{{ $t('browsers.settings_load_error') }}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            class="h-7 gap-1 px-2 text-xs"
            @click="loadSettings"
          >
            <RotateCcw class="size-3" />
            <span>{{ $t('browsers.settings_retry') }}</span>
          </Button>
        </AlertDescription>
      </Alert>
    </template>
  </SchemaSheet>
</template>
