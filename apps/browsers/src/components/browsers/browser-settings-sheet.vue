<script lang="ts" setup>
import type {
  BrowsersSettings,
  ListDriversResponse,
  RunnerIdentityResponse,
} from '@operon/sdk';

import { computed, ref, watch } from 'vue';

import { useAsyncAction, useMediaQuery } from '@operon/common-ui';
import { createKernelDaemonClient, useKernel } from '@operon/kernel';

import {
  Badge,
  Button,
  Field,
  FieldGroup,
  FieldLabel,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Skeleton,
  Spinner,
  Switch,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { AlertTriangle, Cpu, Lock, RotateCcw } from '@lucide/vue';

import { $t } from '../../locales';

defineOptions({ name: 'BrowserSettingsSheet' });

const emit = defineEmits<{
  saved: [];
}>();

const open = defineModel<boolean>('open', { default: false });

const AUTO_RUNTIME_SENTINEL = '__auto__';

const kernel = useKernel();
const isSmallScreen = useMediaQuery('(max-width: 639px)');
const { execute: executeLoad, isLoading: loading } = useAsyncAction();
const { execute: executeSave, isLoading: saving } = useAsyncAction();

const loadedSettings = ref<BrowsersSettings | null>(null);
const machineInfo = ref<RunnerIdentityResponse['machine'] | null>(null);
const detectedBinaryPath = ref('');
const binaryInstalled = ref(true);
const installedRuntimes = ref<ListDriversResponse['releases']>([]);
const loadError = ref(false);

// Engine (type locked to chromium)
const runtimeVersion = ref(AUTO_RUNTIME_SENTINEL);
const headless = ref(false);
const userAgent = ref('');
const extraFlags = ref('');

// Hardware & Concurrency Guardrails
const cpuThreads = ref('0');
const maxConcurrentSessions = ref('0');
const minFreeMemoryMb = ref('1024');
const maxCpuPercent = ref('90');
const launchStaggerMs = ref('500');
const jsHeapLimitMb = ref('0');

// Grid Matrix
const gridEnabled = ref(true);
const columns = ref('3');
const rows = ref('2');
const screenWidth = ref('1920');
const screenHeight = ref('1080');
const offsetX = ref('0');
const offsetY = ref('0');
const margin = ref('8');
const monitorIndex = ref('0');
const autoRecycleSlots = ref(true);
const enforceCdpBounds = ref(true);
const scaleFactor = ref('1');

// Optimization
const muteAudio = ref(true);
const disableDevShmUsage = ref(true);
const diskCacheSizeMb = ref('0');
const blockImages = ref(false);
const disableGpu = ref(false);

// Network
const proxyFailClosed = ref(true);
const proxyProbeTimeoutSecs = ref('10');
const webrtcMode = ref('proxy_shielded');
const bypassList = ref('');

// Lifecycle
const launchTimeoutSecs = ref('30');
const gracefulShutdownTimeoutSecs = ref('5');
const idleSessionTimeoutSecs = ref('0');
const autoClearCacheOnStop = ref(true);

const client = computed(() => createKernelDaemonClient(kernel.api));

const hostThreads = computed(() =>
  Math.max(1, machineInfo.value?.cpuThreads ?? 4),
);
const hostCores = computed(() => Math.max(1, machineInfo.value?.cpuCores ?? 2));
const hostRamGb = computed(() =>
  Math.max(
    1,
    Math.round(
      (machineInfo.value?.totalMemory ?? 8 * 1024 * 1024 * 1024) /
        (1024 * 1024 * 1024),
    ),
  ),
);
const recommendedThreads = computed(() =>
  Math.min(4, Math.max(1, Math.floor(hostThreads.value / 2))),
);
const safeSessionLimit = computed(() => {
  const totalMb =
    (machineInfo.value?.totalMemory ?? 8 * 1024 * 1024 * 1024) / (1024 * 1024);
  const memCap = Math.floor(Math.max(0, totalMb - 2048) / 450);
  const cpuCap = hostThreads.value * 2;
  return Math.max(1, Math.min(memCap, cpuCap));
});

const cpuThreadsNum = computed(() => parsePositiveInt(cpuThreads.value, 0, 0));
const maxSessionsNum = computed(() =>
  parsePositiveInt(maxConcurrentSessions.value, 0, 0),
);
const cpuThreadsExceedsHost = computed(
  () => Boolean(machineInfo.value) && cpuThreadsNum.value > hostThreads.value,
);
const maxSessionsExceedsSafe = computed(
  () =>
    Boolean(machineInfo.value) &&
    maxSessionsNum.value > safeSessionLimit.value,
);

function parsePositiveInt(
  raw: string,
  fallback: number,
  min = 0,
  max?: number,
): number {
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < min) return fallback;
  if (max !== undefined && parsed > max) return max;
  return parsed;
}

