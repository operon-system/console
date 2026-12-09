import type { SchemaSheetDefinition } from '@operon/common-ui';
import type { BrowsersSettings } from '@operon/sdk';

import type { HostCapacitySummary } from './browser-settings-payload';

import { defineSchemaSheet } from '@operon/common-ui';

import { $t } from '../../locales';
import {
  buildBrowserSettingsInitialValues,
  parseIntBounded,
} from './browser-settings-payload';

export interface BrowserSettingsSchemaDeps {
  getCapacity: () => HostCapacitySummary;
  getHasMachineInfo: () => boolean;
  onSubmit: (values: Record<string, any>) => Promise<void>;
}

export function buildBrowserSettingsSchema(
  deps: BrowserSettingsSchemaDeps,
): SchemaSheetDefinition<BrowsersSettings, Record<string, any>> {
  const beforeTabLabel = $t('browsers.settings_tab_before_run');
  const afterTabLabel = $t('browsers.settings_tab_after_run');

  return defineSchemaSheet<BrowsersSettings, Record<string, any>>({
    accordion: false,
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
    onSubmit: deps.onSubmit,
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
              const { safeSessionLimit } = deps.getCapacity();
              const val = parseIntBounded(form.maxConcurrentSessions, 0, 0);
              return deps.getHasMachineInfo() && val > safeSessionLimit
                ? $t('browsers.settings_max_sessions_warn', {
                    safe: safeSessionLimit,
                  })
                : '';
            },
            descriptionClass: 'text-amber-600 dark:text-amber-400',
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
            description: ({ form }) =>
              form.webrtcMode === 'default'
                ? $t('browsers.warn_webrtc_leak')
                : '',
            descriptionClass: 'text-amber-600 dark:text-amber-400',
            help: () => $t('browsers.settings_webrtc_mode_help'),
            id: 'bs-webrtc-mode',
            label: () => $t('browsers.settings_webrtc_mode'),
            name: 'webrtcMode',
          },
          {
            component: 'InputNumber',
            help: () => $t('browsers.settings_proxy_timeout_help'),
            id: 'bs-proxy-timeout',
            label: () => $t('browsers.settings_proxy_timeout'),
            name: 'proxyProbeTimeoutSecs',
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
        ],
        id: 'before-network',
        kind: 'form',
        tab: 'before_run',
        tabLabel: beforeTabLabel,
        title: $t('browsers.settings_cat_network'),
      },
      {
        bordered: true,
        collapsible: true,
        columns: 2,
        defaultOpen: false,
        fields: [
          {
            component: 'InputNumber',
            description: ({ form }) => {
              const { hostThreads } = deps.getCapacity();
              return deps.getHasMachineInfo() &&
                parseIntBounded(form.cpuThreads, 0, 0) > hostThreads
                ? $t('browsers.settings_cpu_threads_warn', {
                    threads: hostThreads,
                  })
                : '';
            },
            descriptionClass: 'text-amber-600 dark:text-amber-400',
            help: () => {
              const { recommendedThreads } = deps.getCapacity();
              return `${$t('browsers.settings_cpu_threads_help')} (${$t(
                'browsers.settings_cpu_threads_hint',
                {
                  recommended: recommendedThreads,
                },
              )})`;
            },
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
            component: 'InputNumber',
            help: () => $t('browsers.settings_disk_cache_mb_help'),
            id: 'bs-disk-cache',
            label: () => $t('browsers.settings_disk_cache_mb'),
            name: 'diskCacheSizeMb',
          },
          {
            component: 'InputNumber',
            help: () => $t('browsers.settings_launch_timeout_help'),
            id: 'bs-launch-timeout',
            label: () => $t('browsers.settings_launch_timeout'),
            name: 'launchTimeoutSecs',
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
            colSpan: 2,
            component: 'Input',
            description: ({ form }) =>
              String(form.userAgent ?? '').trim()
                ? $t('browsers.settings_user_agent_warn')
                : '',
            descriptionClass: 'text-amber-600 dark:text-amber-400',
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
        ],
        id: 'before-performance',
        kind: 'form',
        tab: 'before_run',
        tabLabel: beforeTabLabel,
        title: $t('browsers.settings_cat_performance'),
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
    toInitialValues: buildBrowserSettingsInitialValues,
    widthClass: 'sm:max-w-[580px]',
  });
}
