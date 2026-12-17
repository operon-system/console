<script setup lang="ts">
import type { Point } from '#/utils/bezier';

import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

import { Badge, Button, CardContent, Separator } from '@operon-core/shadcn-ui';

import {
  CheckCircle2,
  Crosshair,
  Hand,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from '@lucide/vue';

import ScrollReveal from '#/components/ScrollReveal.vue';
import SpotlightCard from '#/components/SpotlightCard.vue';
import { $t } from '#/locales';
import { easeInOutCubic, evaluateCubicBezier } from '#/utils/bezier';

defineOptions({ name: 'HybridInteractionSection' });

type EngineMode = 'legacy' | 'operon';
type SuiteId =
  | 'botd'
  | 'browserleaks'
  | 'creepjs'
  | 'pixelscan'
  | 'rebrowser'
  | 'sannysoft';
type TargetKind = 'canvas' | 'dom' | 'iframe';

interface CheckSuite {
  categoryKey: string;
  id: SuiteId;
  name: string;
  probes: Array<{
    operonValue: string;
    signal: string;
    standardValue: string;
  }>;
  score: string;
  summaryKey: string;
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

const DEFAULT_SUITE: CheckSuite = {
  categoryKey: 'landing.stealthCatBotd',
  id: 'botd',
  name: 'FingerprintJS BotD',
  probes: [
    {
      operonValue: 'clean (0 signals)',
      signal: 'BotD Engine (23 checks)',
      standardValue: 'automation detected',
    },
    {
      operonValue: 'false (native getter)',
      signal: 'navigator.webdriver',
      standardValue: 'true (flagged)',
    },
    {
      operonValue: 'consistent native UA',
      signal: 'Headless / UA tokens',
      standardValue: 'HeadlessChrome leak',
    },
  ],
  score: 'Clean · 23/23',
  summaryKey: 'landing.stealthSuiteBotdDesc',
};

const CHECK_SUITES: CheckSuite[] = [
  DEFAULT_SUITE,
  {
    categoryKey: 'landing.stealthCatWorker',
    id: 'creepjs',
    name: 'CreepJS',
    probes: [
      {
        operonValue: 'match main thread',
        signal: 'Worker & Font Hash',
        standardValue: 'thread mismatch',
      },
      {
        operonValue: 'native GPU renderer',
        signal: 'WebGL Vendor / Renderer',
        standardValue: 'SwiftShader flagged',
      },
      {
        operonValue: 'consistent per profile',
        signal: 'ClientRects & Audio',
        standardValue: 'host shared hash',
      },
    ],
    score: 'Grade A+',
    summaryKey: 'landing.stealthSuiteCreepDesc',
  },
  {
    categoryKey: 'landing.stealthCatCdp',
    id: 'rebrowser',
    name: 'Rebrowser CDP',
    probes: [
      {
        operonValue: 'zero stack leak',
        signal: 'Runtime.enable Stack',
        standardValue: 'Error().stack leaked',
      },
      {
        operonValue: 'intact native proto',
        signal: 'Function.toString Probe',
        standardValue: 'patched prototype',
      },
      {
        operonValue: 'isolated context',
        signal: 'Execution World Leak',
        standardValue: 'global hook visible',
      },
    ],
    score: '0 CDP Leaks',
    summaryKey: 'landing.stealthSuiteRebrowserDesc',
  },
  {
    categoryKey: 'landing.stealthCatLeak',
    id: 'pixelscan',
    name: 'Pixelscan',
    probes: [
      {
        operonValue: 'aligned OS & Hints',
        signal: 'User-Agent vs Sec-CH',
        standardValue: 'platform mismatch',
      },
      {
        operonValue: 'matched proxy geo',
        signal: 'Timezone & Intl Locale',
        standardValue: 'host TZ exposed',
      },
      {
        operonValue: 'steady per folder',
        signal: 'Canvas Seed Stability',
        standardValue: 'no isolation',
      },
    ],
    score: 'Consistent',
    summaryKey: 'landing.stealthSuitePixelDesc',
  },
  {
    categoryKey: 'landing.stealthCatNetwork',
    id: 'browserleaks',
    name: 'BrowserLeaks',
    probes: [
      {
        operonValue: 'verified proxy route',
        signal: 'WebRTC & IP Check',
        standardValue: 'local IP leaked',
      },
      {
        operonValue: 'unique per workspace',
        signal: 'Canvas & Audio Fingerprint',
        standardValue: 'identical across tabs',
      },
      {
        operonValue: 'matched hardware seed',
        signal: 'Hardware Concurrency',
        standardValue: 'raw host specs',
      },
    ],
    score: 'Isolated',
    summaryKey: 'landing.stealthSuiteLeaksDesc',
  },
  {
    categoryKey: 'landing.stealthCatDriver',
    id: 'sannysoft',
    name: 'Sannysoft',
    probes: [
      {
        operonValue: 'passed (undefined)',
        signal: 'WebDriver & cdc_ Tokens',
        standardValue: 'failed (detected)',
      },
      {
        operonValue: 'native plugin array',
        signal: 'Plugins & MimeTypes',
        standardValue: 'empty headless list',
      },
      {
        operonValue: 'standard outer dims',
        signal: 'Window Outer / Inner Size',
        standardValue: '0x0 headless frame',
      },
    ],
    score: 'Passed',
    summaryKey: 'landing.stealthSuiteSannyDesc',
  },
];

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
    visionLabel: 'isTrusted: true · (292, 100)',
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
    visionLabel: 'isTrusted: true · (300, 52)',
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
    visionLabel: 'isTrusted: true · OTP Gate (292, 154)',
  },
};

