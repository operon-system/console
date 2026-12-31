<script lang="ts" setup>
import type {
  BrowsersSettings,
  DisplayMonitorInfo,
  TileBrowserWindowsRequest,
  TileBrowserWindowsResponse,
} from '@operon/sdk';

import type {
  GridDraftState,
  GridNotifyEvent,
  GridViewClient,
  GridViewLabels,
} from './types';

import { computed, inject, ref, watch } from 'vue';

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
import {
  QueryClient,
  useMutation,
  useQuery,
  VUE_QUERY_CLIENT,
} from '@tanstack/vue-query';
import { clamp } from 'es-toolkit';

import { clampRegionToMonitors } from './geometry';
import GridRegionPicker from './GridRegionPicker.vue';
import { DEFAULT_GRID_VIEW_LABELS } from './types';

defineOptions({ name: 'GridTeleportPopover' });

const props = defineProps<{
  client: GridViewClient;
  labels?: Partial<GridViewLabels>;
  runningCdpCount: number;
  runningCount: number;
}>();

const emit = defineEmits<{
  notify: [event: GridNotifyEvent];
}>();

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

function resolveQueryClient(): QueryClient {
  return (
    inject<null | QueryClient>(VUE_QUERY_CLIENT, null) ??
    new QueryClient({
      defaultOptions: {
        queries: { refetchOnWindowFocus: false, retry: false },
      },
    })
  );
}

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
    columns: clamp(grid.matrix.columns || 3, 1, 8),
    enabled: Boolean(grid.enabled),
    margin: clamp(grid.display.margin ?? 0, 0, 64),
    mode: grid.mode === 'fixed' ? 'fixed' : 'auto',
    region: {
      monitorIndex: grid.display.monitorIndex ?? 0,
      offsetX: grid.display.offsetX ?? 0,
      offsetY: grid.display.offsetY ?? 0,
      screenHeight: Math.max(240, grid.display.screenHeight || 1080),
      screenWidth: Math.max(320, grid.display.screenWidth || 1920),
    },
    rows: clamp(grid.matrix.rows || 2, 1, 8),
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
  return steps[clamp(closestIdx + delta, 0, steps.length - 1)] ?? current;
}

const labels = computed<GridViewLabels>(() => ({
  ...DEFAULT_GRID_VIEW_LABELS,
  ...props.labels,
}));

const queryClient = resolveQueryClient();
const popoverOpen = ref(false);
const draft = ref<GridDraftState>(createDefaultDraft());
const lastTileResult = ref<null | TileBrowserWindowsResponse>(null);

const settingsQuery = useQuery(
  {
    queryFn: () => props.client.getSettings(),
    queryKey: ['operon', 'grid-view', 'settings'],
  },
  queryClient,
);

const monitorsQuery = useQuery(
  {
    enabled: popoverOpen,
    queryFn: () => props.client.getMonitors(),
    queryKey: ['operon', 'grid-view', 'monitors'],
  },
  queryClient,
);

const hostMonitors = computed<DisplayMonitorInfo[]>(() =>
  Array.isArray(monitorsQuery.data.value) ? [...monitorsQuery.data.value] : [],
);

function applyMonitorsClamp() {
  if (hostMonitors.value.length === 0) return;
  draft.value = {
    ...draft.value,
    region: clampRegionToMonitors(draft.value.region, hostMonitors.value),
  };
}

watch(
  () => settingsQuery.dataUpdatedAt.value,
  () => {
    const grid = settingsQuery.data.value;
    if (!grid) return;
    draft.value = draftFromSettings(grid);
    applyMonitorsClamp();
  },
  { immediate: true },
);

watch(hostMonitors, applyMonitorsClamp);

watch(popoverOpen, (isOpen) => {
  if (!isOpen) return;
  lastTileResult.value = null;
  void settingsQuery.refetch();
  void monitorsQuery.refetch();
});

