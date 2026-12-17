<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

import {
  Badge,
  Button,
  CardContent,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from '@operon-core/shadcn-ui';

import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  EyeOff,
  Hand,
  Layers,
  MousePointer2,
  Pause,
  Play,
  RotateCcw,
  ScanEye,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
} from '@lucide/vue';

import ScrollReveal from '#/components/ScrollReveal.vue';
import SpotlightCard from '#/components/SpotlightCard.vue';
import { $t } from '#/locales';

defineOptions({ name: 'HybridInteractionSection' });

type EngineMode = 'legacy' | 'operon';
type TargetKind = 'canvas' | 'dom' | 'iframe';
type SolutionLayer = 'bezier' | 'cdp' | 'grounding' | 'takeover';

interface Point {
  x: number;
  y: number;
}

interface TargetConfig {
  boxHeight: number;
  boxWidth: number;
  boxX: number;
  boxY: number;
  id: TargetKind;
  legacySelector: string;
  p0: Point;
  p1: Point;
  p2: Point;
  p3: Point;
  tagKey: string;
  visionLabel: string;
}

const TARGET_MAP: Record<TargetKind, TargetConfig> = {
  canvas: {
    boxHeight: 36,
    boxWidth: 76,
    boxX: 254,
    boxY: 82,
    id: 'canvas',
    legacySelector: 'canvas >> ERR_NO_DOM_NODE',
    p0: { x: 46, y: 174 },
    p1: { x: 112, y: 58 },
    p2: { x: 224, y: 152 },
    p3: { x: 292, y: 100 },
    tagKey: 'landing.interTargetCanvas',
    visionLabel: 'Vision bbox · (292, 100)',
  },
  dom: {
    boxHeight: 32,
    boxWidth: 96,
    boxX: 252,
    boxY: 36,
    id: 'dom',
    legacySelector: 'button.btn-e8f2a (stale)',
    p0: { x: 52, y: 168 },
    p1: { x: 96, y: 74 },
    p2: { x: 214, y: 92 },
    p3: { x: 300, y: 52 },
    tagKey: 'landing.interTargetDom',
    visionLabel: 'AXTree role=button · (300, 52)',
  },
  iframe: {
    boxHeight: 32,
    boxWidth: 88,
    boxX: 248,
    boxY: 138,
    id: 'iframe',
    legacySelector: 'iframe#ext-auth >> BLOCKED',
    p0: { x: 48, y: 66 },
    p1: { x: 128, y: 192 },
    p2: { x: 218, y: 88 },
    p3: { x: 292, y: 154 },
    tagKey: 'landing.interTargetIframe',
    visionLabel: 'Vision + HITL Gate · (292, 154)',
  },
};

const TARGET_LIST: TargetConfig[] = [
  TARGET_MAP.canvas,
  TARGET_MAP.dom,
  TARGET_MAP.iframe,
];

const activeMode = ref<EngineMode>('operon');
const activeTargetId = ref<TargetKind>('canvas');
const activeSolution = ref<SolutionLayer>('grounding');
const humanTakeover = ref(false);
const animProgress = ref(1);

let animFrameId: number | undefined;

const painCards = computed(() => [
  {
    badge: $t('landing.interPain1Badge'),
    desc: $t('landing.interPain1Desc'),
    icon: EyeOff,
    title: $t('landing.interPain1Title'),
  },
  {
    badge: $t('landing.interPain2Badge'),
    desc: $t('landing.interPain2Desc'),
    icon: ShieldAlert,
    title: $t('landing.interPain2Title'),
  },
  {
    badge: $t('landing.interPain3Badge'),
    desc: $t('landing.interPain3Desc'),
    icon: AlertTriangle,
    title: $t('landing.interPain3Title'),
  },
]);

const solutionItems = computed<
  Array<{
    badge: string;
    desc: string;
    icon: typeof ScanEye;
    id: SolutionLayer;
    title: string;
  }>
>(() => [
  {
    badge: $t('landing.interSol1Badge'),
    desc: $t('landing.interSol1Desc'),
    icon: ScanEye,
    id: 'grounding',
    title: $t('landing.interSol1Title'),
  },
  {
    badge: $t('landing.interSol2Badge'),
    desc: $t('landing.interSol2Desc'),
    icon: MousePointer2,
    id: 'cdp',
    title: $t('landing.interSol2Title'),
  },
  {
    badge: $t('landing.interSol3Badge'),
    desc: $t('landing.interSol3Desc'),
    icon: Activity,
    id: 'bezier',
    title: $t('landing.interSol3Title'),
  },
  {
    badge: $t('landing.interSol4Badge'),
    desc: $t('landing.interSol4Desc'),
    icon: Hand,
    id: 'takeover',
    title: $t('landing.interSol4Title'),
  },
]);

