<script lang="ts" setup>
import type {
  BrowserProfileRecord,
  FingerprintConfig,
  ProbeProxyResult,
} from '../../api/browsers';

import { computed, ref, watch } from 'vue';

import { useAsyncAction, useMediaQuery } from '@operon/common-ui';

import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Field,
  FieldGroup,
  FieldLabel,
  Input,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Spinner,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { AlertTriangle, Dices, RotateCcw, Wifi } from '@lucide/vue';

import { $t } from '../../locales';
import { useBrowsersStore } from '../../stores/browsers';
import { useProxiesStore } from '../../stores/proxies';

defineOptions({ name: 'BrowserFormSheet' });

const props = defineProps<{
  target: BrowserProfileRecord | null;
}>();

const emit = defineEmits<{
  saved: [mode: 'create' | 'restart' | 'update', name: string];
}>();

const open = defineModel<boolean>('open', { default: false });

const store = useBrowsersStore();
const proxiesStore = useProxiesStore();

const isSmallScreen = useMediaQuery('(max-width: 639px)');

const SPOOFING_OPTIONS = [
  'font',
  'audio',
  'canvas',
  'clientrects',
  'gpu',
] as const;

const name = ref('');
const customId = ref('');
const groupName = ref('default');
const tagsRaw = ref('');
const fingerprintMode = ref<'auto' | 'custom'>('auto');
const baseFingerprint = ref<FingerprintConfig>({});
const osPlatform = ref<'auto' | 'linux' | 'macos' | 'windows'>('auto');
const osVersion = ref('');
const brand = ref<'Chrome' | 'Edge' | 'Opera' | 'Vivaldi'>('Chrome');
const seed = ref<number | string>('');
const hardwareConcurrency = ref('8');
const screenWidth = ref('');
const screenHeight = ref('');
const devicePixelRatio = ref('1');
const disableSpoofing = ref<string[]>([]);
const webrtcMode = ref<'default' | 'disabled' | 'proxy_shielded'>(
  'proxy_shielded',
);
const timezone = ref('');
const lang = ref('');
const acceptLang = ref('');
const userAgent = ref('');
const proxy = ref('');
const proxyId = ref('__custom__');
const selectedPresetId = ref('__none__');
const startupUrlsRaw = ref('');

const probeResult = ref<null | ProbeProxyResult>(null);
const validationError = ref('');
const { execute: executeProbe, isLoading: probing } = useAsyncAction();
const {
  clearError,
  error: submitError,
  execute: executeSubmit,
  isLoading: submitting,
} = useAsyncAction();
const errorMessage = computed(
  () => validationError.value || submitError.value?.message || '',
);

function handleProxyPoolChange(value: unknown) {
  const next = String(value || '__custom__');
  proxyId.value = next;
  if (next !== '__custom__') {
    proxy.value = '';
    probeResult.value = null;
  }
}

function handleCustomProxyInput(value: number | string) {
  const text = String(value ?? '');
  proxy.value = text;
  if (text.trim() && proxyId.value !== '__custom__') {
    proxyId.value = '__custom__';
  }
}

const isEditMode = computed(() => Boolean(props.target));
const isTargetRunning = computed(() => Boolean(props.target?.isRunning));
const showCustomFingerprintFields = computed(
  () => isEditMode.value || fingerprintMode.value === 'custom',
);
const deviceMemorySummary = computed(() => {
  const ram = baseFingerprint.value.deviceMemoryGb;
  return ram ? `${ram} GB` : $t('browsers.field_ram_auto_hint');
});

function randomSeed() {
  seed.value = Math.floor(100_000 + Math.random() * 9_000_000);
}

function setFingerprintMode(mode: 'auto' | 'custom') {
  if (isEditMode.value) return;
  fingerprintMode.value = mode;
  if (mode === 'auto') {
    selectedPresetId.value = '__none__';
    osVersion.value = '';
    screenWidth.value = '';
    screenHeight.value = '';
    seed.value = '';
    disableSpoofing.value = [];
    return;
  }
  if (osPlatform.value === 'auto') {
    osPlatform.value = 'windows';
  }
}

function toggleSpoofingTarget(targetKey: string) {
  disableSpoofing.value = disableSpoofing.value.includes(targetKey)
    ? disableSpoofing.value.filter((item) => item !== targetKey)
    : [...disableSpoofing.value, targetKey];
}

