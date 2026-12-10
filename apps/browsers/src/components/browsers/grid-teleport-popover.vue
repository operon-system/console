<script lang="ts" setup>
import type {
  BrowsersSettings,
  DisplayMonitorInfo,
  TileBrowserWindowsRequest,
  TileBrowserWindowsResponse,
} from '@operon/sdk';

import type { RegionBounds } from './grid-region-geometry';

import { computed, onMounted, ref, watch } from 'vue';

import { useAsyncAction } from '@operon/common-ui';
import { createKernelDaemonClient, useKernel } from '@operon/kernel';

import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  ButtonGroup,
  ButtonGroupText,
  Label,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Spinner,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';

import {
  AlertTriangle,
  Check,
  ChevronDown,
  LayoutGrid,
  Minus,
  Plus,
} from '@lucide/vue';

import { pushBrowserNotification } from '../../composables/batch-runner';
import { $t } from '../../locales';
import { clampRegionToMonitors } from './grid-region-geometry';
import GridRegionPicker from './grid-region-picker.vue';

defineOptions({ name: 'GridTeleportPopover' });

const props = defineProps<{
  runningCdpCount: number;
  runningCount: number;
}>();

interface GridDraftState {
  columns: number;
  enabled: boolean;
  margin: number;
  mode: 'auto' | 'fixed';
  region: RegionBounds;
  rows: number;
  scaleFactor: number;
}

const MATRIX_PRESETS = [
  { id: 'auto', mode: 'auto' as const },
  { cols: 1, id: '1x2', mode: 'fixed' as const, rows: 2 },
  { cols: 2, id: '2x2', mode: 'fixed' as const, rows: 2 },
  { cols: 3, id: '3x2', mode: 'fixed' as const, rows: 2 },
  { cols: 3, id: '3x3', mode: 'fixed' as const, rows: 3 },
  { cols: 2, id: '2x4', mode: 'fixed' as const, rows: 4 },
];

const MARGIN_STEPS = [0, 4, 8, 12, 16, 24];
const SCALE_STEPS = [0.75, 0.85, 1, 1.15, 1.25, 1.5];
const MIN_MARGIN = 0;
const MAX_MARGIN = 24;
const MIN_SCALE = 0.75;
const MAX_SCALE = 1.5;

function createDefaultDraft(): GridDraftState {
  const availW =
    typeof window !== 'undefined' && window.screen?.availWidth > 320
      ? Math.round(window.screen.availWidth)
      : 1920;
  const availH =
    typeof window !== 'undefined' && window.screen?.availHeight > 240
      ? Math.round(window.screen.availHeight)
      : 1080;
  return {
    columns: 3,
    enabled: true,
    margin: 0,
    mode: 'auto',
    region: {
      monitorIndex: 0,
      offsetX: 0,
      offsetY: 0,
      screenHeight: availH,
      screenWidth: availW,
    },
    rows: 2,
    scaleFactor: 1,
  };
}

function draftFromSettings(grid: BrowsersSettings['grid']): GridDraftState {
  return {
    columns: Math.max(1, Math.min(8, grid.matrix.columns || 3)),
    enabled: Boolean(grid.enabled),
    margin: Math.max(0, Math.min(64, grid.display.margin ?? 0)),
    mode: grid.mode === 'fixed' ? 'fixed' : 'auto',
    region: {
      monitorIndex: grid.display.monitorIndex ?? 0,
      offsetX: grid.display.offsetX ?? 0,
      offsetY: grid.display.offsetY ?? 0,
      screenHeight: Math.max(240, grid.display.screenHeight || 1080),
      screenWidth: Math.max(320, grid.display.screenWidth || 1920),
    },
    rows: Math.max(1, Math.min(8, grid.matrix.rows || 2)),
    scaleFactor: grid.behavior.scaleFactor > 0 ? grid.behavior.scaleFactor : 1,
  };
}

function stepArrayValue(
  steps: number[],
  current: number,
  delta: -1 | 1,
): number {
  let closestIdx = 0;
  let bestDiff = Infinity;
  for (const [idx, step] of steps.entries()) {
    const diff = Math.abs(step - current);
    if (diff < bestDiff) {
      bestDiff = diff;
      closestIdx = idx;
    }
  }
  const nextIdx = Math.max(0, Math.min(steps.length - 1, closestIdx + delta));
  return steps[nextIdx] ?? current;
}

const kernel = useKernel();
const client = computed(() => createKernelDaemonClient(kernel.api));
const { execute: executeTile, isLoading: tiling } = useAsyncAction();
const { execute: executeLoad, isLoading: loadingSettings } = useAsyncAction();

