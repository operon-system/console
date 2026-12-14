<script lang="ts" setup>
import type { ProbeProxyResult } from '../../api/browsers';

import { computed, ref, watch } from 'vue';

import { useAsyncAction } from '@operon/common-ui';

import {
  Badge,
  Button,
  Field,
  FieldGroup,
  FieldLabel,
  Input,
  OperonHelpTooltip,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
} from '@operon-core/shadcn-ui';

import { Wifi } from '@lucide/vue';

import { $t } from '../../locales';
import { useBrowsersStore } from '../../stores/browsers';
import { useProxiesStore } from '../../stores/proxies';
import { hasConfiguredProxy } from './browser-profile-payload';
import { resolveProxyCountryPreset } from './driver-form-adapter';

defineOptions({ name: 'ProfileProxyField' });

const props = defineProps<{
  form: Record<string, any>;
  resetKey?: string;
  setFieldValue: (fieldName: string, nextVal: unknown) => void;
}>();

const store = useBrowsersStore();
const proxiesStore = useProxiesStore();
const { execute: executeProbe, isLoading: probing } = useAsyncAction();

const probeError = ref('');
const probeResult = ref<null | ProbeProxyResult>(null);

watch(
  () => props.resetKey,
  () => {
    probeResult.value = null;
    probeError.value = '';
  },
);

const customProxy = computed(() => String(props.form.proxy ?? ''));
const selectedProxyId = computed(() =>
  String(props.form.proxyId || '__custom__'),
);
const selectedPoolProxy = computed(() =>
  selectedProxyId.value && selectedProxyId.value !== '__custom__'
    ? (proxiesStore.items.find((p) => p.id === selectedProxyId.value) ?? null)
    : null,
);
const canProbe = computed(() =>
  Boolean(customProxy.value.trim() || selectedPoolProxy.value),
);

const matchedRegion = computed(() =>
  probeResult.value?.alive
    ? resolveProxyCountryPreset(probeResult.value.country)
    : null,
);

function handleCustomProxyInput(raw: number | string) {
  const text = String(raw ?? '');
  if (text !== customProxy.value) {
    props.setFieldValue('proxy', text);
  }
  if (text.trim()) {
    props.setFieldValue('proxyId', '__custom__');
  } else {
    props.setFieldValue('timezone', '');
  }
}

function handleProxyPoolChange(next: unknown) {
  const clean = String(next || '__custom__');
  props.setFieldValue('proxyId', clean);
  if (clean === '__custom__') {
    props.setFieldValue('timezone', '');
  } else {
    props.setFieldValue('proxy', '');
    probeResult.value = null;
    probeError.value = '';
  }
}

async function handleProbe() {
  const rawUri = customProxy.value.trim();
  const poolItem = selectedPoolProxy.value;
  if (!rawUri && !poolItem) return;

  probeResult.value = null;
  probeError.value = '';

  const result = await executeProbe(
    async (): Promise<ProbeProxyResult> => {
      if (rawUri) {
        return await store.probeProxy(rawUri);
      }
      if (!poolItem) {
        throw new Error($t('browsers.browser_action_failed'));
      }
      const updated = await proxiesStore.probeProxy(poolItem.id);
      return {
        alive: updated.status === 'alive',
        country: updated.countryCode ?? null,
        egressIp: updated.host,
        error: updated.status === 'alive' ? null : updated.status,
        protocol: updated.protocol,
        proxyUrl: updated.displayUri,
        rttMs: updated.latencyMs ?? 0,
      };
    },
    {
      errorFallback: $t('browsers.browser_action_failed'),
      showErrorToast: false,
      tracking: { action: 'probeProxy', view: 'ProfileProxyField' },
    },
  );
  if (result.ok) {
    probeResult.value = result.data;
  } else {
    probeError.value = result.error.message;
  }
}

function applyProxyRegionToForm() {
  const region = matchedRegion.value;
  if (!region) return;
  props.setFieldValue('timezone', region.timezone);
  props.setFieldValue('fp__lang', region.lang);
  props.setFieldValue('fp__acceptLang', region.acceptLang);
}
</script>

<template>
  <FieldGroup class="gap-3">
    <Field v-if="proxiesStore.items.length > 0" class="gap-1.5">
      <FieldLabel class="text-ui-label">
        {{ $t('browsers.field_proxy_pool') }}
      </FieldLabel>
      <Select
        :model-value="selectedProxyId"
        @update:model-value="handleProxyPoolChange"
      >
        <SelectTrigger class="text-ui-input h-9">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectItem value="__custom__">
              {{ $t('browsers.proxy_pool_custom') }}
            </SelectItem>
            <SelectItem
              v-for="px in proxiesStore.items"
              :key="px.id"
              :value="px.id"
            >
              {{ px.name || px.host }} ({{ px.displayUri }})
            </SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>

    <Field class="gap-1.5">
      <div class="flex items-center gap-1.5">
        <FieldLabel for="browser-proxy" class="text-ui-label">
          {{ $t('browsers.field_proxy') }}
        </FieldLabel>
        <span
          v-if="!hasConfiguredProxy(form)"
          class="inline-flex shrink-0 items-center"
          data-testid="browser-proxy-direct-hint"
        >
          <OperonHelpTooltip
            trigger-class="text-muted-foreground/70 hover:text-foreground size-3.5 shrink-0"
          >
            {{ $t('browsers.proxy_direct_hint') }}
          </OperonHelpTooltip>
        </span>
      </div>
      <div class="flex items-center gap-2">
        <Input
          id="browser-proxy"
          :model-value="customProxy"
          class="text-ui-input h-9 font-mono"
          :placeholder="$t('browsers.field_proxy_ph')"
          @update:model-value="handleCustomProxyInput"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="h-9 shrink-0 gap-1.5"
          data-testid="profile-probe-proxy-btn"
          :disabled="probing || !canProbe"
          @click="handleProbe"
        >
          <Spinner v-if="probing" data-icon="inline-start" />
          <Wifi v-else data-icon="inline-start" />
          <span>{{ $t('browsers.test_proxy_btn') }}</span>
        </Button>
      </div>
      <div v-if="probeResult" class="flex flex-wrap items-center gap-2 pt-1">
        <Badge :variant="probeResult.alive ? 'success' : 'destructive'">
          {{
            probeResult.alive
              ? `${$t('browsers.proxy_alive_msg', {
                  ip: probeResult.egressIp || probeResult.protocol,
                  rtt: probeResult.rttMs,
                })}${probeResult.country ? ` · ${probeResult.country}` : ''}`
              : $t('browsers.proxy_dead_msg', {
                  error: probeResult.error || 'failed',
                })
          }}
        </Badge>
        <Button
          v-if="matchedRegion"
          type="button"
          size="sm"
          variant="outline"
          class="h-6 px-2 text-xs"
          data-testid="apply-proxy-region-btn"
          @click="applyProxyRegionToForm"
        >
          {{
            $t('browsers.proxy_apply_region_btn', {
              country: probeResult.country,
            })
          }}
        </Button>
      </div>
      <p v-else-if="probeError" class="text-ui-caption text-destructive">
        {{ probeError }}
      </p>
    </Field>
  </FieldGroup>
</template>
