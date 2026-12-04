<script lang="ts" setup>
import type {
  BrowserProfileRecord,
  FingerprintConfig,
  ProbeProxyResult,
} from '../../api/browsers';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { useAsyncAction } from '@operon/common-ui';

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
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { AlertTriangle, Dices, Loader2, RotateCcw, Wifi } from '@lucide/vue';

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

const isSmallScreen = ref(false);
let mediaQuery: MediaQueryList | null = null;

function updateViewport(event?: MediaQueryList | MediaQueryListEvent) {
  isSmallScreen.value = Boolean(event?.matches);
}

onMounted(() => {
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function'
  ) {
    mediaQuery = window.matchMedia('(max-width: 639px)');
    updateViewport(mediaQuery);
    mediaQuery.addEventListener('change', updateViewport);
  }
});

onBeforeUnmount(() => {
  mediaQuery?.removeEventListener('change', updateViewport);
  mediaQuery = null;
});

const name = ref('');
const customId = ref('');
const groupName = ref('default');
const tagsRaw = ref('');
const osPlatform = ref<'linux' | 'macos' | 'windows'>('windows');
const seed = ref(100_000);
const hardwareConcurrency = ref('8');
const deviceMemoryGb = ref('16');
const screenWidth = ref('1920');
const screenHeight = ref('1080');
const webrtcMode = ref<'default' | 'disabled' | 'proxy_shielded'>(
  'proxy_shielded',
);
const timezone = ref('Asia/Ho_Chi_Minh');
const lang = ref('en-US');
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
const isTargetRunning = computed(() => Boolean(props.target?.isOnline));

function randomSeed() {
  seed.value = Math.floor(100_000 + Math.random() * 9_000_000);
}

function applyPresetById(id: string) {
  selectedPresetId.value = id;
  const matched = store.presets.find((p) => p.id === id);
  if (!matched) return;
  osPlatform.value =
    (matched.osPlatform as 'linux' | 'macos' | 'windows') || 'windows';
  hardwareConcurrency.value = String(matched.hardwareConcurrency);
  deviceMemoryGb.value = String(matched.deviceMemoryGb);
  screenWidth.value = String(matched.screenWidth);
  screenHeight.value = String(matched.screenHeight);
  userAgent.value = matched.userAgent;
}

function applyOsPreset(os: 'linux' | 'macos' | 'windows') {
  osPlatform.value = os;
  if (os === 'macos') {
    screenWidth.value = '2560';
    screenHeight.value = '1440';
  } else {
    screenWidth.value = '1920';
    screenHeight.value = '1080';
  }
}

function resetFromTarget(target: BrowserProfileRecord | null) {
  probeResult.value = null;
  validationError.value = '';
  clearError();
  if (target) {
    const fp = target.fingerprintConfig || {};
    name.value = target.name;
    customId.value = target.id;
    groupName.value = target.groupName || 'default';
    tagsRaw.value = target.tags.join(', ');
    osPlatform.value =
      (fp.osPlatform as 'linux' | 'macos' | 'windows') || 'windows';
    seed.value = fp.seed || 133_742;
    hardwareConcurrency.value = String(fp.hardwareConcurrency || 8);
    deviceMemoryGb.value = String(fp.deviceMemoryGb || 16);
    screenWidth.value = String(fp.screenWidth || 1920);
    screenHeight.value = String(fp.screenHeight || 1080);
    webrtcMode.value =
      (fp.webrtcMode as 'default' | 'disabled' | 'proxy_shielded') ||
      'proxy_shielded';
    timezone.value = target.timezone || 'Asia/Ho_Chi_Minh';
    lang.value = fp.lang || 'en-US';
    userAgent.value = target.userAgent || '';
    proxyId.value = target.proxyId || '__custom__';
    proxy.value = target.proxyId ? '' : target.proxy || '';
    selectedPresetId.value = '__none__';
    startupUrlsRaw.value = (target.startupUrls || []).join(', ');
    return;
  }

  name.value = '';
  customId.value = '';
  groupName.value = 'default';
  tagsRaw.value = '';
  osPlatform.value = 'windows';
  randomSeed();
  hardwareConcurrency.value = '8';
  deviceMemoryGb.value = '16';
  screenWidth.value = '1920';
  screenHeight.value = '1080';
  webrtcMode.value = 'proxy_shielded';
  timezone.value = 'Asia/Ho_Chi_Minh';
  lang.value = 'en-US';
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
  return {
    deviceMemoryGb: Number(deviceMemoryGb.value) || 16,
    devicePixelRatio: osPlatform.value === 'macos' ? 2 : 1,
    hardwareConcurrency: Number(hardwareConcurrency.value) || 8,
    lang: lang.value.trim() || 'en-US',
    noiseLevel: 'balanced',
    osPlatform: osPlatform.value,
    screenHeight: Number(screenHeight.value) || 1080,
    screenWidth: Number(screenWidth.value) || 1920,
    seed: Number(seed.value) || undefined,
    webrtcMode: webrtcMode.value,
  };
}