const popoverOpen = ref(false);
const draft = ref<GridDraftState>(createDefaultDraft());
const hostMonitors = ref<DisplayMonitorInfo[]>([]);
const monitorsLoading = ref(false);
const lastTileResult = ref<null | TileBrowserWindowsResponse>(null);

const busy = computed(() => tiling.value || loadingSettings.value);

const triggerLabel = computed(() => {
  if (!draft.value.enabled) {
    return `${$t('browsers.grid_trigger_label')} · ${$t('browsers.grid_off_badge')}`;
  }
  if (draft.value.mode === 'fixed') {
    return `${$t('browsers.grid_trigger_label')} · ${draft.value.columns}×${draft.value.rows}`;
  }
  return `${$t('browsers.grid_trigger_label')} · ${$t('browsers.grid_auto_badge')}`;
});

const activePresetKey = computed<string | undefined>(() => {
  if (draft.value.mode === 'auto') return 'auto';
  const match = MATRIX_PRESETS.find(
    (p) =>
      p.mode === 'fixed' &&
      p.cols === draft.value.columns &&
      p.rows === draft.value.rows,
  );
  return match?.id;
});

const previewRunnerCount = computed(() =>
  props.runningCdpCount > 0 ? props.runningCdpCount : 4,
);

function reconcileDraftRegionWithMonitors() {
  if (hostMonitors.value.length === 0) return;
  draft.value = {
    ...draft.value,
    region: clampRegionToMonitors(draft.value.region, hostMonitors.value),
  };
}

async function refreshMonitors() {
  monitorsLoading.value = true;
  try {
    const res = await client.value.system.monitors();
    hostMonitors.value = Array.isArray(res?.monitors) ? res.monitors : [];
    reconcileDraftRegionWithMonitors();
  } catch {
    hostMonitors.value = [];
  } finally {
    monitorsLoading.value = false;
  }
}

async function loadState(includeMonitors: boolean) {
  const loadTasks: Array<Promise<unknown>> = [
    executeLoad(() => client.value.browsers.settings.get(), {
      showErrorToast: false,
      tracking: { action: 'loadGridSettings', view: 'GridTeleportPopover' },
    }).then((res) => {
      if (res.ok && res.data?.grid) {
        draft.value = draftFromSettings(res.data.grid);
      }
    }),
  ];
  if (includeMonitors) {
    loadTasks.push(refreshMonitors());
  }
  await Promise.all(loadTasks);
  reconcileDraftRegionWithMonitors();
}

onMounted(() => {
  void loadState(false);
});

watch(popoverOpen, (isOpen) => {
  if (isOpen) {
    lastTileResult.value = null;
    void loadState(true);
  }
});

function applyMatrixPreset(presetId: unknown) {
  const found = MATRIX_PRESETS.find((p) => p.id === presetId);
  if (!found) return;
  if (found.mode === 'auto') {
    draft.value = { ...draft.value, mode: 'auto' };
    return;
  }
  draft.value = {
    ...draft.value,
    columns: found.cols ?? draft.value.columns,
    mode: 'fixed',
    rows: found.rows ?? draft.value.rows,
  };
}

function stepColumns(delta: -1 | 1) {
  draft.value = {
    ...draft.value,
    columns: Math.max(1, Math.min(8, draft.value.columns + delta)),
    mode: 'fixed',
  };
}

function stepRows(delta: -1 | 1) {
  draft.value = {
    ...draft.value,
    mode: 'fixed',
    rows: Math.max(1, Math.min(8, draft.value.rows + delta)),
  };
}

function stepMargin(delta: -1 | 1) {
  draft.value = {
    ...draft.value,
    margin: stepArrayValue(MARGIN_STEPS, draft.value.margin, delta),
  };
}

function stepScale(delta: -1 | 1) {
  draft.value = {
    ...draft.value,
    scaleFactor: stepArrayValue(SCALE_STEPS, draft.value.scaleFactor, delta),
  };
}

function buildRequest(persist: boolean): TileBrowserWindowsRequest {
  const d = draft.value;
  return {
    columns: d.columns,
    enabled: d.enabled,
    margin: d.margin,
    mode: d.mode,
    monitorIndex: d.region.monitorIndex,
    persist,
    rows: d.rows,
    scaleFactor: d.scaleFactor,
    workArea: {
      offsetX: d.region.offsetX,
      offsetY: d.region.offsetY,
      screenHeight: d.region.screenHeight,
      screenWidth: d.region.screenWidth,
    },
  };
}

