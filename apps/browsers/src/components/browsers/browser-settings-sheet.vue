<script lang="ts" setup>
import type { SchemaSheetDefinition } from '@operon/common-ui';
import type {
  BrowsersSettings,
  GridWorkArea,
  RunnerIdentityResponse,
} from '@operon/sdk';

import { computed, ref, watch } from 'vue';

import {
  defineSchemaSheet,
  SchemaSheet,
  useAsyncAction,
} from '@operon/common-ui';
import { createKernelDaemonClient, useKernel } from '@operon/kernel';

import { Button } from '@operon-core/shadcn-ui';

import { AlertTriangle, Monitor, RotateCcw } from '@lucide/vue';

import { $t } from '../../locales';

defineOptions({ name: 'BrowserSettingsSheet' });

const emit = defineEmits<{
  saved: [];
}>();

const open = defineModel<boolean>('open', { default: false });

const kernel = useKernel();
const client = computed(() => createKernelDaemonClient(kernel.api));
const { execute: executeLoad, isLoading: loading } = useAsyncAction();

const loadedSettings = ref<BrowsersSettings | null>(null);
const machineInfo = ref<null | RunnerIdentityResponse['machine']>(null);
const loadError = ref(false);

const hostThreads = computed(() =>
  Math.max(1, machineInfo.value?.cpuThreads ?? 4),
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

function getCurrentScreenWorkArea(): null | Required<GridWorkArea> {
  if (typeof window === 'undefined' || !window.screen) return null;
  const s = window.screen as Screen & {
    availLeft?: number;
    availTop?: number;
  };
  return {
    offsetX: Number.isFinite(s.availLeft) ? Number(s.availLeft) : 0,
    offsetY: Number.isFinite(s.availTop) ? Number(s.availTop) : 0,
    screenHeight: Math.max(240, Math.round(s.availHeight || 1080)),
    screenWidth: Math.max(320, Math.round(s.availWidth || 1920)),
  };
}

function parseIntBounded(
  raw: unknown,
  fallback: number,
  min = 0,
  max?: number,
): number {
  const parsed = Number.parseInt(String(raw ?? ''), 10);
  if (!Number.isFinite(parsed) || parsed < min) return fallback;
  if (max !== undefined && parsed > max) return max;
  return parsed;
}

function parseSigned(raw: unknown, fallback: number): number {
  const parsed = Number.parseInt(String(raw ?? ''), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseScale(raw: unknown, fallback = 1): number {
  const parsed = Number.parseFloat(String(raw ?? ''));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

async function loadSettings() {
  loadError.value = false;
  const result = await executeLoad(() => client.value.browsers.settings.get(), {
    showErrorToast: false,
    tracking: { action: 'loadBrowserSettings', view: 'BrowserSettingsSheet' },
  });
  if (result.ok && result.data) {
    loadedSettings.value = result.data;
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
>(() => {
  const beforeTabLabel = $t('browsers.settings_tab_before_run');
  const afterTabLabel = $t('browsers.settings_tab_after_run');

  return defineSchemaSheet<BrowsersSettings, Record<string, any>>({
    accordion: true,
    actions: [
      {
        closeOnSuccess: true,
        key: 'cancel',
        label: () => $t('common.cancel'),
        placement: 'footer-right',
        variant: 'outline',
      },
      {
        key: 'save',
        label: () => $t('browsers.settings_save'),
        placement: 'footer-right',
        submit: true,
        testId: 'browser-settings-save',
        variant: 'default',
      },
    ],
    defaultTab: 'before_run',
    description: () => $t('browsers.settings_desc'),
    formId: 'browser-settings-form',
    key: 'browsers:settings-form',
    onSubmit: async (values) => {
      const flags = String(values.extraFlags ?? '')
        .split(/\s+/)
        .map((s) => s.trim())
        .filter(Boolean);

      const payload: BrowsersSettings = {
        engine: {
          extraFlags: flags,
          headless: Boolean(values.headless),
          runtimeVersion: loadedSettings.value?.engine.runtimeVersion ?? null,
          startUrl: String(values.startUrl ?? '').trim() || null,
          type: 'chromium',
          userAgent: String(values.userAgent ?? '').trim() || null,
        },
        grid: {
          behavior: {
            autoRecycleSlots: true,
            enforceCdpBounds: true,
            scaleFactor: parseScale(values.scaleFactor, 1),
          },
          display: {
            margin: parseIntBounded(values.margin, 8, 0),
            monitorIndex: loadedSettings.value?.grid.display.monitorIndex ?? 0,
            offsetX: parseSigned(values.offsetX, 0),
            offsetY: parseSigned(values.offsetY, 0),
            screenHeight: parseIntBounded(values.screenHeight, 1080, 240),
            screenWidth: parseIntBounded(values.screenWidth, 1920, 320),
          },
          enabled: Boolean(values.gridEnabled),
          matrix: {
            columns: parseIntBounded(values.columns, 3, 1),
            rows: parseIntBounded(values.rows, 2, 1),
          },
          mode:
            String(values.gridMode || 'auto') === 'fixed' ? 'fixed' : 'auto',
        },
        lifecycle: {
          autoClearCacheOnStop: Boolean(values.autoClearCacheOnStop),
          gracefulShutdownTimeoutSecs: parseIntBounded(
            values.gracefulShutdownTimeoutSecs,
            5,
            1,
            30,
          ),
          idleSessionTimeoutSecs: parseIntBounded(
            values.idleSessionTimeoutSecs,
            0,
            0,
          ),
          launchTimeoutSecs: parseIntBounded(
            values.launchTimeoutSecs,
            30,
            10,
            120,
          ),
        },
        network: {
          bypassList: String(values.bypassList ?? '').trim() || null,
          proxyFailClosed: Boolean(values.proxyFailClosed),
          proxyProbeTimeoutSecs: parseIntBounded(
            values.proxyProbeTimeoutSecs,
            10,
            2,
            60,
          ),
          webrtcMode: String(values.webrtcMode || 'proxy_shielded'),
        },
        optimization: {
          blockImages: Boolean(values.blockImages),
          disableDevShmUsage: Boolean(values.disableDevShmUsage),
          disableGpu: Boolean(values.disableGpu),
          diskCacheSizeMb: parseIntBounded(values.diskCacheSizeMb, 0, 0),
          muteAudio: Boolean(values.muteAudio),
        },
        resources: {
          cpuThreads: parseIntBounded(values.cpuThreads, 0, 0),
          jsHeapLimitMb: parseIntBounded(values.jsHeapLimitMb, 0, 0),
          launchStaggerMs: parseIntBounded(
            values.launchStaggerMs,
            500,
            0,
            10_000,
          ),
          maxConcurrentSessions: parseIntBounded(
            values.maxConcurrentSessions,
            0,
            0,
          ),
          maxCpuPercent: parseIntBounded(values.maxCpuPercent, 90, 0, 100),
          minFreeMemoryMb: parseIntBounded(values.minFreeMemoryMb, 1024, 0),
        },
        workspaceDefaults: loadedSettings.value?.workspaceDefaults ?? {},
      };

      const saved = await client.value.browsers.settings.update(payload);
      loadedSettings.value = saved;
      emit('saved');
    },
    sections: [
      {
        fields: [],
        id: 'status-panel',
        kind: 'slot',
        slotName: 'status-panel',
        tab: 'before_run',
        tabLabel: beforeTabLabel,
      },
      {
        bordered: true,
        collapsible: true,
        columns: 2,
        defaultOpen: true,
        fields: [
          {
            colSpan: 2,
            component: 'SwitchCard',
            description: () => $t('browsers.settings_headless_desc'),
            label: () => $t('browsers.settings_headless'),
            name: 'headless',
            testId: 'browser-settings-headless',
          },
          {
            colSpan: 2,
            component: 'Input',
            help: () => $t('browsers.settings_start_url_help'),
            id: 'bs-start-url',
            label: () => $t('browsers.settings_start_url'),
            name: 'startUrl',
            placeholder: 'https://www.google.com',
            testId: 'browser-settings-start-url',
          },
          {
            component: 'InputNumber',
            description: ({ form }) => {
              const val = parseIntBounded(form.maxConcurrentSessions, 0, 0);
              return machineInfo.value && val > safeSessionLimit.value
                ? $t('browsers.settings_max_sessions_warn', {
                    safe: safeSessionLimit.value,
                  })
                : '';
            },
            help: () => $t('browsers.settings_max_sessions_help'),
            id: 'bs-max-sessions',
            label: () => $t('browsers.settings_max_sessions'),
            name: 'maxConcurrentSessions',
            testId: 'browser-settings-max-sessions',
          },
          {
            component: 'InputNumber',
            help: () => $t('browsers.settings_min_free_ram_help'),
            id: 'bs-min-free-ram',
            label: () => $t('browsers.settings_min_free_ram'),
            name: 'minFreeMemoryMb',
          },
          {
            component: 'InputNumber',
            help: () => $t('browsers.settings_launch_stagger_help'),
            id: 'bs-launch-stagger',
            label: () => $t('browsers.settings_launch_stagger'),
            name: 'launchStaggerMs',
          },
          {
            component: 'InputNumber',
            help: () => $t('browsers.settings_max_cpu_help'),
            id: 'bs-max-cpu',
            label: () => $t('browsers.settings_max_cpu'),
            name: 'maxCpuPercent',
          },
        ],
        id: 'before-limits',
        kind: 'form',
        tab: 'before_run',
        tabLabel: beforeTabLabel,
        title: $t('browsers.settings_cat_limits'),
      },
      {
        bordered: true,
        collapsible: true,
        columns: 2,
        defaultOpen: false,
        fields: [
          {
            colSpan: 2,
            component: 'SwitchCard',
            description: () => $t('browsers.settings_grid_enabled_desc'),
            label: () => $t('browsers.settings_grid_enabled'),
            name: 'gridEnabled',
            testId: 'browser-settings-grid-enabled',
          },
          {
            colSpan: 2,
            component: 'Select',
            componentProps: {
              options: [
                {
                  label: $t('browsers.settings_grid_mode_auto'),
                  value: 'auto',
                },
                {
                  label: $t('browsers.settings_grid_mode_fixed'),
                  value: 'fixed',
                },
              ],
            },
            defaultValue: 'auto',
            help: () => $t('browsers.settings_grid_mode_help'),
            id: 'bs-grid-mode',
            label: () => $t('browsers.settings_grid_mode'),
            name: 'gridMode',
            testId: 'browser-settings-grid-mode',
            visibleWhen: ({ form }) => Boolean(form.gridEnabled),
          },
          {
            component: 'InputNumber',
            id: 'bs-grid-cols',
            label: () => $t('browsers.settings_grid_cols'),
            name: 'columns',
            testId: 'browser-settings-columns',
            visibleWhen: ({ form }) =>
              Boolean(form.gridEnabled) && form.gridMode === 'fixed',
          },
          {
            component: 'InputNumber',
            id: 'bs-grid-rows',
            label: () => $t('browsers.settings_grid_rows'),
            name: 'rows',
            testId: 'browser-settings-rows',
            visibleWhen: ({ form }) =>
              Boolean(form.gridEnabled) && form.gridMode === 'fixed',
          },
          {
            component: 'InputNumber',
            help: () => $t('browsers.settings_screen_width_help'),
            id: 'bs-screen-width',
            label: () => $t('browsers.settings_screen_width'),
            name: 'screenWidth',
            visibleWhen: ({ form }) => Boolean(form.gridEnabled),
          },
          {
            component: 'InputNumber',
            help: () => $t('browsers.settings_screen_height_help'),
            id: 'bs-screen-height',
            label: () => $t('browsers.settings_screen_height'),
            name: 'screenHeight',
            visibleWhen: ({ form }) => Boolean(form.gridEnabled),
          },
        ],
        id: 'before-grid',
        kind: 'form',
        tab: 'before_run',
        tabLabel: beforeTabLabel,
        title: $t('browsers.settings_section_grid'),
      },
      {
        fields: [],
        id: 'grid-screen-helper',
        kind: 'slot',
        slotName: 'grid-screen-helper',
        tab: 'before_run',
        tabLabel: beforeTabLabel,
        visibleWhen: ({ form }) => Boolean(form.gridEnabled),
      },
      {
        bordered: true,
        collapsible: true,
        columns: 2,
        defaultOpen: false,
        fields: [
          {
            component: 'InputNumber',
            id: 'bs-offset-x',
            label: () => $t('browsers.settings_offset_x'),
            name: 'offsetX',
          },
          {
            component: 'InputNumber',
            id: 'bs-offset-y',
            label: () => $t('browsers.settings_offset_y'),
            name: 'offsetY',
          },
          {
            component: 'InputNumber',
            help: () => $t('browsers.settings_margin_help'),
            id: 'bs-margin',
            label: () => $t('browsers.settings_margin'),
            name: 'margin',
          },
          {
            component: 'InputNumber',
            help: () => $t('browsers.settings_scale_factor_help'),
            id: 'bs-scale-factor',
            label: () => $t('browsers.settings_scale_factor'),
            name: 'scaleFactor',
          },
        ],
        id: 'before-grid-fine',
        kind: 'form',
        tab: 'before_run',
        tabLabel: beforeTabLabel,
        title: $t('browsers.settings_cat_grid_fine'),
        visibleWhen: ({ form }) => Boolean(form.gridEnabled),
      },
      {
        bordered: true,
        collapsible: true,
        columns: 2,
        defaultOpen: false,
        fields: [
          {
            colSpan: 2,
            component: 'SwitchCard',
            description: () => $t('browsers.settings_proxy_fail_closed_desc'),
            label: () => $t('browsers.settings_proxy_fail_closed'),
            name: 'proxyFailClosed',
          },
          {
            component: 'Select',
            componentProps: {
              options: [
                {
                  label: $t('browsers.settings_webrtc_proxy_shielded'),
                  value: 'proxy_shielded',
                },
                {
                  label: $t('browsers.settings_webrtc_disabled'),
                  value: 'disabled',
                },
                {
                  label: $t('browsers.settings_webrtc_default'),
                  value: 'default',
                },
              ],
            },
            help: () => $t('browsers.settings_webrtc_mode_help'),
            id: 'bs-webrtc-mode',
            label: () => $t('browsers.settings_webrtc_mode'),
            name: 'webrtcMode',
          },
          {
            component: 'InputNumber',
            help: () => $t('browsers.settings_disk_cache_mb_help'),
            id: 'bs-disk-cache',
            label: () => $t('browsers.settings_disk_cache_mb'),
            name: 'diskCacheSizeMb',
          },
          {
            component: 'InputNumber',
            description: () =>
              $t('browsers.settings_cpu_threads_hint', {
                recommended: recommendedThreads.value,
              }),
            help: () => $t('browsers.settings_cpu_threads_help'),
            id: 'bs-cpu-threads',
            label: () => $t('browsers.settings_cpu_threads'),
            name: 'cpuThreads',
            testId: 'browser-settings-cpu-threads',
          },
          {
            component: 'InputNumber',
            help: () => $t('browsers.settings_js_heap_help'),
            id: 'bs-js-heap',
            label: () => $t('browsers.settings_js_heap'),
            name: 'jsHeapLimitMb',
          },
          {
            colSpan: 2,
            component: 'Input',
            help: () => $t('browsers.settings_user_agent_help'),
            id: 'bs-user-agent',
            label: () => $t('browsers.settings_user_agent'),
            name: 'userAgent',
            placeholder: $t('browsers.settings_user_agent_ph'),
          },
          {
            colSpan: 2,
            component: 'Input',
            help: () => $t('browsers.settings_extra_flags_help'),
            id: 'bs-extra-flags',
            label: () => $t('browsers.settings_extra_flags'),
            name: 'extraFlags',
            placeholder: $t('browsers.settings_extra_flags_ph'),
          },
          {
            colSpan: 2,
            component: 'Input',
            help: () => $t('browsers.settings_bypass_list_help'),
            id: 'bs-bypass-list',
            label: () => $t('browsers.settings_bypass_list'),
            name: 'bypassList',
            placeholder: $t('browsers.settings_bypass_list_ph'),
          },
          {
            component: 'Switch',
            help: () => $t('browsers.settings_mute_audio_help'),
            id: 'bs-mute-audio',
            label: () => $t('browsers.settings_mute_audio'),
            name: 'muteAudio',
          },
          {
            component: 'Switch',
            help: () => $t('browsers.settings_disable_dev_shm_help'),
            id: 'bs-disable-dev-shm',
            label: () => $t('browsers.settings_disable_dev_shm'),
            name: 'disableDevShmUsage',
          },
          {
            component: 'Switch',
            help: () => $t('browsers.settings_block_images_help'),
            id: 'bs-block-images',
            label: () => $t('browsers.settings_block_images'),
            name: 'blockImages',
          },
          {
            component: 'Switch',
            help: () => $t('browsers.settings_disable_gpu_help'),
            id: 'bs-disable-gpu',
            label: () => $t('browsers.settings_disable_gpu'),
            name: 'disableGpu',
          },
          {
            component: 'InputNumber',
            help: () => $t('browsers.settings_launch_timeout_help'),
            id: 'bs-launch-timeout',
            label: () => $t('browsers.settings_launch_timeout'),
            name: 'launchTimeoutSecs',
          },
          {
            component: 'InputNumber',
            help: () => $t('browsers.settings_proxy_timeout_help'),
            id: 'bs-proxy-timeout',
            label: () => $t('browsers.settings_proxy_timeout'),
            name: 'proxyProbeTimeoutSecs',
          },
        ],
        id: 'before-network-perf',
        kind: 'form',
        tab: 'before_run',
        tabLabel: beforeTabLabel,
        title: $t('browsers.settings_cat_network_perf'),
      },
      {
        fields: [],
        id: 'threads-warning',
        kind: 'slot',
        slotName: 'threads-warning',
        tab: 'before_run',
        tabLabel: beforeTabLabel,
      },
      {
        bordered: true,
        collapsible: true,
        columns: 2,
        defaultOpen: true,
        fields: [
          {
            component: 'InputNumber',
            help: () => $t('browsers.settings_idle_timeout_help'),
            id: 'bs-idle-timeout',
            label: () => $t('browsers.settings_idle_timeout'),
            name: 'idleSessionTimeoutSecs',
          },
          {
            component: 'InputNumber',
            help: () => $t('browsers.settings_shutdown_timeout_help'),
            id: 'bs-shutdown-timeout',
            label: () => $t('browsers.settings_shutdown_timeout'),
            name: 'gracefulShutdownTimeoutSecs',
          },
          {
            colSpan: 2,
            component: 'SwitchCard',
            description: () => $t('browsers.settings_clear_cache_on_stop_help'),
            label: () => $t('browsers.settings_clear_cache_on_stop'),
            name: 'autoClearCacheOnStop',
          },
        ],
        id: 'after-cleanup',
        kind: 'form',
        tab: 'after_run',
        tabLabel: afterTabLabel,
        title: $t('browsers.settings_cat_cleanup'),
      },
    ],
    testId: 'browser-settings-sheet',
    title: () => $t('browsers.settings_title'),
    toInitialValues: (record) => ({
      autoClearCacheOnStop: Boolean(
        record?.lifecycle.autoClearCacheOnStop ?? true,
      ),
      blockImages: Boolean(record?.optimization.blockImages),
      bypassList: record?.network.bypassList ?? '',
      columns: String(record?.grid.matrix.columns ?? 3),
      cpuThreads: String(record?.resources.cpuThreads ?? 0),
      disableDevShmUsage: Boolean(
        record?.optimization.disableDevShmUsage ?? true,
      ),
      disableGpu: Boolean(record?.optimization.disableGpu),
      diskCacheSizeMb: String(record?.optimization.diskCacheSizeMb ?? 0),
      extraFlags: (record?.engine.extraFlags ?? []).join(' '),
      gracefulShutdownTimeoutSecs: String(
        record?.lifecycle.gracefulShutdownTimeoutSecs ?? 5,
      ),
      gridEnabled: Boolean(record?.grid.enabled ?? true),
      gridMode: record?.grid.mode === 'fixed' ? 'fixed' : 'auto',
      headless: Boolean(record?.engine.headless),
      idleSessionTimeoutSecs: String(
        record?.lifecycle.idleSessionTimeoutSecs ?? 0,
      ),
      jsHeapLimitMb: String(record?.resources.jsHeapLimitMb ?? 0),
      launchStaggerMs: String(record?.resources.launchStaggerMs ?? 500),
      launchTimeoutSecs: String(record?.lifecycle.launchTimeoutSecs ?? 30),
      margin: String(record?.grid.display.margin ?? 8),
      maxConcurrentSessions: String(
        record?.resources.maxConcurrentSessions ?? 0,
      ),
      maxCpuPercent: String(record?.resources.maxCpuPercent ?? 90),
      minFreeMemoryMb: String(record?.resources.minFreeMemoryMb ?? 1024),
      muteAudio: Boolean(record?.optimization.muteAudio ?? true),
      offsetX: String(record?.grid.display.offsetX ?? 0),
      offsetY: String(record?.grid.display.offsetY ?? 0),
      proxyFailClosed: Boolean(record?.network.proxyFailClosed ?? true),
      proxyProbeTimeoutSecs: String(
        record?.network.proxyProbeTimeoutSecs ?? 10,
      ),
      rows: String(record?.grid.matrix.rows ?? 2),
      scaleFactor: String(record?.grid.behavior.scaleFactor ?? 1),
      screenHeight: String(record?.grid.display.screenHeight ?? 1080),
      screenWidth: String(record?.grid.display.screenWidth ?? 1920),
      startUrl: record?.engine.startUrl ?? '',
      userAgent: record?.engine.userAgent ?? '',
      webrtcMode: record?.network.webrtcMode || 'proxy_shielded',
    }),
    widthClass: 'sm:max-w-[540px]',
  });
});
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
        class="text-muted-foreground text-xs"
        data-testid="browser-settings-loading"
      >
        Loading settings...
      </div>
      <div
        v-else-if="loadError"
        class="border-border flex items-center justify-between rounded-md border p-3 text-xs"
      >
        <span class="text-muted-foreground">
          {{ $t('browsers.settings_load_error') }}
        </span>
        <button
          type="button"
          class="text-foreground inline-flex items-center gap-1 underline"
          @click="loadSettings"
        >
          <RotateCcw class="size-3" />
          {{ $t('browsers.settings_retry') }}
        </button>
      </div>
    </template>

    <template #grid-screen-helper="{ context, setFieldValue }">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p
          v-if="
            context.form.gridEnabled &&
            context.form.gridMode === 'fixed' &&
            Math.floor(
              parseIntBounded(context.form.screenWidth, 1920, 320) /
                Math.max(1, parseIntBounded(context.form.columns, 3, 1)),
            ) < 500 &&
            parseScale(context.form.scaleFactor, 1) >= 0.9
          "
          class="flex items-center gap-1 text-[11px] text-amber-600"
          data-testid="browser-settings-grid-min-width-warn"
        >
          <AlertTriangle class="size-3 shrink-0" />
          <span>
            {{
              $t('browsers.settings_grid_min_width_warn', {
                width: Math.floor(
                  parseIntBounded(context.form.screenWidth, 1920, 320) /
                    Math.max(1, parseIntBounded(context.form.columns, 3, 1)),
                ),
              })
            }}
          </span>
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          class="ml-auto h-7 gap-1.5 text-xs"
          data-testid="browser-settings-detect-screen"
          @click="
            () => {
              const wa = getCurrentScreenWorkArea();
              if (!wa) return;
              setFieldValue('screenWidth', String(wa.screenWidth));
              setFieldValue('screenHeight', String(wa.screenHeight));
              setFieldValue('offsetX', String(wa.offsetX));
              setFieldValue('offsetY', String(wa.offsetY));
            }
          "
        >
          <Monitor class="size-3.5" />
          {{ $t('browsers.settings_detect_screen') }}
        </Button>
      </div>
    </template>

    <template #threads-warning="{ context }">
      <p
        v-if="
          machineInfo &&
          parseIntBounded(context.form.cpuThreads, 0, 0) > hostThreads
        "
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
    </template>
  </SchemaSheet>
</template>
