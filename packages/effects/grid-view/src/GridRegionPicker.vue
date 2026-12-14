<script lang="ts" setup>
import type { DisplayMonitorInfo } from '@operon/sdk';

import type {
  GridViewLabels,
  PixelRect,
  RegionBounds,
  RegionPreset,
} from './types';

import { computed, ref } from 'vue';

import { Badge, Button, Spinner } from '@operon-core/shadcn-ui';

import { AlertTriangle, Maximize2, Monitor, RefreshCw } from '@lucide/vue';
import { useEventListener } from '@vueuse/core';
import { clamp } from 'es-toolkit';

import {
  calculateGridPreview,
  clampAndNormalizeRegion,
  clampRegionToMonitors,
  computeMonitorSnapAxes,
  computeWorldEnvelope,
  doesRegionSpanMixedDpi,
  findPrimaryMonitor,
  isRegionOutsideMonitors,
  MICRO_CLICK_PX,
  MIN_REGION_H,
  MIN_REGION_W,
  presetForAllMonitorsWorkArea,
  presetForMonitorWorkArea,
  regionToRect,
  resolveEffectiveMonitors,
  resolveMonitorForRegion,
  snapCoordinate,
  toPercentRect,
} from './geometry';
import { DEFAULT_GRID_VIEW_LABELS } from './types';

type DragHandle = 'e' | 'n' | 'ne' | 'nw' | 's' | 'se' | 'sw' | 'w';
type DragMode = 'draw' | 'move' | 'resize';

interface DragSession {
  handle?: DragHandle;
  mode: DragMode;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startRegion: RegionBounds;
  startScreenX: number;
  startScreenY: number;
}

defineOptions({ name: 'GridRegionPicker' });

const props = withDefaults(
  defineProps<{
    activeRunners?: number;
    columns?: number;
    disabled?: boolean;
    gridMode?: 'auto' | 'fixed';
    labels?: Partial<GridViewLabels>;
    margin?: number;
    modelValue: RegionBounds;
    monitors?: readonly DisplayMonitorInfo[];
    monitorsLoading?: boolean;
    onRefreshMonitors?: () => Promise<void> | void;
    rows?: number;
    scaleFactor?: number;
  }>(),
  {
    activeRunners: 0,
    columns: 3,
    disabled: false,
    gridMode: 'auto',
    labels: undefined,
    margin: 0,
    monitors: undefined,
    monitorsLoading: false,
    onRefreshMonitors: undefined,
    rows: 2,
    scaleFactor: 1,
  },
);

const emit = defineEmits<{
  'update:modelValue': [value: RegionBounds];
}>();

const HANDLES: Record<DragHandle, string> = {
  e: '-right-1.5 top-1/2 -translate-y-1/2 cursor-ew-resize',
  n: 'left-1/2 -top-1.5 -translate-x-1/2 cursor-ns-resize',
  ne: '-right-1.5 -top-1.5 cursor-nesw-resize',
  nw: '-left-1.5 -top-1.5 cursor-nwse-resize',
  s: 'left-1/2 -bottom-1.5 -translate-x-1/2 cursor-ns-resize',
  se: '-right-1.5 -bottom-1.5 cursor-nwse-resize',
  sw: '-left-1.5 -bottom-1.5 cursor-nesw-resize',
  w: '-left-1.5 top-1/2 -translate-y-1/2 cursor-ew-resize',
};

const labels = computed<GridViewLabels>(() => ({
  ...DEFAULT_GRID_VIEW_LABELS,
  ...props.labels,
}));

const canvasRef = ref<HTMLElement | null>(null);
const dragSession = ref<DragSession | null>(null);
const draftRegion = ref<null | RegionBounds>(null);
const selectedScope = ref<'all' | number>('all');

const effectiveMonitors = computed(() =>
  resolveEffectiveMonitors(props.monitors),
);
const primaryMonitor = computed(() =>
  findPrimaryMonitor(effectiveMonitors.value),
);
const activeRegion = computed(() => draftRegion.value ?? props.modelValue);
const activeMonitor = computed(() =>
  resolveMonitorForRegion(effectiveMonitors.value, activeRegion.value),
);