async function runTile(persist: boolean) {
  const outcome = await executeTile(
    () => client.value.browsers.tileWindows(buildRequest(persist)),
    {
      errorFallback: $t('browsers.browser_action_failed'),
      showErrorToast: true,
      tracking: {
        action: persist ? 'saveAndTileWindows' : 'tileWindowsPreview',
        view: 'GridTeleportPopover',
      },
    },
  );
  if (!outcome.ok || !outcome.data) return;

  const res = outcome.data;
  lastTileResult.value = res;

  if (res.failed > 0) {
    pushBrowserNotification(
      kernel,
      'warning',
      $t('browsers.tile_windows_partial_fail', {
        cols: res.columns,
        failed: res.failed,
        rows: res.rows,
        tiled: res.tiled,
      }),
    );
    return;
  }
  if (res.tiled > 0) {
    pushBrowserNotification(
      kernel,
      'success',
      $t('browsers.tile_windows_done', {
        cols: res.columns,
        rows: res.rows,
        tiled: res.tiled,
      }),
    );
    return;
  }
  if (persist) {
    pushBrowserNotification(kernel, 'success', $t('browsers.grid_saved_msg'));
  } else {
    pushBrowserNotification(kernel, 'info', $t('browsers.tile_windows_empty'));
  }
}
</script>