const tileMutation = useMutation(
  {
    mutationFn: ({ persist }: { persist: boolean }) => {
      const d = draft.value;
      const req: TileBrowserWindowsRequest = {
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
      return props.client.tileWindows(req);
    },
    onError: (err) => {
      emit('notify', {
        message:
          err instanceof Error && err.message
            ? err.message
            : labels.value.actionFailed,
        type: 'error',
      });
    },
    onSuccess: (res, { persist }) => {
      lastTileResult.value = res;
      if (persist)
        void queryClient.invalidateQueries({
          queryKey: ['operon', 'grid-view', 'settings'],
        });
      if (res.failed > 0) {
        emit('notify', {
          message: labels.value.tilePartialFail({
            cols: res.columns,
            failed: res.failed,
            rows: res.rows,
            tiled: res.tiled,
          }),
          type: 'warning',
        });
      } else if (res.tiled > 0) {
        emit('notify', {
          message: labels.value.tileSuccess({
            cols: res.columns,
            rows: res.rows,
            tiled: res.tiled,
          }),
          type: 'success',
        });
      } else {
        emit('notify', {
          message: persist ? labels.value.savedMsg : labels.value.tileEmpty,
          type: persist ? 'success' : 'info',
        });
      }
    },
  },
  queryClient,
);

const busy = computed(
  () => tileMutation.isPending.value || settingsQuery.isFetching.value,
);
const triggerLabel = computed(() => {
  if (!draft.value.enabled)
    return `${labels.value.triggerLabel} · ${labels.value.offBadge}`;
  if (draft.value.mode === 'fixed')
    return `${labels.value.triggerLabel} · ${draft.value.columns}×${draft.value.rows}`;
  return `${labels.value.triggerLabel} · ${labels.value.autoBadge}`;
});

const activePresetKey = computed<string | undefined>(() => {
  if (draft.value.mode === 'auto') return 'auto';
  return MATRIX_PRESETS.find(
    (p) =>
      p.mode === 'fixed' &&
      p.cols === draft.value.columns &&
      p.rows === draft.value.rows,
  )?.id;
});

function applyMatrixPreset(presetId: unknown) {
  const found = MATRIX_PRESETS.find((p) => p.id === presetId);
  if (!found) return;
  draft.value =
    found.mode === 'auto'
      ? { ...draft.value, mode: 'auto' }
      : {
          ...draft.value,
          columns: found.cols ?? draft.value.columns,
          mode: 'fixed',
          rows: found.rows ?? draft.value.rows,
        };
}

const STEPPERS = computed(() => [
  {
    atMax: draft.value.columns >= 8,
    atMin: draft.value.columns <= 1,
    display: String(draft.value.columns),
    key: 'cols',
    label: labels.value.columns,
    step: (d: -1 | 1) =>
      (draft.value = {
        ...draft.value,
        columns: clamp(draft.value.columns + d, 1, 8),
        mode: 'fixed',
      }),
  },
  {
    atMax: draft.value.rows >= 8,
    atMin: draft.value.rows <= 1,
    display: String(draft.value.rows),
    key: 'rows',
    label: labels.value.rows,
    step: (d: -1 | 1) =>
      (draft.value = {
        ...draft.value,
        mode: 'fixed',
        rows: clamp(draft.value.rows + d, 1, 8),
      }),
  },
  {
    atMax: draft.value.margin >= 24,
    atMin: draft.value.margin <= 0,
    display: String(draft.value.margin),
    key: 'margin',
    label: labels.value.margin,
    step: (d: -1 | 1) =>
      (draft.value = {
        ...draft.value,
        margin: stepArrayValue(MARGIN_STEPS, draft.value.margin, d),
      }),
  },
  {
    atMax: draft.value.scaleFactor >= 1.5,
    atMin: draft.value.scaleFactor <= 0.75,
    display: `${draft.value.scaleFactor}x`,
    key: 'scale',
    label: labels.value.scaleFactor,
    step: (d: -1 | 1) =>
      (draft.value = {
        ...draft.value,
        scaleFactor: stepArrayValue(SCALE_STEPS, draft.value.scaleFactor, d),
      }),
  },
]);
</script>

<template>
  <Popover v-model:open="popoverOpen">
    <PopoverTrigger as-child>
      <Button
        type="button"
        variant="outline"
        size="sm"
        class="border-border/80 text-muted-foreground hover:text-foreground shrink-0 gap-1.5 whitespace-nowrap border text-xs font-normal"
        :aria-label="triggerLabel"
        :title="triggerLabel"
        data-testid="grid-teleport-trigger"
      >
        <LayoutGrid data-icon="inline-start" />
        <span class="hidden sm:inline">{{ triggerLabel }}</span>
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
      class="w-[520px] max-w-[calc(100vw-2rem)] p-4"
      data-testid="grid-teleport-popover"
    >
      <div class="flex flex-col gap-3.5">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <LayoutGrid class="text-primary size-4 shrink-0" />
            <span class="text-sm font-semibold">{{ labels.popoverTitle }}</span>
            <Badge
              variant="secondary"
              class="h-5 px-1.5 text-[11px] font-medium tabular-nums"
              data-testid="grid-cdp-status-badge"
            >
              {{ labels.cdpReadyBadge(runningCdpCount, runningCount) }}
            </Badge>
          </div>
          <div class="flex items-center gap-2">
            <Label
              for="grid-popover-enabled"
              class="text-muted-foreground cursor-pointer text-xs"
            >
              {{ labels.autoEnable }}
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
                ? labels.autoBadge
                : `${preset.cols}×${preset.rows}`
            }}
          </ToggleGroupItem>
        </ToggleGroup>

        <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div
            v-for="item in STEPPERS"
            :key="item.key"
            class="flex flex-col gap-1"
          >
            <span class="text-muted-foreground text-[11px]">{{
              item.label
            }}</span>
            <ButtonGroup>
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                :disabled="item.atMin"
                :data-testid="`grid-${item.key}-dec`"
                @click="item.step(-1)"
              >
                <Minus />
              </Button>
              <ButtonGroupText
                class="min-w-8 justify-center px-1.5 text-xs font-medium tabular-nums"
                :data-testid="`grid-${item.key}-val`"
              >
                {{ item.display }}
              </ButtonGroupText>
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                :disabled="item.atMax"
                :data-testid="`grid-${item.key}-inc`"
                @click="item.step(1)"
              >
                <Plus />
              </Button>
            </ButtonGroup>
          </div>
        </div>

        <GridRegionPicker
          v-model="draft.region"
          :active-runners="runningCdpCount > 0 ? runningCdpCount : 4"
          :columns="draft.columns"
          :grid-mode="draft.mode"
          :labels="labels"
          :margin="draft.margin"
          :monitors="hostMonitors"
          :monitors-loading="monitorsQuery.isFetching.value"
          :on-refresh-monitors="
            () => monitorsQuery.refetch().then(() => undefined)
          "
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
              labels.tilePartialFail({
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
              labels.tileSkippedNoCdp(
                lastTileResult?.skippedNoCdp ??
                  Math.max(0, runningCount - runningCdpCount),
              )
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
            @click="tileMutation.mutate({ persist: false })"
          >
            <Spinner
              v-if="tileMutation.isPending.value"
              data-icon="inline-start"
            />
            <LayoutGrid v-else data-icon="inline-start" />
            <span>{{ labels.previewBtn }}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            :disabled="busy"
            data-testid="grid-save-apply-btn"
            @click="tileMutation.mutate({ persist: true })"
          >
            <Spinner
              v-if="tileMutation.isPending.value"
              data-icon="inline-start"
            />
            <Check v-else data-icon="inline-start" />
            <span>{{ labels.saveApplyBtn }}</span>
          </Button>
        </div>
      </div>
    </PopoverContent>
  </Popover>
</template>