const TARGET_LIST: TargetConfig[] = [
  TARGET_MAP.canvas,
  TARGET_MAP.dom,
  TARGET_MAP.iframe,
];

const selectedSuiteId = ref<SuiteId>(DEFAULT_SUITE.id);
const activeMode = ref<EngineMode>('operon');
const activeTargetId = ref<TargetKind>('canvas');
const humanTakeover = ref(false);
const animProgress = ref(1);

let animFrameId: number | undefined;
let autoTargetTimer: ReturnType<typeof setInterval> | undefined;
let resumeTargetTimer: ReturnType<typeof setTimeout> | undefined;

const activeSuite = computed(
  () =>
    CHECK_SUITES.find((suite) => suite.id === selectedSuiteId.value) ??
    DEFAULT_SUITE,
);

const currentTarget = computed(() => TARGET_MAP[activeTargetId.value]);

const bezierSvgPath = computed(() => {
  const { p0, p1, p2, p3 } = currentTarget.value;
  return `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p3.x} ${p3.y}`;
});

const legacySvgPath = computed(() => {
  const { p0, p3 } = currentTarget.value;
  return `M ${p0.x} ${p0.y} L ${p3.x} ${p3.y}`;
});

const fittsSampleDots = computed(() => {
  const { p0, p1, p2, p3 } = currentTarget.value;
  const total = 15;
  const points: Point[] = [];
  for (let i = 0; i <= total; i += 1) {
    const tEased = easeInOutCubic(i / total);
    points.push(evaluateCubicBezier(p0, p1, p2, p3, tEased));
  }
  return points;
});