async function submitForm(restartAfterSave = false) {
  const trimmedName = name.value.trim();
  if (!trimmedName) {
    validationError.value = $t('browsers.browser_action_failed');
    return;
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
        if (restartAfterSave && props.target.isOnline) {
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

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field class="gap-1.5">
                <FieldLabel class="text-ui-label">
                  {{ $t('browsers.field_os') }}
                </FieldLabel>
                <Select
                  :model-value="osPlatform"
                  @update:model-value="
                    (v) => applyOsPreset(v as 'linux' | 'macos' | 'windows')
                  "
                >
                  <SelectTrigger class="text-ui-input h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="windows">Windows</SelectItem>
                      <SelectItem value="macos">macOS</SelectItem>
                      <SelectItem value="linux">Linux</SelectItem>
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
                      <SelectItem value="2">2</SelectItem>
                      <SelectItem value="4">4</SelectItem>
                      <SelectItem value="8">8</SelectItem>
                      <SelectItem value="12">12</SelectItem>
                      <SelectItem value="16">16</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Field class="gap-1.5">
                <FieldLabel class="text-ui-label">
                  {{ $t('browsers.field_ram') }}
                </FieldLabel>
                <Select v-model="deviceMemoryGb">
                  <SelectTrigger class="text-ui-input h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="4">4 GB</SelectItem>
                      <SelectItem value="8">8 GB</SelectItem>
                      <SelectItem value="16">16 GB</SelectItem>
                      <SelectItem value="32">32 GB</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field class="gap-1.5 sm:col-span-2">
                <FieldLabel for="browser-seed" class="text-ui-label">
                  {{ $t('browsers.field_seed') }}
                </FieldLabel>
                <div class="flex items-center gap-2">
                  <Input
                    id="browser-seed"
                    v-model.number="seed"
                    class="text-ui-input h-9 font-mono"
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

              <Field class="gap-1.5">
                <FieldLabel for="browser-res-w" class="text-ui-label">
                  {{ $t('browsers.field_resolution') }}
                </FieldLabel>
                <div class="flex items-center gap-1.5">
                  <Input
                    id="browser-res-w"
                    v-model="screenWidth"
                    class="text-ui-input h-9"
                  />
                  <span class="text-muted-foreground text-ui-label">x</span>
                  <Input
                    id="browser-res-h"
                    v-model="screenHeight"
                    class="text-ui-input h-9"
                  />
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
                  placeholder="Asia/Ho_Chi_Minh"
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
                  placeholder="en-US"
                />
              </Field>
            </div>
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
                  <Loader2
                    v-if="probing"
                    data-icon="inline-start"
                    class="animate-spin"
                  />
                  <Wifi v-else data-icon="inline-start" />
                  <span>{{ $t('browsers.test_proxy_btn') }}</span>
                </Button>
              </div>
              <div v-if="probeResult" class="pt-1">
                <Badge
                  variant="outline"
                  :class="
                    probeResult.alive
                      ? 'border-success/30 bg-success/10 text-success'
                      : 'border-destructive/30 bg-destructive/10 text-destructive'
                  "
                >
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
            class="h-8 gap-1.5"
            :disabled="submitting"
            @click="submitForm(true)"
          >
            <RotateCcw class="size-3.5" />
            <span>{{ $t('browsers.save_restart_btn') }}</span>
          </Button>
          <Button
            type="submit"
            size="sm"
            class="h-8"
            :disabled="submitting || !name.trim()"
          >
            <Loader2
              v-if="submitting"
              data-icon="inline-start"
              class="animate-spin"
            />
            <span>{{ $t('common.save') }}</span>
          </Button>
        </SheetFooter>
      </form>
    </SheetContent>
  </Sheet>
</template>