const visibleMonitors = computed(() => {
  if (effectiveMonitors.value.length <= 1 || selectedScope.value === 'all') {
    return effectiveMonitors.value;
  }
  const found = effectiveMonitors.value.find(
    (m) => m.index === selectedScope.value,
  );
  return found ? [found] : effectiveMonitors.value;
});

const outOfMonitors = computed(() =>
  isRegionOutsideMonitors(effectiveMonitors.value, activeRegion.value),
);
const mixedDpiSpan = computed(() =>
  doesRegionSpanMixedDpi(effectiveMonitors.value, activeRegion.value),
);
const worldBounds = computed<PixelRect>(() =>
  computeWorldEnvelope(
    visibleMonitors.value,
    activeRegion.value,
    selectedScope.value === 'all' || outOfMonitors.value,
  ),
);
const dragBounds = computed<PixelRect>(() =>
  computeWorldEnvelope(
    visibleMonitors.value.map((m) => ({ ...m, bounds: m.workArea })),
    activeRegion.value,
    false,
  ),
);
const selectionStyle = computed(() =>
  toPercentRect(regionToRect(activeRegion.value), worldBounds.value),
);

const previewGrid = computed(() =>
  calculateGridPreview({
    activeRunners: props.activeRunners,
    columns: props.columns,
    margin: props.margin,
    mode: props.gridMode,
    osScaleFactor: activeMonitor.value.scaleFactor,
    region: activeRegion.value,
    rows: props.rows,
    scaleFactor: props.scaleFactor,
  }),
);

function formatMonitorChipLabel(monitor: DisplayMonitorInfo): string {
  const res = `${monitor.physicalBounds.width}×${monitor.physicalBounds.height}`;
  const dpi =
    Math.abs(monitor.scaleFactor - 1) > 0.05
      ? ` · ${Math.round(monitor.scaleFactor * 100)}%`
      : '';
  return `${labels.value.monitorItem(monitor.index + 1)} (${res}${dpi})`;
}

function selectMonitorScope(target: 'all' | number) {
  if (props.disabled) return;
  selectedScope.value = target;
  if (target === 'all') return;
  const chosen = effectiveMonitors.value.find((m) => m.index === target);
  if (chosen && activeMonitor.value.index !== chosen.index) {
    emit('update:modelValue', presetForMonitorWorkArea(chosen, 'full'));
  }
}

function clientToScreenCoords(
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  const el = canvasRef.value;
  if (!el) return { x: 0, y: 0 };
  const rect = el.getBoundingClientRect();
  const w = worldBounds.value;
  const rx =
    rect.width > 0 ? clamp((clientX - rect.left) / rect.width, 0, 1) : 0;
  const ry =
    rect.height > 0 ? clamp((clientY - rect.top) / rect.height, 0, 1) : 0;
  return {
    x: Math.round(w.x + rx * w.width),
    y: Math.round(w.y + ry * w.height),
  };
}

function startInteraction(
  mode: DragMode,
  e: PointerEvent,
  handle?: DragHandle,
) {
  if (props.disabled || !canvasRef.value) return;
  e.preventDefault();
  e.stopPropagation();
  const pt = clientToScreenCoords(e.clientX, e.clientY);
  try {
    canvasRef.value.setPointerCapture?.(e.pointerId);
  } catch {
    // Ignore pointer capture rejection in headless test environments.
  }
  dragSession.value = {
    handle,
    mode,
    pointerId: e.pointerId,
    startClientX: e.clientX,
    startClientY: e.clientY,
    startRegion: { ...props.modelValue },
    startScreenX: pt.x,
    startScreenY: pt.y,
  };
}