const STEALTH_STRIP_CHECKS = [
  {
    categoryKey: 'landing.stealthCatBotd',
    id: 'botd',
    name: 'FingerprintJS BotD',
    score: 'Clean · 23/23',
  },
  {
    categoryKey: 'landing.stealthCatWorker',
    id: 'creepjs',
    name: 'CreepJS',
    score: 'Grade A+',
  },
  {
    categoryKey: 'landing.stealthCatCdp',
    id: 'rebrowser',
    name: 'Rebrowser CDP',
    score: '0 CDP Leaks',
  },
  {
    categoryKey: 'landing.stealthCatLeak',
    id: 'pixelscan',
    name: 'Pixelscan',
    score: 'Consistent',
  },
  {
    categoryKey: 'landing.stealthCatNetwork',
    id: 'browserleaks',
    name: 'BrowserLeaks',
    score: 'Isolated',
  },
  {
    categoryKey: 'landing.stealthCatDriver',
    id: 'sannysoft',
    name: 'Sannysoft',
    score: 'Passed',
  },
] as const;

const currentTarget = computed(() => TARGET_MAP[activeTargetId.value]);

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

function evaluateCubicBezier(target: TargetConfig, t: number): Point {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x:
      uuu * target.p0.x +
      3 * uu * t * target.p1.x +
      3 * u * tt * target.p2.x +
      ttt * target.p3.x,
    y:
      uuu * target.p0.y +
      3 * uu * t * target.p1.y +
      3 * u * tt * target.p2.y +
      ttt * target.p3.y,
  };
}

const bezierSvgPath = computed(() => {
  const { p0, p1, p2, p3 } = currentTarget.value;
  return `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p3.x} ${p3.y}`;
});

const legacySvgPath = computed(() => {
  const { p0, p3 } = currentTarget.value;
  return `M ${p0.x} ${p0.y} L ${p3.x} ${p3.y}`;
});

// Sample dots evenly in time (t) evaluated with easeInOutCubic to show Fitts acceleration
const fittsSampleDots = computed(() => {
  const target = currentTarget.value;
  const total = 15;
  const points: Point[] = [];
  for (let i = 0; i <= total; i += 1) {
    const tEased = easeInOutCubic(i / total);
    points.push(evaluateCubicBezier(target, tEased));
  }
  return points;
});

const cursorPosition = computed<Point>(() => {
  const target = currentTarget.value;
  if (activeMode.value === 'legacy') {
    return animProgress.value < 0.5 ? target.p0 : target.p3;
  }
  const tEased = easeInOutCubic(animProgress.value);
  return evaluateCubicBezier(target, tEased);
});

const targetArrived = computed(
  () => !humanTakeover.value && animProgress.value >= 0.96,
);

const viewportStatusText = computed(() => {
  if (humanTakeover.value) {
    return $t('landing.interStatusTakeover');
  }
  if (activeMode.value === 'legacy') {
    return $t('landing.interStatusLegacy');
  }
  return $t('landing.interStatusOperon');
});

const cdpTraceLine = computed(() => {
  if (humanTakeover.value) {
    return $t('landing.interTraceTakeover');
  }
  if (activeMode.value === 'legacy') {
    return currentTarget.value.legacySelector;
  }
  return `Input.dispatchMouseEvent(mouseMoved -> mousePressed -> mouseReleased) · ${currentTarget.value.visionLabel}`;
});

const cdpFlagsLine = computed(() => {
  if (humanTakeover.value) {
    return $t('landing.interFlagsTakeover');
  }
  if (activeMode.value === 'legacy') {
    return $t('landing.interFlagsLegacy');
  }
  return $t('landing.interFlagsOperon');
});

function stopAnimation() {
  if (typeof window !== 'undefined' && animFrameId !== undefined) {
    window.cancelAnimationFrame(animFrameId);
    animFrameId = undefined;
  }
}

