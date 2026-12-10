<script lang="ts" setup>
import type { DisplayMonitorInfo } from '@operon/sdk';

import type {
  PixelRect,
  RegionBounds,
  RegionPreset,
} from './grid-region-geometry';

import { computed, onBeforeUnmount, ref } from 'vue';

import { Badge, Button, Spinner } from '@operon-core/shadcn-ui';

import {
  AlertTriangle,
  LayoutGrid,
  Maximize2,
  Monitor,
  RefreshCw,
} from '@lucide/vue';

import { $t } from '../../locales';
import {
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
  presetForMonitorWorkArea,
  regionToRect,
  resolveEffectiveMonitors,
  resolveMonitorForRegion,
  snapCoordinate,
  toPercentRect,
} from './grid-region-geometry';

export type { RegionBounds };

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
    margin?: number;
    modelValue: RegionBounds;
    monitors?: readonly DisplayMonitorInfo[];
    monitorsLoading?: boolean;
    onRefreshMonitors?: () => Promise<void> | void;
    onTileNow?: (region: RegionBounds) => Promise<void> | void;
    rows?: number;
    scaleFactor?: number;
    tiling?: boolean;
  }>(),
  {
    activeRunners: 0,
    columns: 3,
    disabled: false,
    gridMode: 'auto',
    margin: 0,
    monitors: undefined,
    monitorsLoading: false,
    onRefreshMonitors: undefined,
    onTileNow: undefined,
    rows: 2,
    scaleFactor: 1,
    tiling: false,
  },
);

const emit = defineEmits<{
  'update:modelValue': [value: RegionBounds];
}>();

const HANDLES: DragHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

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

const activeRegion = computed<RegionBounds>(
  () => draftRegion.value ?? props.modelValue,
);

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

function monitorOuterStyle(monitor: DisplayMonitorInfo) {
  return toPercentRect(monitor.bounds, worldBounds.value);
}

function monitorWorkAreaStyle(monitor: DisplayMonitorInfo) {
  return toPercentRect(monitor.workArea, worldBounds.value);
}

const selectionStyle = computed(() =>
  toPercentRect(regionToRect(activeRegion.value), worldBounds.value),
);

const previewGrid = computed(() => {
  let cols: number;
  let rows: number;
  if (props.gridMode === 'fixed') {
    cols = Math.max(1, props.columns);
    rows = Math.max(1, props.rows);
  } else {
    const n = Math.max(1, props.activeRunners);
    if (n === 1) {
      cols = 1;
      rows = 1;
    } else if (n === 2) {
      cols = 2;
      rows = 1;
    } else if (n <= 4) {
      cols = 2;
      rows = 2;
    } else if (n <= 6) {
      cols = 3;
      rows = 2;
    } else if (n <= 9) {
      cols = 3;
      rows = 3;
    } else {
      cols = Math.max(1, Math.ceil(Math.sqrt(n)));
      rows = Math.max(1, Math.ceil(n / cols));
    }
  }
  const r = activeRegion.value;
  const gap = Math.max(0, props.margin);
  const availW = Math.max(0, r.screenWidth - gap * (cols + 1));
  const availH = Math.max(0, r.screenHeight - gap * (rows + 1));
  const rawW = Math.max(1, Math.floor(availW / cols));
  const rawH = Math.max(1, Math.floor(availH / rows));
  const slotW = availW > 0 && availW < cols * 200 ? rawW : Math.max(200, rawW);
  const slotH = availH > 0 && availH < rows * 150 ? rawH : Math.max(150, rawH);
  const effectiveScale =
    Math.abs(props.scaleFactor - 1) > 0.001
      ? activeMonitor.value.scaleFactor / Math.max(0.25, props.scaleFactor)
      : 1;
  const effectiveSlotW = Math.round(slotW * effectiveScale);
  return {
    cells: cols * rows,
    cols,
    effectiveSlotW,
    rows,
    slotH,
    slotW,
    tooNarrow: effectiveSlotW < 500,
  };
});

function formatMonitorChipLabel(monitor: DisplayMonitorInfo): string {
  const base = $t('browsers.region_monitor_item', {
    num: monitor.index + 1,
  });
  const res = `${monitor.physicalBounds.width}×${monitor.physicalBounds.height}`;
  const dpi =
    Math.abs(monitor.scaleFactor - 1) > 0.05
      ? ` · ${Math.round(monitor.scaleFactor * 100)}%`
      : '';
  return `${base} (${res}${dpi})`;
}