function parseSignedInt(raw: string, fallback: number): number {
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseScale(raw: string, fallback = 1): number {
  const parsed = Number.parseFloat(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return parsed;
}

function hydrateForm(data: BrowsersSettings) {
  loadedSettings.value = data;
  runtimeVersion.value = data.engine.runtimeVersion || AUTO_RUNTIME_SENTINEL;
  headless.value = Boolean(data.engine.headless);
  userAgent.value = data.engine.userAgent ?? '';
  extraFlags.value = (data.engine.extraFlags ?? []).join(' ');

  cpuThreads.value = String(data.resources.cpuThreads ?? 0);
  maxConcurrentSessions.value = String(
    data.resources.maxConcurrentSessions ?? 0,
  );
  minFreeMemoryMb.value = String(data.resources.minFreeMemoryMb ?? 1024);
  maxCpuPercent.value = String(data.resources.maxCpuPercent ?? 90);
  launchStaggerMs.value = String(data.resources.launchStaggerMs ?? 500);
  jsHeapLimitMb.value = String(data.resources.jsHeapLimitMb ?? 0);

  gridEnabled.value = Boolean(data.grid.enabled);
  columns.value = String(data.grid.matrix.columns);
  rows.value = String(data.grid.matrix.rows);
  screenWidth.value = String(data.grid.display.screenWidth);
  screenHeight.value = String(data.grid.display.screenHeight);
  offsetX.value = String(data.grid.display.offsetX);
  offsetY.value = String(data.grid.display.offsetY);
  margin.value = String(data.grid.display.margin);
  monitorIndex.value = String(data.grid.display.monitorIndex);
  autoRecycleSlots.value = Boolean(data.grid.behavior.autoRecycleSlots);
  enforceCdpBounds.value = Boolean(data.grid.behavior.enforceCdpBounds);
  scaleFactor.value = String(data.grid.behavior.scaleFactor);

  muteAudio.value = Boolean(data.optimization.muteAudio);
  disableDevShmUsage.value = Boolean(data.optimization.disableDevShmUsage);
  diskCacheSizeMb.value = String(data.optimization.diskCacheSizeMb ?? 0);
  blockImages.value = Boolean(data.optimization.blockImages);
  disableGpu.value = Boolean(data.optimization.disableGpu);

  proxyFailClosed.value = Boolean(data.network.proxyFailClosed);
  proxyProbeTimeoutSecs.value = String(
    data.network.proxyProbeTimeoutSecs ?? 10,
  );
  webrtcMode.value = data.network.webrtcMode || 'proxy_shielded';
  bypassList.value = data.network.bypassList ?? '';

  launchTimeoutSecs.value = String(data.lifecycle.launchTimeoutSecs ?? 30);
  gracefulShutdownTimeoutSecs.value = String(
    data.lifecycle.gracefulShutdownTimeoutSecs ?? 5,
  );
  idleSessionTimeoutSecs.value = String(
    data.lifecycle.idleSessionTimeoutSecs ?? 0,
  );
  autoClearCacheOnStop.value = Boolean(data.lifecycle.autoClearCacheOnStop);
}

async function loadSettings() {
  loadError.value = false;
  const result = await executeLoad(() => client.value.browsers.settings.get(), {
    showErrorToast: false,
    tracking: { action: 'loadBrowserSettings', view: 'BrowserSettingsSheet' },
  });
  if (result.ok && result.data) {
    hydrateForm(result.data);
    const [infoRes, driversRes] = await Promise.allSettled([
      client.value.system.info(),
      client.value.browsers.drivers.list(),
    ]);
    if (infoRes.status === 'fulfilled' && infoRes.value?.machine) {
      machineInfo.value = infoRes.value.machine;
    }
    if (driversRes.status === 'fulfilled' && driversRes.value) {
      const installed = (driversRes.value.releases ?? []).filter(
        (r) => r.installed,
      );
      installedRuntimes.value = installed;
      binaryInstalled.value = installed.length > 0;
      const activeRel = installed.find((r) => r.isActive) ?? installed[0];
      const baseDir =
        infoRes.status === 'fulfilled' && infoRes.value?.dataDir
          ? infoRes.value.dataDir
          : '~/.operon';
      detectedBinaryPath.value = activeRel
        ? `${baseDir}/browser/runtimes/v${activeRel.version} (${activeRel.tag || activeRel.channel})`
        : '';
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

async function handleSave() {
  const flags = extraFlags.value
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const payload: BrowsersSettings = {
    engine: {
      extraFlags: flags,
      headless: headless.value,
      runtimeVersion:
        runtimeVersion.value === AUTO_RUNTIME_SENTINEL
          ? null
          : runtimeVersion.value,
      type: 'chromium',
      userAgent: userAgent.value.trim() || null,
    },
    grid: {
      behavior: {
        autoRecycleSlots: autoRecycleSlots.value,
        enforceCdpBounds: enforceCdpBounds.value,
        scaleFactor: parseScale(scaleFactor.value, 1),
      },
      display: {
        margin: parsePositiveInt(margin.value, 8, 0),
        monitorIndex: parsePositiveInt(monitorIndex.value, 0, 0),
        offsetX: parseSignedInt(offsetX.value, 0),
        offsetY: parseSignedInt(offsetY.value, 0),
        screenHeight: parsePositiveInt(screenHeight.value, 1080, 240),
        screenWidth: parsePositiveInt(screenWidth.value, 1920, 320),
      },
      enabled: gridEnabled.value,
      matrix: {
        columns: parsePositiveInt(columns.value, 3, 1),
        rows: parsePositiveInt(rows.value, 2, 1),
      },
    },
    lifecycle: {
      autoClearCacheOnStop: autoClearCacheOnStop.value,
      gracefulShutdownTimeoutSecs: parsePositiveInt(
        gracefulShutdownTimeoutSecs.value,
        5,
        1,
        30,
      ),
      idleSessionTimeoutSecs: parsePositiveInt(
        idleSessionTimeoutSecs.value,
        0,
        0,
      ),
      launchTimeoutSecs: parsePositiveInt(launchTimeoutSecs.value, 30, 10, 120),
    },
    network: {
      bypassList: bypassList.value.trim() || null,
      proxyFailClosed: proxyFailClosed.value,
      proxyProbeTimeoutSecs: parsePositiveInt(
        proxyProbeTimeoutSecs.value,
        10,
        2,
        60,
      ),
      webrtcMode: webrtcMode.value || 'proxy_shielded',
    },
    optimization: {
      blockImages: blockImages.value,
      disableDevShmUsage: disableDevShmUsage.value,
      disableGpu: disableGpu.value,
      diskCacheSizeMb: parsePositiveInt(diskCacheSizeMb.value, 0, 0),
      muteAudio: muteAudio.value,
    },
    resources: {
      cpuThreads: parsePositiveInt(cpuThreads.value, 0, 0),
      jsHeapLimitMb: parsePositiveInt(jsHeapLimitMb.value, 0, 0),
      launchStaggerMs: parsePositiveInt(launchStaggerMs.value, 500, 0, 10_000),
      maxConcurrentSessions: parsePositiveInt(
        maxConcurrentSessions.value,
        0,
        0,
      ),
      maxCpuPercent: parsePositiveInt(maxCpuPercent.value, 90, 0, 100),
      minFreeMemoryMb: parsePositiveInt(minFreeMemoryMb.value, 1024, 0),
    },
    workspaceDefaults: loadedSettings.value?.workspaceDefaults ?? {},
  };

  const result = await executeSave(
    () => client.value.browsers.settings.update(payload),
    {
      errorFallback: $t('browsers.browser_action_failed'),
      tracking: { action: 'saveBrowserSettings', view: 'BrowserSettingsSheet' },
    },
  );
  if (result.ok) {
    if (result.data) {
      loadedSettings.value = result.data;
    }
    emit('saved');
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
      data-testid="browser-settings-sheet"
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
          {{ $t('browsers.settings_title') }}
        </SheetTitle>
        <SheetDescription class="text-xs text-muted-foreground">
          {{ $t('browsers.settings_desc') }}
        </SheetDescription>
      </SheetHeader>

      <div
        v-if="loading"
        class="flex flex-1 flex-col gap-3 p-5"
        data-testid="browser-settings-loading"
      >
        <Skeleton class="h-8 w-full" />
        <Skeleton class="h-10 w-full" />
        <Skeleton class="h-10 w-full" />
        <Skeleton class="h-24 w-full" />
      </div>

      <div
        v-else-if="loadError"
        class="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center"
      >
        <p class="text-sm text-muted-foreground">
          {{ $t('browsers.settings_load_error') }}
        </p>
        <Button type="button" variant="outline" size="sm" @click="loadSettings">
          <RotateCcw data-icon="inline-start" />
          <span>{{ $t('browsers.settings_retry') }}</span>
        </Button>
      </div>

      <form
        v-else
        id="browser-settings-form"
        class="flex min-h-0 flex-1 flex-col"
        @submit.prevent="handleSave"
      >
        <div class="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <!-- 1. ANTIDETECT ENGINE (LOCKED CHROMIUM + READONLY BINARY SCAN) -->
          <section class="space-y-3">
            <h3
              class="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              {{ $t('browsers.settings_section_engine') }}
            </h3>

            <FieldGroup class="gap-3">
              <Field>
                <div class="flex items-center justify-between gap-2">
                  <FieldLabel for="bs-engine-type">
                    {{ $t('browsers.settings_engine_type') }}
                  </FieldLabel>
                  <Badge variant="secondary" class="gap-1 text-[10px]">
                    <Lock class="size-3" />
                    {{ $t('browsers.settings_engine_type_locked') }}
                  </Badge>
                </div>
                <Input
                  id="bs-engine-type"
                  model-value="chromium"
                  readonly
                  disabled
                  data-testid="browser-settings-engine-type"
                />
              </Field>

              <Field>
                <FieldLabel for="bs-binary-path">
                  {{ $t('browsers.settings_binary_readonly') }}
                </FieldLabel>
                <Input
                  id="bs-binary-path"
                  :model-value="
                    detectedBinaryPath ||
                    $t('browsers.settings_binary_missing')
                  "
                  readonly
                  disabled
                  :class="
                    !binaryInstalled ? 'border-amber-500/60 text-amber-600' : ''
                  "
                  data-testid="browser-settings-binary-path"
                />
              </Field>

              <Field v-if="installedRuntimes.length > 0">
                <FieldLabel for="bs-runtime-version">
                  {{ $t('browsers.settings_runtime_version') }}
                </FieldLabel>
                <Select v-model="runtimeVersion">
                  <SelectTrigger id="bs-runtime-version">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem :value="AUTO_RUNTIME_SENTINEL">
                      {{ $t('browsers.settings_runtime_auto') }}
                    </SelectItem>
                    <SelectItem
                      v-for="rt in installedRuntimes"
                      :key="rt.version"
                      :value="rt.version"
                    >
                      v{{ rt.version }} ({{ rt.tag || rt.channel }})
                    </SelectItem>
                  </SelectContent>
                </Select>
              </Field>

              <div
                class="flex items-center justify-between rounded-md border border-border px-3 py-2"
              >
                <div class="space-y-0.5 pr-3">
                  <div class="text-xs font-medium text-foreground">
                    {{ $t('browsers.settings_headless') }}
                  </div>
                  <div class="text-[11px] text-muted-foreground">
                    {{ $t('browsers.settings_headless_desc') }}
                  </div>
                </div>
                <Switch
                  v-model="headless"
                  data-testid="browser-settings-headless"
                />
              </div>

              <Field>
                <FieldLabel for="bs-user-agent">
                  {{ $t('browsers.settings_user_agent') }}
                </FieldLabel>
                <Input
                  id="bs-user-agent"
                  v-model="userAgent"
                  :placeholder="$t('browsers.settings_user_agent_ph')"
                />
              </Field>

              <Field>
                <FieldLabel for="bs-extra-flags">
                  {{ $t('browsers.settings_extra_flags') }}
                </FieldLabel>
                <Input
                  id="bs-extra-flags"
                  v-model="extraFlags"
                  :placeholder="$t('browsers.settings_extra_flags_ph')"
                />
              </Field>
            </FieldGroup>
          </section>

          <!-- 2. HARDWARE & CONCURRENCY GUARDRAILS -->
          <section class="space-y-3 border-t border-border pt-4">
            <h3
              class="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              {{ $t('browsers.settings_section_resources') }}
            </h3>

            <div
              v-if="machineInfo"
              class="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground"
              data-testid="browser-settings-host-capacity"
            >
              <Cpu class="size-3.5 shrink-0 text-primary" />
              <span>
                {{
                  $t('browsers.settings_host_capacity', {
                    cores: hostCores,
                    ramGb: hostRamGb,
                    safeSessions: safeSessionLimit,
                    threads: hostThreads,
                  })
                }}
              </span>
            </div>

            <FieldGroup class="gap-3">
              <div class="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel for="bs-cpu-threads">
                    {{ $t('browsers.settings_cpu_threads') }}
                  </FieldLabel>
                  <Input
                    id="bs-cpu-threads"
                    v-model="cpuThreads"
                    type="number"
                    min="0"
                    data-testid="browser-settings-cpu-threads"
                  />
                  <p class="text-[11px] text-muted-foreground">
                    {{
                      $t('browsers.settings_cpu_threads_hint', {
                        recommended: recommendedThreads,
                      })
                    }}
                  </p>
                  <p
                    v-if="cpuThreadsExceedsHost"
                    class="flex items-center gap-1 text-[11px] text-amber-600"
                    data-testid="browser-settings-cpu-threads-warn"
                  >
                    <AlertTriangle class="size-3 shrink-0" />
                    <span>
                      {{
                        $t('browsers.settings_cpu_threads_warn', {
                          threads: hostThreads,
                        })
                      }}
                    </span>
                  </p>
                </Field>

                <Field>
                  <FieldLabel for="bs-max-sessions">
                    {{ $t('browsers.settings_max_sessions') }}
                  </FieldLabel>
                  <Input
                    id="bs-max-sessions"
                    v-model="maxConcurrentSessions"
                    type="number"
                    min="0"
                    data-testid="browser-settings-max-sessions"
                  />
                  <p
                    v-if="maxSessionsExceedsSafe"
                    class="flex items-center gap-1 text-[11px] text-amber-600"
                    data-testid="browser-settings-max-sessions-warn"
                  >
                    <AlertTriangle class="size-3 shrink-0" />
                    <span>
                      {{
                        $t('browsers.settings_max_sessions_warn', {
                          safe: safeSessionLimit,
                        })
                      }}
                    </span>
                  </p>
                </Field>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel for="bs-min-free-ram">
                    {{ $t('browsers.settings_min_free_ram') }}
                  </FieldLabel>
                  <Input
                    id="bs-min-free-ram"
                    v-model="minFreeMemoryMb"
                    type="number"
                    min="0"
                    step="128"
                  />
                </Field>
                <Field>
                  <FieldLabel for="bs-max-cpu">
                    {{ $t('browsers.settings_max_cpu') }}
                  </FieldLabel>
                  <Input
                    id="bs-max-cpu"
                    v-model="maxCpuPercent"
                    type="number"
                    min="0"
                    max="100"
                  />
                </Field>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel for="bs-launch-stagger">
                    {{ $t('browsers.settings_launch_stagger') }}
                  </FieldLabel>
                  <Input
                    id="bs-launch-stagger"
                    v-model="launchStaggerMs"
                    type="number"
                    min="0"
                    max="10000"
                    step="100"
                  />
                </Field>
                <Field>
                  <FieldLabel for="bs-js-heap">
                    {{ $t('browsers.settings_js_heap') }}
                  </FieldLabel>
                  <Input
                    id="bs-js-heap"
                    v-model="jsHeapLimitMb"
                    type="number"
                    min="0"
                    step="128"
                  />
                </Field>
              </div>
            </FieldGroup>
          </section>

          <!-- 3. WINDOW GRID MATRIX -->
          <section class="space-y-3 border-t border-border pt-4">
            <div class="flex items-center justify-between gap-2">
              <h3
                class="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                {{ $t('browsers.settings_section_grid') }}
              </h3>
              <span
                v-if="headless"
                class="text-[10px] text-muted-foreground"
              >
                {{ $t('browsers.settings_grid_headless_note') }}
              </span>
            </div>

            <FieldGroup class="gap-3">
              <div
                class="flex items-center justify-between rounded-md border border-border px-3 py-2"
              >
                <div class="space-y-0.5 pr-3">
                  <div class="text-xs font-medium text-foreground">
                    {{ $t('browsers.settings_grid_enabled') }}
                  </div>
                  <div class="text-[11px] text-muted-foreground">
                    {{ $t('browsers.settings_grid_enabled_desc') }}
                  </div>
                </div>
                <Switch
                  v-model="gridEnabled"
                  data-testid="browser-settings-grid-enabled"
                />
              </div>

              <div class="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel for="bs-grid-cols">
                    {{ $t('browsers.settings_grid_cols') }}
                  </FieldLabel>
                  <Input
                    id="bs-grid-cols"
                    v-model="columns"
                    type="number"
                    min="1"
                    data-testid="browser-settings-columns"
                  />
                </Field>
                <Field>
                  <FieldLabel for="bs-grid-rows">
                    {{ $t('browsers.settings_grid_rows') }}
                  </FieldLabel>
                  <Input
                    id="bs-grid-rows"
                    v-model="rows"
                    type="number"
                    min="1"
                    data-testid="browser-settings-rows"
                  />
                </Field>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel for="bs-screen-width">
                    {{ $t('browsers.settings_screen_width') }}
                  </FieldLabel>
                  <Input
                    id="bs-screen-width"
                    v-model="screenWidth"
                    type="number"
                    min="320"
                  />
                </Field>
                <Field>
                  <FieldLabel for="bs-screen-height">
                    {{ $t('browsers.settings_screen_height') }}
                  </FieldLabel>
                  <Input
                    id="bs-screen-height"
                    v-model="screenHeight"
                    type="number"
                    min="240"
                  />
                </Field>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel for="bs-offset-x">
                    {{ $t('browsers.settings_offset_x') }}
                  </FieldLabel>
                  <Input id="bs-offset-x" v-model="offsetX" type="number" />
                </Field>
                <Field>
                  <FieldLabel for="bs-offset-y">
                    {{ $t('browsers.settings_offset_y') }}
                  </FieldLabel>
                  <Input id="bs-offset-y" v-model="offsetY" type="number" />
                </Field>
              </div>

              <div class="grid grid-cols-3 gap-3">
                <Field>
                  <FieldLabel for="bs-margin">
                    {{ $t('browsers.settings_margin') }}
                  </FieldLabel>
                  <Input
                    id="bs-margin"
                    v-model="margin"
                    type="number"
                    min="0"
                  />
                </Field>
                <Field>
                  <FieldLabel for="bs-monitor-index">
                    {{ $t('browsers.settings_monitor_index') }}
                  </FieldLabel>
                  <Input
                    id="bs-monitor-index"
                    v-model="monitorIndex"
                    type="number"
                    min="0"
                  />
                </Field>
                <Field>
                  <FieldLabel for="bs-scale-factor">
                    {{ $t('browsers.settings_scale_factor') }}
                  </FieldLabel>
                  <Input
                    id="bs-scale-factor"
                    v-model="scaleFactor"
                    type="number"
                    step="0.1"
                    min="0.5"
                  />
                </Field>
              </div>

              <div
                class="flex items-center justify-between rounded-md border border-border px-3 py-2"
              >
                <span class="text-xs font-medium text-foreground">
                  {{ $t('browsers.settings_auto_recycle') }}
                </span>
                <Switch v-model="autoRecycleSlots" />
              </div>

              <div
                class="flex items-center justify-between rounded-md border border-border px-3 py-2"
              >
                <span class="text-xs font-medium text-foreground">
                  {{ $t('browsers.settings_enforce_bounds') }}
                </span>
                <Switch v-model="enforceCdpBounds" />
              </div>
            </FieldGroup>
          </section>

          <!-- 4. OPTIMIZATION -->
          <section class="space-y-3 border-t border-border pt-4">
            <h3
              class="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              {{ $t('browsers.settings_section_optimization') }}
            </h3>

            <FieldGroup class="gap-3">
              <div
                class="flex items-center justify-between rounded-md border border-border px-3 py-2"
              >
                <span class="text-xs font-medium text-foreground">
                  {{ $t('browsers.settings_mute_audio') }}
                </span>
                <Switch v-model="muteAudio" />
              </div>

              <div
                class="flex items-center justify-between rounded-md border border-border px-3 py-2"
              >
                <span class="text-xs font-medium text-foreground">
                  {{ $t('browsers.settings_disable_dev_shm') }}
                </span>
                <Switch v-model="disableDevShmUsage" />
              </div>

              <Field>
                <FieldLabel for="bs-disk-cache">
                  {{ $t('browsers.settings_disk_cache_mb') }}
                </FieldLabel>
                <Input
                  id="bs-disk-cache"
                  v-model="diskCacheSizeMb"
                  type="number"
                  min="0"
                />
              </Field>

              <p class="flex items-center gap-1.5 text-[11px] text-amber-600">
                <AlertTriangle class="size-3.5 shrink-0" />
                <span>{{ $t('browsers.settings_fingerprint_warn') }}</span>
              </p>

              <div
                class="flex items-center justify-between rounded-md border border-amber-500/30 px-3 py-2"
              >
                <span class="text-xs font-medium text-foreground">
                  {{ $t('browsers.settings_block_images') }}
                </span>
                <Switch v-model="blockImages" />
              </div>

              <div
                class="flex items-center justify-between rounded-md border border-amber-500/30 px-3 py-2"
              >
                <span class="text-xs font-medium text-foreground">
                  {{ $t('browsers.settings_disable_gpu') }}
                </span>
                <Switch v-model="disableGpu" />
              </div>
            </FieldGroup>
          </section>

          <!-- 5. NETWORK -->
          <section class="space-y-3 border-t border-border pt-4">
            <h3
              class="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              {{ $t('browsers.settings_section_network') }}
            </h3>

            <FieldGroup class="gap-3">
              <div
                class="flex items-center justify-between rounded-md border border-border px-3 py-2"
              >
                <div class="space-y-0.5 pr-3">
                  <div class="text-xs font-medium text-foreground">
                    {{ $t('browsers.settings_proxy_fail_closed') }}
                  </div>
                  <div class="text-[11px] text-muted-foreground">
                    {{ $t('browsers.settings_proxy_fail_closed_desc') }}
                  </div>
                </div>
                <Switch v-model="proxyFailClosed" />
              </div>

              <div class="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel for="bs-proxy-timeout">
                    {{ $t('browsers.settings_proxy_timeout') }}
                  </FieldLabel>
                  <Input
                    id="bs-proxy-timeout"
                    v-model="proxyProbeTimeoutSecs"
                    type="number"
                    min="2"
                    max="60"
                  />
                </Field>
                <Field>
                  <FieldLabel for="bs-webrtc-mode">
                    {{ $t('browsers.settings_webrtc_mode') }}
                  </FieldLabel>
                  <Select v-model="webrtcMode">
                    <SelectTrigger id="bs-webrtc-mode">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="proxy_shielded">
                        {{ $t('browsers.settings_webrtc_proxy_shielded') }}
                      </SelectItem>
                      <SelectItem value="disabled">
                        {{ $t('browsers.settings_webrtc_disabled') }}
                      </SelectItem>
                      <SelectItem value="default">
                        {{ $t('browsers.settings_webrtc_default') }}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </div>

              <Field>
                <FieldLabel for="bs-bypass-list">
                  {{ $t('browsers.settings_bypass_list') }}
                </FieldLabel>
                <Input
                  id="bs-bypass-list"
                  v-model="bypassList"
                  :placeholder="$t('browsers.settings_bypass_list_ph')"
                />
              </Field>
            </FieldGroup>
          </section>

          <!-- 6. LIFECYCLE & CACHE HYGIENE -->
          <section class="space-y-3 border-t border-border pt-4">
            <h3
              class="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              {{ $t('browsers.settings_section_lifecycle') }}
            </h3>

            <FieldGroup class="gap-3">
              <div class="grid grid-cols-3 gap-3">
                <Field>
                  <FieldLabel for="bs-launch-timeout">
                    {{ $t('browsers.settings_launch_timeout') }}
                  </FieldLabel>
                  <Input
                    id="bs-launch-timeout"
                    v-model="launchTimeoutSecs"
                    type="number"
                    min="10"
                    max="120"
                  />
                </Field>
                <Field>
                  <FieldLabel for="bs-shutdown-timeout">
                    {{ $t('browsers.settings_shutdown_timeout') }}
                  </FieldLabel>
                  <Input
                    id="bs-shutdown-timeout"
                    v-model="gracefulShutdownTimeoutSecs"
                    type="number"
                    min="1"
                    max="30"
                  />
                </Field>
                <Field>
                  <FieldLabel for="bs-idle-timeout">
                    {{ $t('browsers.settings_idle_timeout') }}
                  </FieldLabel>
                  <Input
                    id="bs-idle-timeout"
                    v-model="idleSessionTimeoutSecs"
                    type="number"
                    min="0"
                  />
                </Field>
              </div>

              <div
                class="flex items-center justify-between rounded-md border border-border px-3 py-2"
              >
                <span class="text-xs font-medium text-foreground">
                  {{ $t('browsers.settings_clear_cache_on_stop') }}
                </span>
                <Switch v-model="autoClearCacheOnStop" />
              </div>
            </FieldGroup>
          </section>
        </div>

        <SheetFooter
          class="border-border shrink-0 flex-row justify-end gap-2 border-t px-5 py-3"
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            :disabled="saving"
            @click="open = false"
          >
            {{ $t('common.cancel') }}
          </Button>
          <Button
            type="submit"
            size="sm"
            :disabled="saving"
            data-testid="browser-settings-save"
          >
            <Spinner v-if="saving" data-icon="inline-start" />
            <span>{{ $t('browsers.settings_save') }}</span>
          </Button>
        </SheetFooter>
      </form>
    </SheetContent>
  </Sheet>
</template>