function onPointerMove(e: PointerEvent) {
  const session = dragSession.value;
  if (!session || session.pointerId !== e.pointerId) return;

  const { snapX, snapY } = computeMonitorSnapAxes(visibleMonitors.value);
  const bounds = dragBounds.value;
  const snapThreshold = Math.max(14, Math.round(worldBounds.value.width / 80));
  const pt = clientToScreenCoords(e.clientX, e.clientY);
  const dx = pt.x - session.startScreenX;
  const dy = pt.y - session.startScreenY;
  const base = session.startRegion;

  if (session.mode === 'draw') {
    if (
      Math.hypot(
        e.clientX - session.startClientX,
        e.clientY - session.startClientY,
      ) < MICRO_CLICK_PX
    ) {
      return;
    }
    draftRegion.value = clampRegionToMonitors(
      clampAndNormalizeRegion(
        session.startScreenX,
        session.startScreenY,
        snapCoordinate(pt.x, snapX, snapThreshold),
        snapCoordinate(pt.y, snapY, snapThreshold),
        bounds,
        visibleMonitors.value,
      ),
      visibleMonitors.value,
    );
    return;
  }

  if (session.mode === 'move') {
    const w = Math.min(base.screenWidth, bounds.width);
    const h = Math.min(base.screenHeight, bounds.height);
    const next: RegionBounds = {
      offsetX: Math.round(
        clamp(
          snapCoordinate(base.offsetX + dx, snapX, snapThreshold),
          bounds.x,
          bounds.x + bounds.width - w,
        ),
      ),
      offsetY: Math.round(
        clamp(
          snapCoordinate(base.offsetY + dy, snapY, snapThreshold),
          bounds.y,
          bounds.y + bounds.height - h,
        ),
      ),
      screenHeight: h,
      screenWidth: w,
    };
    draftRegion.value = clampRegionToMonitors(next, visibleMonitors.value);
    return;
  }

  let left = base.offsetX;
  let top = base.offsetY;
  let right = base.offsetX + base.screenWidth;
  let bottom = base.offsetY + base.screenHeight;
  const h = session.handle;
  if (h?.includes('w'))
    left = Math.min(
      right - MIN_REGION_W,
      snapCoordinate(left + dx, snapX, snapThreshold),
    );
  if (h?.includes('e'))
    right = Math.max(
      left + MIN_REGION_W,
      snapCoordinate(right + dx, snapX, snapThreshold),
    );
  if (h?.includes('n'))
    top = Math.min(
      bottom - MIN_REGION_H,
      snapCoordinate(top + dy, snapY, snapThreshold),
    );
  if (h?.includes('s'))
    bottom = Math.max(
      top + MIN_REGION_H,
      snapCoordinate(bottom + dy, snapY, snapThreshold),
    );

  draftRegion.value = clampRegionToMonitors(
    clampAndNormalizeRegion(
      left,
      top,
      right,
      bottom,
      bounds,
      visibleMonitors.value,
    ),
    visibleMonitors.value,
  );
}

function finishInteraction(e?: PointerEvent, commit = true) {
  const session = dragSession.value;
  if (!session || (e && session.pointerId !== e.pointerId)) return;
  try {
    canvasRef.value?.releasePointerCapture?.(session.pointerId);
  } catch {
    // Ignore when already released.
  }

  const next = draftRegion.value;
  dragSession.value = null;
  draftRegion.value = null;
  if (!commit) return;

  if (
    e &&
    session.mode === 'draw' &&
    Math.hypot(
      e.clientX - session.startClientX,
      e.clientY - session.startClientY,
    ) < MICRO_CLICK_PX
  ) {
    const pt = clientToScreenCoords(e.clientX, e.clientY);
    const clicked = visibleMonitors.value.find(
      (m) =>
        pt.x >= m.bounds.x &&
        pt.x <= m.bounds.x + m.bounds.width &&
        pt.y >= m.bounds.y &&
        pt.y <= m.bounds.y + m.bounds.height,
    );
    if (clicked && clicked.index !== activeMonitor.value.index) {
      emit('update:modelValue', presetForMonitorWorkArea(clicked, 'full'));
    }
    return;
  }
  if (next) emit('update:modelValue', next);
}

useEventListener(
  typeof window === 'undefined' ? undefined : window,
  'pointercancel',
  () => finishInteraction(undefined, false),
);

function applyPreset(preset: RegionPreset) {
  if (props.disabled) return;
  if (
    preset === 'full' &&
    selectedScope.value === 'all' &&
    effectiveMonitors.value.length > 1
  ) {
    emit(
      'update:modelValue',
      presetForAllMonitorsWorkArea(effectiveMonitors.value),
    );
    return;
  }
  const target =
    selectedScope.value === 'all'
      ? activeMonitor.value
      : (effectiveMonitors.value.find((m) => m.index === selectedScope.value) ??
        activeMonitor.value);
  emit('update:modelValue', presetForMonitorWorkArea(target, preset));
}