function selectMonitorScope(target: 'all' | number) {
  if (props.disabled) return;
  selectedScope.value = target;
  if (target === 'all') return;

  const chosen = effectiveMonitors.value.find((m) => m.index === target);
  if (!chosen) return;
  if (activeMonitor.value.index !== chosen.index) {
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
  const ratioX =
    rect.width > 0
      ? Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
      : 0;
  const ratioY =
    rect.height > 0
      ? Math.min(1, Math.max(0, (clientY - rect.top) / rect.height))
      : 0;
  return {
    x: Math.round(w.x + ratioX * w.width),
    y: Math.round(w.y + ratioY * w.height),
  };
}

function startInteraction(
  mode: DragMode,
  e: PointerEvent,
  handle?: DragHandle,
) {
  if (props.disabled) return;
  const canvas = canvasRef.value;
  if (!canvas) return;
  e.preventDefault();
  e.stopPropagation();

  const pt = clientToScreenCoords(e.clientX, e.clientY);
  try {
    canvas.setPointerCapture?.(e.pointerId);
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
  const maxX = bounds.x + bounds.width;
  const maxY = bounds.y + bounds.height;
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
    const curX = snapCoordinate(pt.x, snapX, snapThreshold);
    const curY = snapCoordinate(pt.y, snapY, snapThreshold);
    draftRegion.value = clampRegionToMonitors(
      clampAndNormalizeRegion(
        session.startScreenX,
        session.startScreenY,
        curX,
        curY,
        bounds,
        visibleMonitors.value,
      ),
      visibleMonitors.value,
    );
    return;
  }

  if (session.mode === 'move') {
    const rawX = snapCoordinate(base.offsetX + dx, snapX, snapThreshold);
    const rawY = snapCoordinate(base.offsetY + dy, snapY, snapThreshold);
    const clampedX = Math.max(
      bounds.x,
      Math.min(maxX - Math.min(base.screenWidth, bounds.width), rawX),
    );
    const clampedY = Math.max(
      bounds.y,
      Math.min(maxY - Math.min(base.screenHeight, bounds.height), rawY),
    );
    const next: RegionBounds = {
      offsetX: Math.round(clampedX),
      offsetY: Math.round(clampedY),
      screenHeight: Math.min(base.screenHeight, bounds.height),
      screenWidth: Math.min(base.screenWidth, bounds.width),
    };
    draftRegion.value = clampRegionToMonitors(next, visibleMonitors.value);
    return;
  }

  let left = base.offsetX;
  let top = base.offsetY;
  let right = base.offsetX + base.screenWidth;
  let bottom = base.offsetY + base.screenHeight;
  const h = session.handle;

  if (h?.includes('w')) {
    left = Math.min(
      right - MIN_REGION_W,
      snapCoordinate(base.offsetX + dx, snapX, snapThreshold),
    );
  }
  if (h?.includes('e')) {
    right = Math.max(
      left + MIN_REGION_W,
      snapCoordinate(right + dx, snapX, snapThreshold),
    );
  }
  if (h?.includes('n')) {
    top = Math.min(
      bottom - MIN_REGION_H,
      snapCoordinate(base.offsetY + dy, snapY, snapThreshold),
    );
  }
  if (h?.includes('s')) {
    bottom = Math.max(
      top + MIN_REGION_H,
      snapCoordinate(bottom + dy, snapY, snapThreshold),
    );
  }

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
  if (!session) return;
  if (e && session.pointerId !== e.pointerId) return;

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
    // Micro-click on another monitor in multi-monitor canvas focuses its full work area.
    const pt = clientToScreenCoords(e.clientX, e.clientY);
    const clickedMonitor = visibleMonitors.value.find(
      (m) =>
        pt.x >= m.bounds.x &&
        pt.x <= m.bounds.x + m.bounds.width &&
        pt.y >= m.bounds.y &&
        pt.y <= m.bounds.y + m.bounds.height,
    );
    if (clickedMonitor && clickedMonitor.index !== activeMonitor.value.index) {
      emit(
        'update:modelValue',
        presetForMonitorWorkArea(clickedMonitor, 'full'),
      );
    }
    return;
  }

  if (next) {
    emit('update:modelValue', next);
  }
}