function applyPresetById(id: string) {
  selectedPresetId.value = id;
  if (id === '__none__') return;
  const matched = store.presets.find((p) => p.id === id);
  if (!matched) return;
  fingerprintMode.value = 'custom';
  osPlatform.value =
    (matched.osPlatform as 'linux' | 'macos' | 'windows') || 'windows';
  osVersion.value = matched.osVersion || '';
  brand.value =
    (matched.browserBrand as 'Chrome' | 'Edge' | 'Opera' | 'Vivaldi') ||
    'Chrome';
  hardwareConcurrency.value = String(matched.hardwareConcurrency);
  screenWidth.value = String(matched.screenWidth);
  screenHeight.value = String(matched.screenHeight);
  devicePixelRatio.value = String(matched.devicePixelRatio || 1);
  userAgent.value = matched.userAgent;
}

function applyOsPreset(os: 'auto' | 'linux' | 'macos' | 'windows') {
  osPlatform.value = os;
  if (os === 'auto') return;
  if (!isEditMode.value && fingerprintMode.value === 'auto') return;
  if (os === 'macos') {
    if (!screenWidth.value || screenWidth.value === '1920') {
      screenWidth.value = '1440';
      screenHeight.value = '900';
    }
    devicePixelRatio.value = '2';
    if (!osVersion.value || osVersion.value === '15.0.0') {
      osVersion.value = '15.3.0';
    }
  } else {
    if (!screenWidth.value || screenWidth.value === '1440') {
      screenWidth.value = '1920';
      screenHeight.value = '1080';
    }
    devicePixelRatio.value = '1';
    if (os === 'linux') {
      osVersion.value = '6.8.0';
    } else if (!osVersion.value || osVersion.value === '15.3.0') {
      osVersion.value = '15.0.0';
    }
  }
}

function resetFromTarget(target: BrowserProfileRecord | null) {
  probeResult.value = null;
  validationError.value = '';
  clearError();
  if (target) {
    const fp = target.fingerprintConfig || {};
    baseFingerprint.value = {
      ...fp,
      disableSpoofing: fp.disableSpoofing ? [...fp.disableSpoofing] : undefined,
    };
    fingerprintMode.value = 'custom';
    name.value = target.name;
    customId.value = target.id;
    groupName.value = target.groupName || 'default';
    tagsRaw.value = target.tags.join(', ');
    osPlatform.value =
      (fp.osPlatform as 'linux' | 'macos' | 'windows') || 'windows';
    osVersion.value = fp.osVersion || '';
    brand.value =
      (fp.brand as 'Chrome' | 'Edge' | 'Opera' | 'Vivaldi') || 'Chrome';
    seed.value = fp.seed ?? '';
    hardwareConcurrency.value = String(fp.hardwareConcurrency || 8);
    screenWidth.value = fp.screenWidth ? String(fp.screenWidth) : '';
    screenHeight.value = fp.screenHeight ? String(fp.screenHeight) : '';
    const defaultDpr = fp.osPlatform === 'macos' ? '2' : '1';
    devicePixelRatio.value = fp.devicePixelRatio
      ? String(fp.devicePixelRatio)
      : defaultDpr;
    disableSpoofing.value = [...(fp.disableSpoofing ?? [])];
    webrtcMode.value =
      (fp.webrtcMode as 'default' | 'disabled' | 'proxy_shielded') ||
      'proxy_shielded';
    timezone.value = target.timezone || '';
    lang.value = fp.lang || '';
    acceptLang.value = fp.acceptLang || '';
    userAgent.value = target.userAgent || '';
    proxyId.value = target.proxyId || '__custom__';
    proxy.value = target.proxyId ? '' : target.proxy || '';
    selectedPresetId.value = '__none__';
    startupUrlsRaw.value = (target.startupUrls || []).join(', ');
    return;
  }

  baseFingerprint.value = {};
  fingerprintMode.value = 'auto';
  name.value = '';
  customId.value = '';
  groupName.value = 'default';
  tagsRaw.value = '';
  osPlatform.value = 'auto';
  osVersion.value = '';
  brand.value = 'Chrome';
  seed.value = '';
  hardwareConcurrency.value = '8';
  screenWidth.value = '';
  screenHeight.value = '';
  devicePixelRatio.value = '1';
  disableSpoofing.value = [];
  webrtcMode.value = 'proxy_shielded';
  timezone.value = '';
  lang.value = '';
  acceptLang.value = '';
  userAgent.value = '';
  proxy.value = '';
  proxyId.value = '__custom__';
  selectedPresetId.value = '__none__';
  startupUrlsRaw.value = '';
}