<template>
  <Popover v-model:open="popoverOpen">
    <PopoverTrigger as-child>
      <Button
        type="button"
        variant="outline"
        size="sm"
        class="border-border/80 text-muted-foreground hover:text-foreground h-8 shrink-0 gap-1.5 whitespace-nowrap border text-xs font-normal"
        data-testid="grid-teleport-trigger"
      >
        <LayoutGrid data-icon="inline-start" />
        <span>{{ triggerLabel }}</span>
        <Badge
          v-if="runningCount > 0"
          variant="secondary"
          class="bg-muted text-muted-foreground h-4 min-w-4 rounded-sm px-1 text-[10px] leading-none font-medium tabular-nums"
        >
          {{ runningCount }}
        </Badge>
        <ChevronDown data-icon="inline-end" class="opacity-60" />
      </Button>
    </PopoverTrigger>

    <PopoverContent
      align="start"
      :side-offset="6"
      class="w-[min(94vw,540px)] p-4"
      data-testid="grid-teleport-popover"
    >
      <div class="flex flex-col gap-3">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <LayoutGrid class="text-primary size-4 shrink-0" />
            <span class="text-sm font-medium">
              {{ $t('browsers.settings_section_grid') }}
            </span>
            <Badge
              variant="secondary"
              class="text-[10px] tabular-nums"
              data-testid="grid-cdp-status-badge"
            >
              {{
                $t('browsers.grid_cdp_ready_badge', {
                  cdp: runningCdpCount,
                  total: runningCount,
                })
              }}
            </Badge>
          </div>

          <div class="flex items-center gap-2">
            <Label
              for="grid-popover-enabled"
              class="text-muted-foreground cursor-pointer text-xs"
            >
              {{ $t('browsers.grid_auto_enable') }}
            </Label>
            <Switch
              id="grid-popover-enabled"
              v-model="draft.enabled"
              data-testid="grid-popover-enabled"
            />
          </div>
        </div>

        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          class="flex-wrap justify-start"
          :model-value="activePresetKey"
          @update:model-value="applyMatrixPreset"
        >
          <ToggleGroupItem
            v-for="preset in MATRIX_PRESETS"
            :key="preset.id"
            :value="preset.id"
            :data-testid="`grid-preset-${preset.id}`"
          >
            {{
              preset.id === 'auto'
                ? $t('browsers.grid_auto_badge')
                : `${preset.cols}×${preset.rows}`
            }}
          </ToggleGroupItem>
        </ToggleGroup>

        <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div class="flex flex-col gap-1">
            <span class="text-muted-foreground text-[11px]">
              {{ $t('browsers.settings_grid_cols') }}
            </span>
            <ButtonGroup>
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                :disabled="draft.columns <= 1"
                data-testid="grid-cols-dec"
                @click="stepColumns(-1)"
              >
                <Minus />
              </Button>
              <ButtonGroupText
                class="min-w-8 justify-center px-1.5 text-xs font-medium tabular-nums"
                data-testid="grid-cols-val"
              >
                {{ draft.columns }}
              </ButtonGroupText>
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                :disabled="draft.columns >= 8"
                data-testid="grid-cols-inc"
                @click="stepColumns(1)"
              >
                <Plus />
              </Button>
            </ButtonGroup>
          </div>

          <div class="flex flex-col gap-1">
            <span class="text-muted-foreground text-[11px]">
              {{ $t('browsers.settings_grid_rows') }}
            </span>
            <ButtonGroup>
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                :disabled="draft.rows <= 1"
                data-testid="grid-rows-dec"
                @click="stepRows(-1)"
              >
                <Minus />
              </Button>
              <ButtonGroupText
                class="min-w-8 justify-center px-1.5 text-xs font-medium tabular-nums"
                data-testid="grid-rows-val"
              >
                {{ draft.rows }}
              </ButtonGroupText>
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                :disabled="draft.rows >= 8"
                data-testid="grid-rows-inc"
                @click="stepRows(1)"
              >
                <Plus />
              </Button>
            </ButtonGroup>
          </div>

          <div class="flex flex-col gap-1">
            <span class="text-muted-foreground text-[11px]">
              {{ $t('browsers.settings_margin') }}
            </span>
            <ButtonGroup>
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                :disabled="draft.margin <= MIN_MARGIN"
                data-testid="grid-margin-dec"
                @click="stepMargin(-1)"
              >
                <Minus />
              </Button>
              <ButtonGroupText
                class="min-w-10 justify-center px-1.5 text-xs font-medium tabular-nums"
                data-testid="grid-margin-val"
              >
                {{ draft.margin }}
              </ButtonGroupText>
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                :disabled="draft.margin >= MAX_MARGIN"
                data-testid="grid-margin-inc"
                @click="stepMargin(1)"
              >
                <Plus />
              </Button>
            </ButtonGroup>
          </div>

          <div class="flex flex-col gap-1">
            <span class="text-muted-foreground text-[11px]">
              {{ $t('browsers.settings_scale_factor') }}
            </span>
            <ButtonGroup>
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                :disabled="draft.scaleFactor <= MIN_SCALE"
                data-testid="grid-scale-dec"
                @click="stepScale(-1)"
              >
                <Minus />
              </Button>
              <ButtonGroupText
                class="min-w-10 justify-center px-1.5 text-xs font-medium tabular-nums"
                data-testid="grid-scale-val"
              >
                {{ draft.scaleFactor }}x
              </ButtonGroupText>
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                :disabled="draft.scaleFactor >= MAX_SCALE"
                data-testid="grid-scale-inc"
                @click="stepScale(1)"
              >
                <Plus />
              </Button>
            </ButtonGroup>
          </div>
        </div>

        <GridRegionPicker
          v-model="draft.region"
          :active-runners="previewRunnerCount"
          :columns="draft.columns"
          :grid-mode="draft.mode"
          :margin="draft.margin"
          :monitors="hostMonitors"
          :monitors-loading="monitorsLoading"
          :on-refresh-monitors="refreshMonitors"
          :rows="draft.rows"
          :scale-factor="draft.scaleFactor"
        />

        <Alert
          v-if="lastTileResult && lastTileResult.failed > 0"
          variant="destructive"
          data-testid="grid-teleport-error-alert"
        >
          <AlertTriangle />
          <AlertDescription>
            {{
              $t('browsers.tile_windows_partial_fail', {
                cols: lastTileResult.columns,
                failed: lastTileResult.failed,
                rows: lastTileResult.rows,
                tiled: lastTileResult.tiled,
              })
            }}
          </AlertDescription>
        </Alert>

        <Alert
          v-if="
            (lastTileResult && lastTileResult.skippedNoCdp > 0) ||
            (runningCount > 0 && runningCdpCount < runningCount)
          "
          data-testid="grid-teleport-nocdp-alert"
        >
          <AlertTriangle />
          <AlertDescription>
            {{
              $t('browsers.tile_windows_skipped_no_cdp', {
                count:
                  lastTileResult?.skippedNoCdp ??
                  Math.max(0, runningCount - runningCdpCount),
              })
            }}
          </AlertDescription>
        </Alert>

        <div
          class="border-border flex items-center justify-end gap-2 border-t pt-3"
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            :disabled="busy || runningCount === 0"
            data-testid="grid-teleport-preview-btn"
            @click="runTile(false)"
          >
            <Spinner v-if="tiling" data-icon="inline-start" />
            <LayoutGrid v-else data-icon="inline-start" />
            <span>{{ $t('browsers.grid_teleport_preview_btn') }}</span>
          </Button>

          <Button
            type="button"
            size="sm"
            :disabled="busy"
            data-testid="grid-save-apply-btn"
            @click="runTile(true)"
          >
            <Spinner v-if="tiling" data-icon="inline-start" />
            <Check v-else data-icon="inline-start" />
            <span>{{ $t('browsers.grid_save_teleport_btn') }}</span>
          </Button>
        </div>
      </div>
    </PopoverContent>
  </Popover>
</template>