function resetToPrimaryMonitor() {
  if (props.disabled) return;
  selectedScope.value =
    effectiveMonitors.value.length > 1 ? 'all' : primaryMonitor.value.index;
  emit(
    'update:modelValue',
    presetForMonitorWorkArea(primaryMonitor.value, 'full'),
  );
}

const REGION_PRESETS = computed<
  Array<{ id: RegionPreset; label: string; testId: string }>
>(() => [
  {
    id: 'full',
    label: labels.value.presetFull,
    testId: 'grid-region-preset-full',
  },
  {
    id: 'leftHalf',
    label: labels.value.presetLeft,
    testId: 'grid-region-preset-left',
  },
  {
    id: 'rightHalf',
    label: labels.value.presetRight,
    testId: 'grid-region-preset-right',
  },
  {
    id: 'bottomRight',
    label: labels.value.presetCorner,
    testId: 'grid-region-preset-corner',
  },
]);
</script>

<template>
  <div class="flex flex-col gap-2.5 select-none">
    <div
      class="flex flex-wrap items-center justify-between gap-1.5"
      data-testid="grid-monitor-selector"
    >
      <div class="flex flex-wrap items-center gap-1">
        <Button
          v-if="effectiveMonitors.length > 1"
          type="button"
          size="sm"
          :variant="selectedScope === 'all' ? 'secondary' : 'outline'"
          class="h-7 px-2 text-xs"
          data-testid="grid-monitor-chip-all"
          @click="selectMonitorScope('all')"
        >
          {{ labels.monitorAll }}
        </Button>
        <Button
          v-for="monitor in effectiveMonitors"
          :key="monitor.id + monitor.index"
          type="button"
          size="sm"
          :variant="
            selectedScope === monitor.index ||
            (selectedScope === 'all' && activeMonitor.index === monitor.index)
              ? 'secondary'
              : 'outline'
          "
          class="h-7 gap-1 px-2 text-xs"
          :data-testid="`grid-monitor-chip-${monitor.index}`"
          @click="selectMonitorScope(monitor.index)"
        >
          <Monitor class="size-3 shrink-0" />
          <span>{{ formatMonitorChipLabel(monitor) }}</span>
          <Badge
            v-if="monitor.isPrimary"
            variant="outline"
            class="border-primary/40 text-primary h-4 px-1 text-[10px] leading-none"
          >
            {{ labels.monitorPrimary }}
          </Badge>
        </Button>
      </div>

      <Button
        v-if="onRefreshMonitors"
        type="button"
        size="sm"
        variant="ghost"
        class="h-7 gap-1 px-2 text-xs"
        :disabled="monitorsLoading"
        data-testid="grid-monitors-refresh"
        @click="onRefreshMonitors"
      >
        <Spinner v-if="monitorsLoading" class="size-3" />
        <RefreshCw v-else class="size-3" />
        <span>{{ labels.monitorsRefresh }}</span>
      </Button>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
      <span class="text-muted-foreground">
        {{
          labels.regionSummary({
            h: activeRegion.screenHeight,
            w: activeRegion.screenWidth,
            x: activeRegion.offsetX,
            y: activeRegion.offsetY,
          })
        }}
      </span>
      <span class="text-muted-foreground font-mono text-[11px] tabular-nums">
        {{ previewGrid.cols }}×{{ previewGrid.rows }} ·
        {{ previewGrid.slotW }}×{{ previewGrid.slotH }}px
      </span>
    </div>

    <div
      ref="canvasRef"
      data-testid="grid-region-canvas"
      class="bg-muted/30 border-border relative w-full overflow-hidden rounded-lg border"
      :style="{
        aspectRatio: `${worldBounds.width} / ${worldBounds.height}`,
        touchAction: 'none',
      }"
      @pointerdown="(e) => startInteraction('draw', e)"
      @pointermove="onPointerMove"
      @pointerup="(e) => finishInteraction(e, true)"
      @pointercancel="(e) => finishInteraction(e, false)"
    >
      <template
        v-for="monitor in visibleMonitors"
        :key="`rect-${monitor.id}-${monitor.index}`"
      >
        <div
          class="border-border/50 bg-muted/50 pointer-events-none absolute border border-dashed"
          :data-testid="`grid-monitor-bounds-${monitor.index}`"
          :style="toPercentRect(monitor.bounds, worldBounds)"
        ></div>
        <div
          class="bg-background/70 pointer-events-none absolute border transition-colors"
          :class="
            monitor.index === activeMonitor.index
              ? 'border-primary/40'
              : 'border-border/60'
          "
          :data-testid="`grid-monitor-workarea-${monitor.index}`"
          :style="toPercentRect(monitor.workArea, worldBounds)"
        >
          <span
            class="text-muted-foreground/80 absolute top-1 left-1.5 font-mono text-[10px]"
          >
            {{ labels.monitorItem(monitor.index + 1) }} ·
            {{ monitor.workArea.width }}×{{ monitor.workArea.height }}
          </span>
        </div>
      </template>

      <div
        data-testid="grid-region-box"
        class="absolute rounded-sm border-2 transition-colors"
        :class="[
          previewGrid.tooNarrow
            ? 'border-amber-500 bg-amber-500/10'
            : 'border-primary bg-primary/10',
          disabled ? 'opacity-60' : 'cursor-move',
        ]"
        :style="selectionStyle"
        @pointerdown="(e) => startInteraction('move', e)"
      >
        <div
          class="pointer-events-none grid h-full w-full gap-1 p-1"
          :style="{
            gridTemplateColumns: `repeat(${previewGrid.cols}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${previewGrid.rows}, minmax(0, 1fr))`,
          }"
        >
          <div
            v-for="idx in previewGrid.cells"
            :key="idx"
            class="border-primary/30 bg-background/60 text-muted-foreground flex items-center justify-center rounded-[2px] border font-mono text-[10px] tabular-nums"
          >
            {{ idx }}
          </div>
        </div>

        <button
          v-for="(cursorClass, h) in HANDLES"
          :key="h"
          type="button"
          :data-testid="`grid-region-handle-${h}`"
          class="bg-background border-primary absolute size-3 rounded-full border-2 shadow-2xs"
          :class="cursorClass"
          :aria-label="h"
          @pointerdown="(e) => startInteraction('resize', e, h)"
        ></button>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-1.5">
      <Button
        v-for="preset in REGION_PRESETS"
        :key="preset.id"
        type="button"
        size="sm"
        variant="outline"
        class="h-7 gap-1 px-2 text-xs"
        :data-testid="preset.testId"
        @click="applyPreset(preset.id)"
      >
        <Maximize2 v-if="preset.id === 'full'" class="size-3" />
        <span>{{ preset.label }}</span>
      </Button>

      <Button
        v-if="outOfMonitors"
        type="button"
        size="sm"
        variant="secondary"
        class="ml-auto h-7 px-2 text-xs"
        data-testid="grid-region-reset-screen"
        @click="resetToPrimaryMonitor"
      >
        {{ labels.regionResetScreen }}
      </Button>
    </div>

    <p
      v-if="outOfMonitors"
      class="flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400"
      data-testid="grid-region-out-of-monitors-warn"
    >
      <AlertTriangle class="size-3 shrink-0" />
      <span>{{ labels.outOfMonitorsWarn }}</span>
    </p>
    <p
      v-if="mixedDpiSpan"
      class="flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400"
      data-testid="grid-region-mixed-dpi-warn"
    >
      <AlertTriangle class="size-3 shrink-0" />
      <span>{{ labels.mixedDpiWarn }}</span>
    </p>
    <p
      v-if="previewGrid.tooNarrow"
      class="flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400"
      data-testid="browser-settings-grid-min-width-warn"
    >
      <AlertTriangle class="size-3 shrink-0" />
      <span>{{ labels.minWidthWarn(previewGrid.effectiveSlotW) }}</span>
    </p>
  </div>
</template>