function replayTrajectory() {
  stopAnimation();
  if (typeof window === 'undefined') {
    animProgress.value = 1;
    return;
  }
  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion || activeMode.value === 'legacy') {
    animProgress.value = 1;
    return;
  }

  animProgress.value = 0;
  const durationMs = 900;
  const startTime = window.performance.now();

  const tick = (now: number) => {
    if (humanTakeover.value) {
      stopAnimation();
      return;
    }
    const elapsed = now - startTime;
    const progress = Math.min(1, elapsed / durationMs);
    animProgress.value = progress;
    animFrameId = progress < 1 ? window.requestAnimationFrame(tick) : undefined;
  };

  animFrameId = window.requestAnimationFrame(tick);
}

function selectTarget(targetId: TargetKind) {
  activeTargetId.value = targetId;
  if (targetId === 'iframe') {
    activeSolution.value = 'takeover';
  } else if (targetId === 'canvas') {
    activeSolution.value = 'grounding';
  }
  if (!humanTakeover.value) {
    replayTrajectory();
  }
}

function selectSolution(layer: SolutionLayer) {
  activeSolution.value = layer;
  activeMode.value = 'operon';
  if (layer === 'takeover') {
    humanTakeover.value = true;
    animProgress.value = 0.56;
    stopAnimation();
    return;
  }
  humanTakeover.value = false;
  if (layer === 'grounding') {
    activeTargetId.value = 'canvas';
  } else if (layer === 'cdp') {
    activeTargetId.value = 'dom';
  }
  replayTrajectory();
}

function setMode(mode: EngineMode) {
  activeMode.value = mode;
  humanTakeover.value = false;
  replayTrajectory();
}

function toggleTakeover() {
  humanTakeover.value = !humanTakeover.value;
  if (humanTakeover.value) {
    stopAnimation();
    animProgress.value = 0.56;
    activeSolution.value = 'takeover';
  } else {
    replayTrajectory();
  }
}

onMounted(() => {
  animProgress.value = 1;
});

onBeforeUnmount(() => {
  stopAnimation();
});
</script>