const cursorPosition = computed<Point>(() => {
  const { p0, p1, p2, p3 } = currentTarget.value;
  if (activeMode.value === 'legacy') {
    return animProgress.value < 0.5 ? p0 : p3;
  }
  const tEased = easeInOutCubic(animProgress.value);
  return evaluateCubicBezier(p0, p1, p2, p3, tEased);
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

const viewportReadoutLine = computed(() => {
  if (humanTakeover.value) {
    return $t('landing.interFlagsTakeover');
  }
  if (activeMode.value === 'legacy') {
    return `${currentTarget.value.legacySelector} · ${$t('landing.interFlagsLegacy')}`;
  }
  return `${currentTarget.value.visionLabel} · ${$t('landing.interFlagsOperon')}`;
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

function clearAutoTargetTimers() {
  if (autoTargetTimer) {
    clearInterval(autoTargetTimer);
    autoTargetTimer = undefined;
  }
  if (resumeTargetTimer) {
    clearTimeout(resumeTargetTimer);
    resumeTargetTimer = undefined;
  }
}

function advanceTargetCycle() {
  if (humanTakeover.value) return;
  const idx = TARGET_LIST.findIndex(
    (target) => target.id === activeTargetId.value,
  );
  const nextTarget = TARGET_LIST[(idx + 1) % TARGET_LIST.length];
  if (nextTarget) {
    activeTargetId.value = nextTarget.id;
    replayTrajectory();
  }
}

function startTargetCycle() {
  if (typeof window === 'undefined') return;
  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) return;
  clearAutoTargetTimers();
  autoTargetTimer = setInterval(advanceTargetCycle, 2600);
}

function scheduleTargetResume() {
  clearAutoTargetTimers();
  if (typeof window !== 'undefined' && !humanTakeover.value) {
    resumeTargetTimer = setTimeout(startTargetCycle, 7000);
  }
}

function selectTarget(targetId: TargetKind) {
  activeTargetId.value = targetId;
  scheduleTargetResume();
  if (!humanTakeover.value) {
    replayTrajectory();
  }
}

function setMode(mode: EngineMode) {
  activeMode.value = mode;
  humanTakeover.value = false;
  replayTrajectory();
  scheduleTargetResume();
}

function toggleTakeover() {
  humanTakeover.value = !humanTakeover.value;
  if (humanTakeover.value) {
    clearAutoTargetTimers();
    stopAnimation();
    animProgress.value = 0.56;
  } else {
    replayTrajectory();
    scheduleTargetResume();
  }
}

onMounted(() => {
  replayTrajectory();
  startTargetCycle();
});

onBeforeUnmount(() => {
  clearAutoTargetTimers();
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
      class="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 sm:px-8 lg:px-10"
    >
      <ScrollReveal class="flex flex-col gap-2">
        <Badge variant="outline" class="w-fit">
          <ShieldCheck data-icon="inline-start" />
          <span>{{ $t('landing.stealthBadge') }}</span>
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

      <SpotlightCard
        class="gap-0 overflow-hidden py-0"
        glow-color="neutral"
        outer-glow
      >
        <CardContent
          class="grid grid-cols-1 grid-rows-[auto_1fr] p-0 lg:grid-cols-12 lg:grid-rows-none"
        >
          <!-- Left: Verified Anti-Bot Check Suites & Passed Signals -->
          <div
            data-testid="stealth-matrix-card"
            class="flex min-w-0 flex-col justify-between gap-4 border-b border-border/60 p-5 sm:p-6 lg:col-span-6 lg:border-r lg:border-b-0"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <ShieldCheck class="size-4 text-primary" />
                <span
                  data-testid="stealth-matrix-title"
                  class="text-sm font-semibold text-foreground"
                >
                  {{ activeSuite.name }}
                </span>
              </div>
              <Badge
                data-testid="stealth-matrix-score"
                variant="secondary"
                class="font-mono text-xs"
              >
                {{ activeSuite.score }}
              </Badge>
            </div>

            <!-- 6 Checker Suite Selector Grid -->
            <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <button
                v-for="suite in CHECK_SUITES"
                :key="suite.id"
                type="button"
                :data-testid="`stealth-suite-${suite.id}`"
                :data-active="activeSuite.id === suite.id || undefined"
                class="flex min-w-0 cursor-pointer flex-col justify-between gap-1 rounded-lg border border-border/70 bg-card p-2.5 text-left transition-colors hover:border-foreground/30 data-active:border-primary data-active:bg-muted/40"
                @click="selectedSuiteId = suite.id"
              >
                <div class="flex items-center justify-between gap-1">
                  <span class="truncate text-xs font-medium text-foreground">
                    {{ suite.name }}
                  </span>
                  <CheckCircle2 class="size-3 shrink-0 text-primary" />
                </div>
                <span
                  class="truncate font-mono text-[10px] text-muted-foreground"
                >
                  {{ suite.score }}
                </span>
              </button>
            </div>

            <!-- Passed Signals Table for Selected Checker -->
            <div class="flex flex-col gap-2">
              <p class="text-xs leading-relaxed text-muted-foreground">
                {{ $t(activeSuite.summaryKey) }}
              </p>

              <div
                class="hidden gap-2 px-2 pt-1 font-mono text-[10px] text-muted-foreground uppercase sm:grid sm:grid-cols-12"
              >
                <span class="col-span-4">
                  {{ $t('landing.stealthColSignal') }}
                </span>
                <span class="col-span-4">
                  {{ $t('landing.stealthColStandard') }}
                </span>
                <span class="col-span-4">
                  {{ $t('landing.stealthColOperon') }}
                </span>
              </div>

              <Separator />

              <div
                v-for="(probe, probeIdx) in activeSuite.probes"
                :key="probe.signal"
                :data-testid="`stealth-probe-${probeIdx + 1}`"
                class="flex flex-col gap-1.5 rounded-lg border border-border/60 bg-muted/25 px-3 py-2.5 text-xs sm:grid sm:grid-cols-12 sm:items-center sm:gap-2 sm:px-2.5 sm:py-2"
              >
                <span
                  class="font-medium text-foreground sm:col-span-4 sm:truncate"
                >
                  {{ probe.signal }}
                </span>
                <div
                  class="flex flex-wrap items-center justify-between gap-2 sm:contents"
                >
                  <span
                    class="flex min-w-0 items-center gap-1 font-mono text-[11px] text-muted-foreground sm:col-span-4"
                  >
                    <ShieldAlert class="size-3 shrink-0" />
                    <span class="sm:truncate">{{ probe.standardValue }}</span>
                  </span>
                  <span
                    class="flex min-w-0 items-center gap-1 font-mono text-[11px] font-medium text-foreground sm:col-span-4"
                  >
                    <CheckCircle2 class="size-3 shrink-0 text-primary" />
                    <span class="sm:truncate">{{ probe.operonValue }}</span>
                  </span>
                </div>
              </div>
            </div>

            <div
              class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/35 px-3 py-2 font-mono text-[11px] text-muted-foreground"
            >
              <span class="flex items-center gap-1.5 text-foreground">
                <Terminal class="size-3.5 text-primary" />
                <span>$ opn browser stealth work-01</span>
              </span>
              <span>{{ $t('landing.stealthOfflineBadge') }}</span>
            </div>
          </div>

          <!-- Right: Interactive Human Mouse & Live Takeover Viewport -->
          <div
            class="flex min-w-0 flex-col justify-between gap-4 bg-muted/15 p-5 sm:p-6 lg:col-span-6"
          >
            <div
              class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-card px-3 py-2"
            >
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
                </Button>
              </div>
            </div>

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

            <div
              data-testid="interaction-viewport"
              class="relative h-56 w-full overflow-hidden rounded-lg border border-border/80 bg-card"
            >
              <svg
                viewBox="0 0 380 210"
                class="h-full w-full select-none"
                role="img"
                :aria-label="$t('landing.interViewportAria')"
              >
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

                <path
                  v-if="activeMode === 'operon'"
                  :d="bezierSvgPath"
                  fill="none"
                  class="stroke-emerald-500/70 dark:stroke-emerald-400/75"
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

                <template v-if="activeMode === 'operon'">
                  <circle
                    v-for="(dot, dIdx) in fittsSampleDots"
                    :key="dIdx"
                    :cx="dot.x"
                    :cy="dot.y"
                    r="2"
                    class="fill-emerald-500/85 dark:fill-emerald-400/90"
                  />
                </template>

                <circle
                  v-if="activeMode === 'operon' && targetArrived"
                  :cx="currentTarget.p3.x"
                  :cy="currentTarget.p3.y"
                  r="12"
                  fill="none"
                  class="stroke-foreground/45"
                  stroke-width="1.5"
                />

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

            <div
              data-testid="interaction-cdp-trace"
              class="truncate rounded-lg border border-border/70 bg-card px-3 py-2 font-mono text-[11px] text-foreground"
            >
              {{ viewportReadoutLine }}
            </div>
          </div>
        </CardContent>
      </SpotlightCard>
    </div>
  </section>
</template>