watch(
  [open, () => props.target],
  ([isOpen]) => {
    if (isOpen) {
      resetFromTarget(props.target);
      void store.fetchPresets().catch(() => {});
      void proxiesStore.fetchProxies().catch(() => {});
    }
  },
  { immediate: true },
);

async function handleProbeProxy() {
  const clean = proxy.value.trim();
  if (!clean) return;
  probeResult.value = null;
  validationError.value = '';
  clearError();
  const result = await executeProbe(() => store.probeProxy(clean), {
    errorFallback: $t('browsers.browser_action_failed'),
    showErrorToast: false,
    tracking: { action: 'probeProxy', view: 'BrowserFormSheet' },
  });
  if (result.ok) {
    probeResult.value = result.data;
  } else {
    validationError.value = result.error.message;
  }
}

function parseTags(): string[] {
  return tagsRaw.value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function buildFingerprintPayload(): FingerprintConfig {
  if (!isEditMode.value && fingerprintMode.value === 'auto') {
    return {
      osPlatform: osPlatform.value === 'auto' ? undefined : osPlatform.value,
      webrtcMode: webrtcMode.value,
    };
  }

  const parsedSeed =
    String(seed.value).trim() === '' ? undefined : Number(seed.value);
  const parsedW =
    screenWidth.value.trim() === '' ? undefined : Number(screenWidth.value);
  const parsedH =
    screenHeight.value.trim() === '' ? undefined : Number(screenHeight.value);
  const parsedDpr =
    devicePixelRatio.value.trim() === ''
      ? undefined
      : Number(devicePixelRatio.value);
  const base = isEditMode.value ? baseFingerprint.value : {};
  const nextDisableSpoofing =
    isEditMode.value || disableSpoofing.value.length > 0
      ? [...disableSpoofing.value]
      : undefined;

  return {
    ...base,
    acceptLang: acceptLang.value.trim() || base.acceptLang,
    brand: brand.value,
    devicePixelRatio: parsedDpr || base.devicePixelRatio,
    disableSpoofing: nextDisableSpoofing,
    hardwareConcurrency:
      Number(hardwareConcurrency.value) || base.hardwareConcurrency,
    lang: lang.value.trim() || base.lang,
    osPlatform:
      osPlatform.value === 'auto' ? base.osPlatform : osPlatform.value,
    osVersion: osVersion.value.trim() || base.osVersion,
    screenHeight: parsedH ?? base.screenHeight,
    screenWidth: parsedW ?? base.screenWidth,
    seed: parsedSeed ?? base.seed,
    webrtcMode: webrtcMode.value,
  };
}

async function submitForm(restartAfterSave = false) {
  const trimmedName = name.value.trim();
  if (!trimmedName) {
    validationError.value = $t('browsers.validation_name_required');
    return;
  }

  if (showCustomFingerprintFields.value) {
    const rawSeed = String(seed.value).trim();
    if (rawSeed !== '') {
      const numericSeed = Number(rawSeed);
      if (!Number.isInteger(numericSeed) || numericSeed <= 0) {
        validationError.value = $t('browsers.validation_seed_invalid');
        return;
      }
    }

    const rawW = screenWidth.value.trim();
    const rawH = screenHeight.value.trim();
    if (rawW !== '' || rawH !== '') {
      const wNum = Number(rawW);
      const hNum = Number(rawH);
      if (
        !Number.isFinite(wNum) ||
        !Number.isFinite(hNum) ||
        wNum < 320 ||
        hNum < 320
      ) {
        validationError.value = $t('browsers.validation_screen_invalid');
        return;
      }
    }
  }

  validationError.value = '';
  const result = await executeSubmit(
    async () => {
      const fp = buildFingerprintPayload();
      const tags = parseTags();
      const isCustomProxy = !proxyId.value || proxyId.value === '__custom__';
      const cleanProxy = isCustomProxy ? proxy.value.trim() : '';
      const cleanProxyId = isCustomProxy ? '' : proxyId.value;
      const cleanPreset =
        selectedPresetId.value && selectedPresetId.value !== '__none__'
          ? selectedPresetId.value
          : undefined;
      const startupUrls = startupUrlsRaw.value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const cleanUa = userAgent.value.trim();
      const cleanTz = timezone.value.trim();
      const cleanGroup = groupName.value.trim() || 'default';

      if (props.target) {
        await store.patchProfile(props.target.id, {
          fingerprintConfig: fp,
          groupName: cleanGroup,
          name: trimmedName,
          preset: cleanPreset,
          proxy: cleanProxy || null,
          proxyId: cleanProxyId || null,
          startupUrls,
          tags,
          timezone: cleanTz || null,
          userAgent: cleanUa || null,
        });
        if (restartAfterSave && props.target.isRunning) {
          await store.stopProfile(props.target.id, false);
          await store.launchProfile(props.target.id);
          emit('saved', 'restart', trimmedName);
        } else {
          emit('saved', 'update', trimmedName);
        }
        return;
      }

      await store.createProfile({
        fingerprintConfig: fp,
        groupName: cleanGroup,
        id: customId.value.trim() || undefined,
        name: trimmedName,
        preset: cleanPreset,
        proxy: cleanProxy || undefined,
        proxyId: cleanProxyId || undefined,
        randomize: true,
        startupUrls,
        tags,
        timezone: cleanTz || undefined,
        userAgent: cleanUa || undefined,
      });
      emit('saved', 'create', trimmedName);
    },
    {
      errorFallback: $t('browsers.browser_action_failed'),
      showErrorToast: false,
      tracking: {
        action: props.target ? 'updateProfile' : 'createProfile',
        view: 'BrowserFormSheet',
      },
    },
  );
  if (result.ok) {
    open.value = false;
  }
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent
      :open="open"
      modal
      :side="isSmallScreen ? 'bottom' : 'right'"
      :class="
        cn(
          'flex w-full flex-col gap-0 overflow-hidden p-0',
          isSmallScreen
            ? 'max-h-[90dvh] rounded-t-xl'
            : 'h-dvh max-h-dvh sm:max-w-[540px]',
        )
      "
    >
      <div
        v-if="isSmallScreen"
        aria-hidden="true"
        class="bg-muted-foreground/30 mx-auto mt-2.5 mb-0.5 h-1 w-9 shrink-0 rounded-full"
      ></div>

      <SheetHeader class="border-border shrink-0 border-b px-5 py-3.5 pr-11">
        <SheetTitle class="truncate text-sm tracking-tight">
          {{
            isEditMode
              ? $t('browsers.form_edit_title')
              : $t('browsers.form_create_title')
          }}
        </SheetTitle>
        <SheetDescription class="sr-only">
          {{
            isEditMode
              ? $t('browsers.form_edit_title')
              : $t('browsers.form_create_title')
          }}
        </SheetDescription>
      </SheetHeader>

      <form
        class="flex min-h-0 flex-1 flex-col"
        @submit.prevent="submitForm(false)"
      >
        <div class="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
          <Alert
            v-if="isEditMode && isTargetRunning"
            class="border-warning/40 bg-warning/10 text-warning"
          >
            <AlertTriangle />
            <AlertDescription>
              {{ $t('browsers.form_running_warning') }}
            </AlertDescription>
          </Alert>

          <FieldGroup class="border-border/70 gap-3 rounded-lg border p-3.5">
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field class="gap-1.5">
                <FieldLabel for="browser-name" class="text-ui-label">
                  {{ $t('browsers.field_name') }}
                </FieldLabel>
                <Input
                  id="browser-name"
                  v-model="name"
                  class="text-ui-input h-9"
                  placeholder="e.g. Shopee Checkout #1"
                />
              </Field>
              <Field class="gap-1.5">
                <FieldLabel for="browser-id" class="text-ui-label">
                  {{ $t('browsers.field_id') }}
                </FieldLabel>
                <Input
                  id="browser-id"
                  v-model="customId"
                  class="text-ui-input h-9 font-mono"
                  :disabled="isEditMode"
                  placeholder="auto-generated"
                />
              </Field>
              <Field class="gap-1.5">
                <FieldLabel for="browser-group" class="text-ui-label">
                  {{ $t('browsers.field_group') }}
                </FieldLabel>
                <Input
                  id="browser-group"
                  v-model="groupName"
                  class="text-ui-input h-9"
                  placeholder="default"
                />
              </Field>
              <Field class="gap-1.5">
                <FieldLabel for="browser-tags" class="text-ui-label">
                  {{ $t('browsers.field_tags') }}
                </FieldLabel>
                <Input
                  id="browser-tags"
                  v-model="tagsRaw"
                  class="text-ui-input h-9"
                  placeholder="vip, sea, checkout"
                />
              </Field>
            </div>
          </FieldGroup>

          <FieldGroup class="border-border/70 gap-3 rounded-lg border p-3.5">
            <div
              v-if="!isEditMode"
              class="flex flex-wrap items-center justify-between gap-2"
            >
              <div class="flex items-center gap-1.5">
                <Button
                  type="button"
                  data-testid="fp-mode-auto"
                  size="sm"
                  :variant="fingerprintMode === 'auto' ? 'default' : 'outline'"
                  class="h-7 px-2.5 text-xs"
                  @click="setFingerprintMode('auto')"
                >
                  {{ $t('browsers.mode_auto') }}
                </Button>
                <Button
                  type="button"
                  data-testid="fp-mode-custom"
                  size="sm"
                  :variant="
                    fingerprintMode === 'custom' ? 'default' : 'outline'
                  "
                  class="h-7 px-2.5 text-xs"
                  @click="setFingerprintMode('custom')"
                >
                  {{ $t('browsers.mode_custom') }}
                </Button>
              </div>
            </div>

            <p
              v-if="!showCustomFingerprintFields"
              class="text-muted-foreground text-xs leading-relaxed"
            >
              {{ $t('browsers.auto_fingerprint_hint') }}
            </p>

            <Field v-if="store.presets.length > 0" class="gap-1.5">
              <FieldLabel class="text-ui-label">
                {{ $t('browsers.field_preset') }}
              </FieldLabel>
              <Select
                :model-value="selectedPresetId"
                @update:model-value="(v) => applyPresetById(String(v))"
              >
                <SelectTrigger class="text-ui-input h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="__none__">
                      {{ $t('browsers.preset_custom') }}
                    </SelectItem>
                    <SelectItem
                      v-for="preset in store.presets"
                      :key="preset.id"
                      :value="preset.id"
                    >
                      {{ preset.label }}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field class="gap-1.5">
                <FieldLabel class="text-ui-label">
                  {{ $t('browsers.field_os') }}
                </FieldLabel>
                <Select
                  :model-value="osPlatform"
                  @update:model-value="
                    (v) =>
                      applyOsPreset(
                        v as 'auto' | 'linux' | 'macos' | 'windows',
                      )
                  "
                >
                  <SelectTrigger class="text-ui-input h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem v-if="!isEditMode" value="auto">
                        {{ $t('browsers.detail_auto') }}
                      </SelectItem>
                      <SelectItem value="windows">Windows</SelectItem>
                      <SelectItem value="macos">macOS</SelectItem>
                      <SelectItem value="linux">Linux</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Field class="gap-1.5">
                <FieldLabel class="text-ui-label">
                  {{ $t('browsers.field_webrtc') }}
                </FieldLabel>
                <Select v-model="webrtcMode">
                  <SelectTrigger class="text-ui-input h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="proxy_shielded">
                        {{ $t('browsers.webrtc_proxy_shielded') }}
                      </SelectItem>
                      <SelectItem value="disabled">
                        {{ $t('browsers.webrtc_disabled') }}
                      </SelectItem>
                      <SelectItem value="default">
                        {{ $t('browsers.webrtc_default') }}
                      </SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <template v-if="showCustomFingerprintFields">
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Field class="gap-1.5">
                  <FieldLabel for="browser-os-version" class="text-ui-label">
                    {{ $t('browsers.field_os_version') }}
                  </FieldLabel>
                  <Input
                    id="browser-os-version"
                    v-model="osVersion"
                    class="text-ui-input h-9 font-mono"
                    placeholder="15.0.0"
                  />
                </Field>

                <Field class="gap-1.5">
                  <FieldLabel class="text-ui-label">
                    {{ $t('browsers.field_brand') }}
                  </FieldLabel>
                  <Select v-model="brand">
                    <SelectTrigger
                      data-testid="fp-brand-trigger"
                      class="text-ui-input h-9"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="Chrome">Chrome</SelectItem>
                        <SelectItem value="Edge">Edge</SelectItem>
                        <SelectItem value="Opera">Opera</SelectItem>
                        <SelectItem value="Vivaldi">Vivaldi</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>

                <Field class="gap-1.5">
                  <FieldLabel class="text-ui-label">
                    {{ $t('browsers.field_cores') }}
                  </FieldLabel>
                  <Select v-model="hardwareConcurrency">
                    <SelectTrigger class="text-ui-input h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="4">4</SelectItem>
                        <SelectItem value="6">6</SelectItem>
                        <SelectItem value="8">8</SelectItem>
                        <SelectItem value="10">10</SelectItem>
                        <SelectItem value="12">12</SelectItem>
                        <SelectItem value="16">16</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field class="gap-1.5">
                  <FieldLabel for="browser-seed" class="text-ui-label">
                    {{ $t('browsers.field_seed') }}
                  </FieldLabel>
                  <div class="flex items-center gap-2">
                    <Input
                      id="browser-seed"
                      v-model="seed"
                      class="text-ui-input h-9 font-mono"
                      placeholder="Auto"
                      type="number"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      class="h-9 shrink-0 gap-1.5"
                      @click="randomSeed"
                    >
                      <Dices data-icon="inline-start" />
                      <span>{{ $t('browsers.randomize_seed') }}</span>
                    </Button>
                  </div>
                </Field>

                <Field class="gap-1.5">
                  <FieldLabel class="text-ui-label">
                    {{ $t('browsers.field_ram') }}
                  </FieldLabel>
                  <div
                    class="border-border/70 bg-muted/40 text-muted-foreground flex h-9 items-center rounded-md border px-3 text-xs"
                  >
                    {{ deviceMemorySummary }}
                  </div>
                </Field>

                <Field class="gap-1.5">
                  <FieldLabel for="browser-res-w" class="text-ui-label">
                    {{ $t('browsers.field_resolution') }}
                  </FieldLabel>
                  <div class="flex items-center gap-1.5">
                    <Input
                      id="browser-res-w"
                      v-model="screenWidth"
                      class="text-ui-input h-9"
                      placeholder="1920"
                    />
                    <span class="text-muted-foreground text-ui-label">x</span>
                    <Input
                      id="browser-res-h"
                      v-model="screenHeight"
                      class="text-ui-input h-9"
                      placeholder="1080"
                    />
                  </div>
                </Field>

                <Field class="gap-1.5">
                  <FieldLabel class="text-ui-label">
                    {{ $t('browsers.field_dpr') }}
                  </FieldLabel>
                  <Select v-model="devicePixelRatio">
                    <SelectTrigger class="text-ui-input h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="1">1x</SelectItem>
                        <SelectItem value="1.25">1.25x</SelectItem>
                        <SelectItem value="1.5">1.5x</SelectItem>
                        <SelectItem value="2">2x (Retina)</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>

                <Field class="gap-1.5 sm:col-span-2">
                  <FieldLabel class="text-ui-label">
                    {{ $t('browsers.field_disable_spoofing') }}
                  </FieldLabel>
                  <div class="flex flex-wrap gap-1.5">
                    <Button
                      v-for="targetKey in SPOOFING_OPTIONS"
                      :key="targetKey"
                      type="button"
                      size="sm"
                      :data-testid="`fp-spoof-${targetKey}`"
                      :aria-pressed="disableSpoofing.includes(targetKey)"
                      :variant="
                        disableSpoofing.includes(targetKey)
                          ? 'secondary'
                          : 'outline'
                      "
                      class="h-7 px-2.5 text-xs"
                      @click="toggleSpoofingTarget(targetKey)"
                    >
                      {{ $t(`browsers.spoof_${targetKey}`) }}
                    </Button>
                  </div>
                </Field>

                <Field class="gap-1.5">
                  <FieldLabel for="browser-tz" class="text-ui-label">
                    {{ $t('browsers.field_timezone') }}
                  </FieldLabel>
                  <Input
                    id="browser-tz"
                    v-model="timezone"
                    class="text-ui-input h-9"
                    placeholder="Auto (e.g. America/New_York)"
                  />
                </Field>

                <Field class="gap-1.5">
                  <FieldLabel for="browser-lang" class="text-ui-label">
                    {{ $t('browsers.field_lang') }}
                  </FieldLabel>
                  <Input
                    id="browser-lang"
                    v-model="lang"
                    class="text-ui-input h-9"
                    placeholder="Auto (e.g. en-US)"
                  />
                </Field>
              </div>
            </template>
          </FieldGroup>

          <FieldGroup class="border-border/70 gap-3 rounded-lg border p-3.5">
            <Field v-if="proxiesStore.items.length > 0" class="gap-1.5">
              <FieldLabel class="text-ui-label">
                {{ $t('browsers.field_proxy_pool') }}
              </FieldLabel>
              <Select
                :model-value="proxyId"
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
              <FieldLabel for="browser-proxy" class="text-ui-label">
                {{ $t('browsers.field_proxy') }}
              </FieldLabel>
              <div class="flex items-center gap-2">
                <Input
                  id="browser-proxy"
                  :model-value="proxy"
                  class="text-ui-input h-9 font-mono"
                  placeholder="socks5://127.0.0.1:1080 or http://user:pass@host:8080"
                  @update:model-value="handleCustomProxyInput"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  class="h-9 shrink-0 gap-1.5"
                  :disabled="probing || !proxy.trim()"
                  @click="handleProbeProxy"
                >
                  <Spinner v-if="probing" data-icon="inline-start" />
                  <Wifi v-else data-icon="inline-start" />
                  <span>{{ $t('browsers.test_proxy_btn') }}</span>
                </Button>
              </div>
              <div v-if="probeResult" class="pt-1">
                <Badge :variant="probeResult.alive ? 'success' : 'destructive'">
                  {{
                    probeResult.alive
                      ? $t('browsers.proxy_alive_msg', {
                          ip: probeResult.egressIp || probeResult.protocol,
                          rtt: probeResult.rttMs,
                        })
                      : $t('browsers.proxy_dead_msg', {
                          error: probeResult.error || 'failed',
                        })
                  }}
                </Badge>
              </div>
            </Field>

            <Field class="gap-1.5">
              <FieldLabel for="browser-ua" class="text-ui-label">
                {{ $t('browsers.field_ua') }}
              </FieldLabel>
              <Input
                id="browser-ua"
                v-model="userAgent"
                class="text-ui-input h-9"
                placeholder="Leave blank for automatic Chromium fingerprint UA"
              />
            </Field>

            <Field class="gap-1.5">
              <FieldLabel for="browser-startup-urls" class="text-ui-label">
                {{ $t('browsers.field_startup_urls') }}
              </FieldLabel>
              <Input
                id="browser-startup-urls"
                v-model="startupUrlsRaw"
                class="text-ui-input h-9 font-mono"
                placeholder="https://example.com, https://iphey.com"
              />
            </Field>
          </FieldGroup>

          <Alert v-if="errorMessage" variant="destructive">
            <AlertDescription>{{ errorMessage }}</AlertDescription>
          </Alert>
        </div>

        <SheetFooter
          class="border-border bg-muted/25 flex shrink-0 flex-row items-center justify-end gap-2 border-t px-4 py-3 sm:px-5"
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            class="h-8"
            :disabled="submitting"
            @click="open = false"
          >
            {{ $t('common.cancel') }}
          </Button>
          <Button
            v-if="isEditMode && isTargetRunning"
            type="button"
            variant="secondary"
            size="sm"
            class="h-8"
            :disabled="submitting"
            @click="submitForm(true)"
          >
            <RotateCcw data-icon="inline-start" />
            <span>{{ $t('browsers.save_restart_btn') }}</span>
          </Button>
          <Button
            type="submit"
            size="sm"
            class="h-8"
            :disabled="submitting || !name.trim()"
          >
            <Spinner v-if="submitting" data-icon="inline-start" />
            <span>{{ $t('common.save') }}</span>
          </Button>
        </SheetFooter>
      </form>
    </SheetContent>
  </Sheet>
</template>