<template>
  <section
    id="interaction"
    data-section="interaction"
    data-testid="interaction-section"
    class="w-full scroll-mt-20 border-b border-border/50 bg-background py-14 sm:py-20"
  >
    <div
      class="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 sm:px-8 lg:px-10"
    >
      <ScrollReveal class="flex flex-col gap-2">
        <Badge variant="outline" class="w-fit">
          <Sparkles data-icon="inline-start" />
          <span>{{ $t('landing.interBadge') }}</span>
        </Badge>
        <h2
          data-testid="interaction-title"
          class="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
        >
          {{ $t('landing.interTitle') }}
        </h2>
        <p class="max-w-2xl text-sm text-muted-foreground">
          {{ $t('landing.interSubtitle') }}
        </p>
      </ScrollReveal>

      <!-- 3 Pain Points of Traditional Automation -->
      <div class="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div
          v-for="(pain, painIdx) in painCards"
          :key="pain.title"
          :data-testid="`interaction-pain-${painIdx + 1}`"
          class="flex flex-col gap-2 rounded-xl border border-border/70 bg-muted/25 p-4"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 text-foreground">
              <component
                :is="pain.icon"
                class="size-4 shrink-0 text-muted-foreground"
              />
              <span class="text-xs font-semibold sm:text-sm">
                {{ pain.title }}
              </span>
            </div>
            <Badge variant="outline" class="shrink-0 font-mono text-[10px]">
              {{ pain.badge }}
            </Badge>
          </div>
          <p class="text-xs leading-relaxed text-muted-foreground">
            {{ pain.desc }}
          </p>
        </div>
      </div>

      <!-- Interactive Hybrid Grounding + Native CDP + Bézier + HITL Stage -->
      <SpotlightCard
        class="gap-0 overflow-hidden py-0"
        glow-color="neutral"
        outer-glow
      >
        <CardContent
          class="grid grid-cols-1 grid-rows-[auto_1fr] p-0 lg:grid-cols-12 lg:grid-rows-none"
        >
          <!-- Left: 4 Core Technical Solutions -->
          <div
            class="flex flex-col justify-between gap-4 border-b border-border/60 p-5 sm:p-6 lg:col-span-5 lg:border-r lg:border-b-0"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <Layers class="size-4 text-primary" />
                <span class="text-sm font-semibold text-foreground">
                  {{ $t('landing.interSolutionsHeading') }}
                </span>
              </div>
              <Badge variant="secondary" class="font-mono text-[10px]">
                {{ $t('landing.interSolutionsTag') }}
              </Badge>
            </div>

            <ItemGroup>
              <template v-for="(sol, idx) in solutionItems" :key="sol.id">
                <ItemSeparator v-if="idx > 0" />
                <Item
                  as="button"
                  type="button"
                  size="sm"
                  :data-testid="`interaction-solution-${sol.id}`"
                  :data-active="activeSolution === sol.id || undefined"
                  class="landing-interactive-row w-full text-left data-active:bg-muted/70"
                  @click="selectSolution(sol.id)"
                >
                  <ItemMedia variant="icon">
                    <component :is="sol.icon" />
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle class="text-xs font-medium">
                      {{ idx + 1 }}. {{ sol.title }}
                    </ItemTitle>
                    <ItemDescription class="text-xs leading-relaxed">
                      {{ sol.desc }}
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions class="hidden sm:flex">
                    <Badge
                      :variant="
                        activeSolution === sol.id ? 'default' : 'outline'
                      "
                      class="font-mono text-[10px]"
                    >
                      {{ sol.badge }}
                    </Badge>
                  </ItemActions>
                </Item>
              </template>
            </ItemGroup>
          </div>

          <!-- Right: Embedded Viewport & Live Ghost Cursor Canvas -->
          <div
            class="flex flex-col justify-between gap-4 bg-muted/15 p-5 sm:p-6 lg:col-span-7"
          >
            <!-- Viewport Header & Mode / Takeover Controls -->
            <div
              class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-card px-3 py-2"
            >
              <div class="flex items-center gap-2">
                <Badge
                  data-testid="interaction-status-badge"
                  :variant="
                    humanTakeover
                      ? 'secondary'
                      : activeMode === 'operon'
                        ? 'default'
                        : 'destructive'
                  "
                  class="font-mono text-[10px]"
                >
                  {{ viewportStatusText }}
                </Badge>
                <span class="font-mono text-[11px] text-muted-foreground">
                  ops-portal.local
                </span>
              </div>

              <div class="flex flex-wrap items-center gap-1.5">
                <div
                  class="flex items-center rounded-md border border-border/70 bg-muted/40 p-0.5"
                >
                  <Button
                    size="sm"
                    data-testid="interaction-mode-operon-btn"
                    :variant="activeMode === 'operon' ? 'secondary' : 'ghost'"
                    class="h-6 px-2 font-mono text-[10px]"
                    @click="setMode('operon')"
                  >
                    {{ $t('landing.interModeOperon') }}
                  </Button>
                  <Button
                    size="sm"
                    data-testid="interaction-mode-legacy-btn"
                    :variant="activeMode === 'legacy' ? 'secondary' : 'ghost'"
                    class="h-6 px-2 font-mono text-[10px]"
                    @click="setMode('legacy')"
                  >
                    {{ $t('landing.interModeLegacy') }}
                  </Button>
                </div>

                <Button
                  size="sm"
                  data-testid="interaction-takeover-btn"
                  :variant="humanTakeover ? 'default' : 'outline'"
                  class="h-7 gap-1 px-2.5 text-[11px]"
                  @click="toggleTakeover"
                >
                  <Play v-if="humanTakeover" class="size-3" />
                  <Pause v-else class="size-3" />
                  <span>
                    {{
                      humanTakeover
                        ? $t('landing.interResumeBtn')
                        : $t('landing.interTakeoverBtn')
                    }}
                  </span>
                </Button>

                <Button
                  size="sm"
                  variant="ghost"
                  data-testid="interaction-replay-btn"
                  class="h-7 px-2 font-mono text-[11px]"
                  :aria-label="$t('landing.interReplayBtn')"
                  @click="replayTrajectory"
                >
                  <RotateCcw class="size-3" />
                  <span>{{ $t('landing.interReplayBtn') }}</span>
                </Button>
              </div>
            </div>

            <!-- Surface Selector Pills -->
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5">
                <Button
                  v-for="target in TARGET_LIST"
                  :key="target.id"
                  size="sm"
                  :data-testid="`interaction-target-${target.id}`"
                  :variant="
                    activeTargetId === target.id ? 'secondary' : 'outline'
                  "
                  class="h-6 gap-1 px-2 font-mono text-[10px]"
                  @click="selectTarget(target.id)"
                >
                  <Crosshair class="size-2.5" />
                  <span>{{ $t(target.tagKey) }}</span>
                </Button>
              </div>
              <span class="font-mono text-[10px] text-muted-foreground">
                {{
                  activeMode === 'operon'
                    ? $t('landing.interPathLegendOperon')
                    : $t('landing.interPathLegendLegacy')
                }}
              </span>
            </div>

            <!-- Fixed-height Simulated Chromium Viewport with Trajectory & Ghost Cursor -->
            <div
              data-testid="interaction-viewport"
              class="relative h-56 w-full overflow-hidden rounded-lg border border-border/80 bg-card"
            >
              <!-- Subtle App Wireframe + <canvas> Chart + Unlabeled Icon Area -->
              <svg
                viewBox="0 0 380 210"
                class="h-full w-full select-none"
                role="img"
                :aria-label="$t('landing.interViewportAria')"
              >
                <!-- Left Panel Mock (Nav / Metrics) -->
                <rect
                  x="16"
                  y="16"
                  width="112"
                  height="178"
                  rx="8"
                  class="fill-muted/35 stroke-border"
                  stroke-width="1"
                />
                <rect
                  x="26"
                  y="30"
                  width="70"
                  height="8"
                  rx="4"
                  class="fill-foreground/20"
                />
                <rect
                  x="26"
                  y="48"
                  width="90"
                  height="6"
                  rx="3"
                  class="fill-muted-foreground/20"
                />
                <rect
                  x="26"
                  y="62"
                  width="76"
                  height="6"
                  rx="3"
                  class="fill-muted-foreground/20"
                />

                <!-- Target 1: DOM / AXTree Button (top right) -->
                <rect
                  x="252"
                  y="36"
                  width="96"
                  height="32"
                  rx="6"
                  class="fill-muted/45 stroke-border"
                  :stroke-width="
                    activeTargetId === 'dom' && targetArrived ? 2 : 1
                  "
                />
                <text
                  x="300"
                  y="56"
                  text-anchor="middle"
                  class="fill-foreground font-mono text-[9px] font-medium"
                >
                  Export CSV
                </text>

                <!-- Target 2: <canvas> Interactive Bar/Line Zone (middle right) -->
                <rect
                  x="140"
                  y="78"
                  width="224"
                  height="52"
                  rx="6"
                  class="fill-muted/25 stroke-border"
                  stroke-width="1"
                />
                <text
                  x="150"
                  y="93"
                  class="fill-muted-foreground font-mono text-[8px]"
                >
                  &lt;canvas&gt; metric
                </text>
                <polyline
                  points="154,120 190,114 230,118 268,96 300,104 342,92"
                  fill="none"
                  class="stroke-foreground/45"
                  stroke-width="1.5"
                />
                <rect
                  x="254"
                  y="82"
                  width="76"
                  height="36"
                  rx="5"
                  class="fill-primary/10 stroke-foreground/60"
                  stroke-dasharray="3 2"
                  :stroke-width="activeTargetId === 'canvas' ? 1.5 : 0.75"
                />
                <circle cx="292" cy="100" r="4" class="fill-foreground" />

                <!-- Target 3: Cross-origin Iframe / OTP Icon Zone (bottom right) -->
                <rect
                  x="140"
                  y="138"
                  width="224"
                  height="56"
                  rx="6"
                  class="fill-muted/25 stroke-border"
                  stroke-width="1"
                />
                <text
                  x="150"
                  y="154"
                  class="fill-muted-foreground font-mono text-[8px]"
                >
                  &lt;iframe cross-origin&gt;
                </text>
                <rect
                  x="248"
                  y="142"
                  width="88"
                  height="26"
                  rx="5"
                  class="fill-muted/50 stroke-border"
                  :stroke-width="activeTargetId === 'iframe' ? 1.5 : 1"
                />
                <text
                  x="292"
                  y="159"
                  text-anchor="middle"
                  class="fill-foreground font-mono text-[9px]"
                >
                  Verify OTP
                </text>

                <!-- Active Grounding Bounding Box Highlight -->
                <rect
                  :x="currentTarget.boxX - 3"
                  :y="currentTarget.boxY - 3"
                  :width="currentTarget.boxWidth + 6"
                  :height="currentTarget.boxHeight + 6"
                  rx="8"
                  fill="none"
                  :class="
                    activeMode === 'operon'
                      ? 'stroke-foreground'
                      : 'stroke-destructive'
                  "
                  stroke-width="1.5"
                  stroke-dasharray="4 3"
                />

                <!-- Trajectory Path -->
                <path
                  v-if="activeMode === 'operon'"
                  :d="bezierSvgPath"
                  fill="none"
                  class="stroke-foreground/55"
                  stroke-width="1.75"
                  stroke-dasharray="4 3"
                />
                <path
                  v-else
                  :d="legacySvgPath"
                  fill="none"
                  class="stroke-destructive/80"
                  stroke-width="1.5"
                  stroke-dasharray="2 3"
                />

                <!-- Fitts's Law Easing Sample Dots (Operon Mode) -->
                <template v-if="activeMode === 'operon'">
                  <circle
                    v-for="(dot, dIdx) in fittsSampleDots"
                    :key="dIdx"
                    :cx="dot.x"
                    :cy="dot.y"
                    r="2"
                    class="fill-foreground/65"
                  />
                </template>

                <!-- Hover Arrival Ring when Ghost Cursor lands on target -->
                <circle
                  v-if="activeMode === 'operon' && targetArrived"
                  :cx="currentTarget.p3.x"
                  :cy="currentTarget.p3.y"
                  r="12"
                  fill="none"
                  class="stroke-foreground/45"
                  stroke-width="1.5"
                />

                <!-- Ghost Cursor Overlay (hidden in Legacy headless mode) -->
                <g
                  v-if="activeMode === 'operon'"
                  :transform="`translate(${cursorPosition.x}, ${cursorPosition.y})`"
                >
                  <circle
                    cx="0"
                    cy="0"
                    r="9"
                    class="fill-foreground/10 stroke-foreground/40"
                    stroke-width="1"
                  />
                  <path
                    d="M0 0 L0 13 L3.6 9.6 L6.4 14.5 L8.2 13.5 L5.4 8.6 L10 8.6 Z"
                    class="fill-foreground stroke-background"
                    stroke-width="1"
                  />
                </g>
              </svg>

              <!-- Human-in-the-Loop Takeover Overlay Banner -->
              <div
                v-if="humanTakeover"
                data-testid="interaction-takeover-banner"
                class="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 rounded-md border border-border bg-background/95 px-3 py-2 backdrop-blur-xs"
              >
                <div class="flex items-center gap-2">
                  <Hand class="size-3.5 shrink-0 text-foreground" />
                  <span class="text-[11px] font-medium text-foreground">
                    {{ $t('landing.interTakeoverBanner') }}
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="default"
                  data-testid="interaction-takeover-resume-btn"
                  class="h-6 px-2.5 text-[10px]"
                  @click="toggleTakeover"
                >
                  {{ $t('landing.interResumeBtn') }}
                </Button>
              </div>
            </div>

            <!-- Live CDP Event / Integrity Readout -->
            <div
              data-testid="interaction-cdp-trace"
              class="flex flex-col gap-1 rounded-lg border border-border/70 bg-card px-3 py-2.5 font-mono text-[11px]"
            >
              <div class="truncate text-foreground">
                {{ cdpTraceLine }}
              </div>
              <div class="truncate text-muted-foreground">
                {{ cdpFlagsLine }}
              </div>
            </div>
          </div>
        </CardContent>
      </SpotlightCard>

      <!-- Compact Verified Anti-Detect Checkers Strip -->
      <div
        data-testid="interaction-stealth-strip"
        class="flex flex-col gap-3 rounded-xl border border-border/70 bg-muted/20 p-4"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div
            class="flex items-center gap-2 text-xs font-medium text-foreground"
          >
            <ShieldCheck class="size-4 text-primary" />
            <span>{{ $t('landing.stealthTitle') }}</span>
          </div>
          <div
            class="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted-foreground"
          >
            <span class="flex items-center gap-1.5 text-foreground">
              <Terminal class="size-3.5 text-primary" />
              <span>$ opn browser stealth work-01</span>
            </span>
            <Badge variant="outline" class="font-mono text-[10px]">
              {{ $t('landing.stealthOfflineBadge') }}
            </Badge>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <div
            v-for="item in STEALTH_STRIP_CHECKS"
            :key="item.id"
            :data-testid="`stealth-strip-${item.id}`"
            class="flex flex-col justify-between gap-1.5 rounded-lg border border-border/70 bg-card p-2.5"
          >
            <div class="flex items-center justify-between gap-1">
              <span class="truncate text-xs font-medium text-foreground">
                {{ item.name }}
              </span>
              <CheckCircle2 class="size-3.5 shrink-0 text-primary" />
            </div>
            <div
              class="flex items-center justify-between gap-1 font-mono text-[10px]"
            >
              <span class="truncate text-muted-foreground">
                {{ $t(item.categoryKey) }}
              </span>
              <span class="shrink-0 font-medium text-foreground">
                {{ item.score }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