function applyPreset(preset: RegionPreset) {
  if (props.disabled) return;
  const targetMonitor =
    selectedScope.value === 'all'
      ? activeMonitor.value
      : (effectiveMonitors.value.find((m) => m.index === selectedScope.value) ??
        activeMonitor.value);
  emit('update:modelValue', presetForMonitorWorkArea(targetMonitor, preset));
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

function handleCursorClass(handle: DragHandle): string {
  const pos: Record<DragHandle, string> = {
    e: '-right-1.5 top-1/2 -translate-y-1/2 cursor-ew-resize',
    n: 'left-1/2 -top-1.5 -translate-x-1/2 cursor-ns-resize',
    ne: '-right-1.5 -top-1.5 cursor-nesw-resize',
    nw: '-left-1.5 -top-1.5 cursor-nwse-resize',
    s: 'left-1/2 -bottom-1.5 -translate-x-1/2 cursor-ns-resize',
    se: '-right-1.5 -bottom-1.5 cursor-nwse-resize',
    sw: '-left-1.5 -bottom-1.5 cursor-nesw-resize',
    w: '-left-1.5 top-1/2 -translate-y-1/2 cursor-ew-resize',
  };
  return pos[handle];
}

onBeforeUnmount(() => {
  finishInteraction(undefined, false);
});
</script>

<template>
  <div class="flex flex-col gap-2.5 select-none">
    <!-- Connected Host Monitors Bar -->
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
          {{ $t('browsers.region_monitor_all') }}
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
            class="h-4 px-1 text-[10px] font-normal"
          >
            {{ $t('browsers.region_monitor_primary') }}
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
        <span>{{ $t('browsers.region_monitors_refresh') }}</span>
      </Button>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
      <span class="text-muted-foreground">
        {{
          $t('browsers.region_picker_summary', {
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
      <!-- All Connected Monitor Frames & Work Areas -->
      <template
        v-for="monitor in visibleMonitors"
        :key="`rect-${monitor.id}-${monitor.index}`"
      >
        <div
          class="border-border/50 bg-muted/50 pointer-events-none absolute border border-dashed"
          :data-testid="`grid-monitor-bounds-${monitor.index}`"
          :style="monitorOuterStyle(monitor)"
        ></div>
        <div
          class="bg-background/70 pointer-events-none absolute border transition-colors"
          :class="
            monitor.index === activeMonitor.index
              ? 'border-primary/40'
              : 'border-border/60'
          "
          :data-testid="`grid-monitor-workarea-${monitor.index}`"
          :style="monitorWorkAreaStyle(monitor)"
        >
          <span
            class="text-muted-foreground/80 absolute top-1 left-1.5 font-mono text-[10px]"
          >
            {{
              $t('browsers.region_monitor_item', {
                num: monitor.index + 1,
              })
            }}
            · {{ monitor.workArea.width }}×{{ monitor.workArea.height }}
          </span>
        </div>
      </template>

      <!-- Drawn Active Grid Region -->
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
          v-for="h in HANDLES"
          :key="h"
          type="button"
          :data-testid="`grid-region-handle-${h}`"
          class="bg-background border-primary absolute size-3 rounded-full border-2 shadow-2xs"
          :class="handleCursorClass(h)"
          :aria-label="h"
          @pointerdown="(e) => startInteraction('resize', e, h)"
        ></button>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-1.5">
      <Button
        type="button"
        size="sm"
        variant="outline"
        class="h-7 gap-1 px-2 text-xs"
        data-testid="grid-region-preset-full"
        @click="applyPreset('full')"
      >
        <Maximize2 class="size-3" />
        <span>{{ $t('browsers.region_preset_full') }}</span>
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        class="h-7 px-2 text-xs"
        data-testid="grid-region-preset-left"
        @click="applyPreset('leftHalf')"
      >
        {{ $t('browsers.region_preset_left') }}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        class="h-7 px-2 text-xs"
        data-testid="grid-region-preset-right"
        @click="applyPreset('rightHalf')"
      >
        {{ $t('browsers.region_preset_right') }}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        class="h-7 px-2 text-xs"
        data-testid="grid-region-preset-corner"
        @click="applyPreset('bottomRight')"
      >
        {{ $t('browsers.region_preset_corner') }}
      </Button>

      <div class="ml-auto flex flex-wrap items-center gap-1.5">
        <Button
          v-if="outOfMonitors"
          type="button"
          size="sm"
          variant="secondary"
          class="h-7 px-2 text-xs"
          data-testid="grid-region-reset-screen"
          @click="resetToPrimaryMonitor"
        >
          {{ $t('browsers.region_preset_reset_primary') }}
        </Button>
        <Button
          v-if="onTileNow && activeRunners > 0"
          type="button"
          size="sm"
          variant="secondary"
          class="h-7 gap-1 px-2 text-xs"
          :disabled="disabled || tiling"
          data-testid="grid-region-tile-now"
          @click="onTileNow(activeRegion)"
        >
          <Spinner v-if="tiling" class="size-3" />
          <LayoutGrid v-else class="size-3" />
          <span>{{ $t('browsers.tile_windows_btn') }}</span>
        </Button>
      </div>
    </div>

    <p
      v-if="outOfMonitors"
      class="flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400"
      data-testid="grid-region-out-of-monitors-warn"
    >
      <AlertTriangle class="size-3 shrink-0" />
      <span>{{ $t('browsers.region_out_of_monitors_warn') }}</span>
    </p>

    <p
      v-if="mixedDpiSpan"
      class="flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400"
      data-testid="grid-region-mixed-dpi-warn"
    >
      <AlertTriangle class="size-3 shrink-0" />
      <span>{{ $t('browsers.region_mixed_dpi_warn') }}</span>
    </p>

    <p
      v-if="previewGrid.tooNarrow"
      class="flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400"
      data-testid="browser-settings-grid-min-width-warn"
    >
      <AlertTriangle class="size-3 shrink-0" />
      <span>
        {{
          $t('browsers.settings_grid_min_width_warn', {
            width: previewGrid.effectiveSlotW,
          })
        }}
      </span>
    </p>
  </div>
</template>
