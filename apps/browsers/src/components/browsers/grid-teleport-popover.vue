<script lang="ts" setup>
import type {
  GridNotifyEvent,
  GridViewClient,
  GridViewLabels,
} from '@operon/grid-view';

import { computed } from 'vue';

import { GridTeleportPopover } from '@operon/grid-view';
import { createKernelGatewayClient, useKernel } from '@operon/kernel';

import { pushBrowserNotification } from '../../composables/batch-runner';
import { $t } from '../../locales';

defineOptions({ name: 'BrowsersGridTeleportPopover' });

defineProps<{
  runningCdpCount: number;
  runningCount: number;
}>();

const kernel = useKernel();
const kernelClient = computed(() => createKernelGatewayClient(kernel.api));

const gridClient: GridViewClient = {
  getMonitors: async () => {
    const res = await kernelClient.value.system.monitors();
    return Array.isArray(res?.monitors) ? res.monitors : [];
  },
  getSettings: async () => {
    const res = await kernelClient.value.browsers.settings.get();
    return res?.grid ?? null;
  },
  tileWindows: (payload) => kernelClient.value.browsers.tileWindows(payload),
};

const gridLabels = computed<GridViewLabels>(() => ({
  actionFailed: $t('browsers.browser_action_failed'),
  autoBadge: $t('browsers.grid_auto_badge'),
  autoEnable: $t('browsers.grid_auto_enable'),
  cdpReadyBadge: (cdp, total) =>
    $t('browsers.grid_cdp_ready_badge', { cdp, total }),
  columns: $t('browsers.settings_grid_cols'),
  margin: $t('browsers.settings_margin'),
  minWidthWarn: (width) =>
    $t('browsers.settings_grid_min_width_warn', { width }),
  mixedDpiWarn: $t('browsers.region_mixed_dpi_warn'),
  monitorAll: $t('browsers.region_monitor_all'),
  monitorItem: (num) => $t('browsers.region_monitor_item', { num }),
  monitorPrimary: $t('browsers.region_monitor_primary'),
  monitorsRefresh: $t('browsers.region_monitors_refresh'),
  offBadge: $t('browsers.grid_off_badge'),
  outOfMonitorsWarn: $t('browsers.region_out_of_monitors_warn'),
  popoverTitle: $t('browsers.settings_section_grid'),
  presetCorner: $t('browsers.region_preset_corner'),
  presetFull: $t('browsers.region_preset_full'),
  presetLeft: $t('browsers.region_preset_left'),
  presetRight: $t('browsers.region_preset_right'),
  previewBtn: $t('browsers.grid_teleport_preview_btn'),
  regionResetScreen: $t('browsers.region_preset_reset_primary'),
  regionSummary: ({ h, w, x, y }) =>
    $t('browsers.region_picker_summary', { h, w, x, y }),
  rows: $t('browsers.settings_grid_rows'),
  saveApplyBtn: $t('browsers.grid_save_teleport_btn'),
  savedMsg: $t('browsers.grid_saved_msg'),
  scaleFactor: $t('browsers.settings_scale_factor'),
  tileEmpty: $t('browsers.tile_windows_empty'),
  tilePartialFail: ({ cols, failed, rows, tiled }) =>
    $t('browsers.tile_windows_partial_fail', { cols, failed, rows, tiled }),
  tileSkippedNoCdp: (count) =>
    $t('browsers.tile_windows_skipped_no_cdp', { count }),
  tileSuccess: ({ cols, rows, tiled }) =>
    $t('browsers.tile_windows_done', { cols, rows, tiled }),
  triggerLabel: $t('browsers.grid_trigger_label'),
}));

function handleNotify(event: GridNotifyEvent) {
  pushBrowserNotification(kernel, event.type, event.message);
}
</script>

<template>
  <GridTeleportPopover
    :client="gridClient"
    :labels="gridLabels"
    :running-cdp-count="runningCdpCount"
    :running-count="runningCount"
    @notify="handleNotify"
  />
</template>
