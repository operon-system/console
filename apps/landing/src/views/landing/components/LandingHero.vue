<script setup lang="ts">
import type { CopyStatus } from './QuickstartTerminal.vue';

import type { ParticleAgentState } from '#/components/ParticleAgent.vue';
import type { Point } from '#/utils/bezier';

import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

import { usePreferences } from '@operon/preferences';

import { Badge, Button } from '@operon-core/shadcn-ui';

import { AlertCircle, Check, Copy, Download, Zap } from '@lucide/vue';

import ParticleAgent from '#/components/ParticleAgent.vue';
import SpotlightBeam from '#/components/SpotlightBeam.vue';
import { $t } from '#/locales';
import { easeInOutCubic, evaluateCubicBezier } from '#/utils/bezier';

defineOptions({ name: 'LandingHero' });

const props = defineProps<{
  copyStatus: CopyStatus;
  desktopCtaLabel: string;
  heroCopyLabel: string;
}>();

const emit = defineEmits<{
  copyInstall: [];
  openReleases: [];
}>();

const { isDark } = usePreferences();

const activeAgentState = ref<ParticleAgentState>('idle');

const agentStates = computed<
  Array<{
    activePillClass: string;
    badgeClass: string;
    dotClass: string;
    id: ParticleAgentState;
    label: string;
  }>
>(() => [
  {
    activePillClass: 'bg-foreground font-medium text-background',
    badgeClass: 'border-border/70 bg-background/80 text-muted-foreground',
    dotClass: 'bg-foreground/60',
    id: 'idle',
    label: $t('landing.heroAgentStateIdle'),
  },
  {
    activePillClass:
      'bg-emerald-500/15 font-medium text-emerald-600 ring-1 ring-emerald-500/35 dark:text-emerald-400',
    badgeClass:
      'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    dotClass: 'bg-emerald-500 animate-pulse',
    id: 'running',
    label: $t('landing.heroAgentStateRunning'),
  },
  {
    activePillClass: 'bg-foreground font-medium text-background',
    badgeClass: 'border-border/70 bg-background/80 text-foreground',
    dotClass: 'bg-primary animate-pulse',
    id: 'thinking',
    label: $t('landing.heroAgentStateThinking'),
  },
  {
    activePillClass:
      'bg-amber-500/15 font-medium text-amber-600 ring-1 ring-amber-500/35 dark:text-amber-400',
    badgeClass:
      'border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-400',
    dotClass: 'bg-amber-500 animate-pulse',
    id: 'warning',
    label: $t('landing.heroAgentStateWarning'),
  },
  {
    activePillClass:
      'bg-red-500/15 font-medium text-red-600 ring-1 ring-red-500/35 dark:text-red-400',
    badgeClass:
      'border-red-500/35 bg-red-500/10 text-red-600 dark:text-red-400',
    dotClass: 'bg-red-500 animate-pulse',
    id: 'error',
    label: $t('landing.heroAgentStateError'),
  },
]);

const activeStateMeta = computed(
  () =>
    agentStates.value.find((item) => item.id === activeAgentState.value) ??
    agentStates.value[0],
);

const viewportRef = ref<HTMLDivElement | null>(null);
const simCursor = ref({
  clicking: false,
  visible: false,
  x: 160,
  y: 150,
});
const simPath = ref({
  d: '',
  fading: false,
});

const pendingTimeouts: Array<ReturnType<typeof setTimeout>> = [];
let autoLoopTimer: ReturnType<typeof setInterval> | undefined;
let simCursorRaf: number | undefined;

function cancelCursorAnimation() {
  if (typeof window !== 'undefined' && simCursorRaf !== undefined) {
    window.cancelAnimationFrame(simCursorRaf);
    simCursorRaf = undefined;
  }
}

function clearAutoLoopTimers() {
  cancelCursorAnimation();
  if (autoLoopTimer) {
    clearInterval(autoLoopTimer);
    autoLoopTimer = undefined;
  }
  while (pendingTimeouts.length > 0) {
    const id = pendingTimeouts.pop();
    if (id !== undefined) clearTimeout(id);
  }
  simCursor.value.clicking = false;
}

function scheduleTimeout(fn: () => void, delayMs: number) {
  const id = setTimeout(fn, delayMs);
  pendingTimeouts.push(id);
}

function clickStateWithSimulatedCursor(nextId: ParticleAgentState) {
  const viewport = viewportRef.value;
  const btn = viewport?.querySelector<HTMLButtonElement>(
    `[data-testid="hero-agent-state-${nextId}"]`,
  );
  if (!viewport || !btn) {
    activeAgentState.value = nextId;
    return;
  }

  const vRect = viewport.getBoundingClientRect();
  const bRect = btn.getBoundingClientRect();
  if (vRect.width <= 0 || bRect.width <= 0) {
    activeAgentState.value = nextId;
    return;
  }

  if (!simCursor.value.visible) {
    simCursor.value.x = vRect.width * 0.54;
    simCursor.value.y = vRect.height * 0.42;
    simCursor.value.visible = true;
  }

  const p0: Point = { x: simCursor.value.x, y: simCursor.value.y };
  const p3: Point = {
    x: bRect.left - vRect.left + bRect.width * 0.55,
    y: bRect.top - vRect.top + bRect.height * 0.56,
  };
  const dx = p3.x - p0.x;
  const dy = p3.y - p0.y;
  const arcLift = Math.max(36, Math.abs(dx) * 0.28 + 24);
  const p1: Point = {
    x: p0.x + dx * 0.35 + (dx >= 0 ? -12 : 12),
    y: Math.min(p0.y, p3.y) - arcLift * 0.85 + dy * 0.15,
  };
  const p2: Point = {
    x: p0.x + dx * 0.78,
    y: p3.y - arcLift * 0.65,
  };

  simPath.value = {
    d: `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p3.x} ${p3.y}`,
    fading: false,
  };

  cancelCursorAnimation();
  const durationMs = 560;
  const startTime = window.performance.now();

  const step = (now: number) => {
    const progress = Math.min(1, (now - startTime) / durationMs);
    const point = evaluateCubicBezier(p0, p1, p2, p3, easeInOutCubic(progress));
    simCursor.value.x = point.x;
    simCursor.value.y = point.y;

    if (progress < 1) {
      simCursorRaf = window.requestAnimationFrame(step);
      return;
    }

    simCursorRaf = undefined;
    simCursor.value.clicking = true;
    activeAgentState.value = nextId;
    scheduleTimeout(() => {
      simCursor.value.clicking = false;
      simPath.value.fading = true;
    }, 240);
  };

  simCursorRaf = window.requestAnimationFrame(step);
}

function advanceAgentState() {
  const list = agentStates.value;
  const idx = list.findIndex((item) => item.id === activeAgentState.value);
  const nextItem = list[(idx + 1) % list.length];
  if (nextItem) {
    clickStateWithSimulatedCursor(nextItem.id);
  }
}

function startAutoLoop(immediateDelayMs = 1100) {
  if (typeof window === 'undefined') return;
  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) return;
  clearAutoLoopTimers();
  scheduleTimeout(() => {
    advanceAgentState();
    autoLoopTimer = setInterval(advanceAgentState, 2900);
  }, immediateDelayMs);
}

function selectAgentState(id: ParticleAgentState) {
  simCursor.value.visible = false;
  simPath.value.d = '';
  activeAgentState.value = id;
  clearAutoLoopTimers();
  if (typeof window !== 'undefined') {
    scheduleTimeout(() => startAutoLoop(0), 8000);
  }
}

onMounted(() => startAutoLoop(1100));
onBeforeUnmount(clearAutoLoopTimers);
</script>

<template>
  <section
    id="hero"
    data-section="hero"
    data-testid="hero-section"
    class="relative flex w-full flex-col items-center overflow-x-clip border-b border-border/50 bg-[radial-gradient(ellipse_75%_55%_at_50%_-5%,hsl(var(--primary)/0.12),transparent_70%)] px-4 py-12 sm:px-8 sm:py-16 lg:px-10 lg:py-20"
  >
    <div
      aria-hidden="true"
      class="landing-hero-grid pointer-events-none absolute inset-0 opacity-75"
    ></div>

    <SpotlightBeam class="-top-28 left-1/2 md:-top-20" />

    <div
      class="relative z-10 mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12"
    >
      <div
        class="flex flex-col items-center gap-5 text-center lg:col-span-7 lg:items-start lg:text-left"
      >
        <Badge
          variant="outline"
          data-testid="hero-badge"
          class="gap-1.5 bg-background/80 backdrop-blur-sm"
        >
          <Zap class="size-3.5 text-primary" />
          <span>{{ $t('landing.heroBadge') }}</span>
        </Badge>

        <h1
          data-testid="hero-title"
          class="bg-gradient-to-b from-foreground to-foreground/70 bg-clip-text text-3xl font-semibold tracking-tight text-transparent sm:text-5xl sm:leading-[1.1]"
        >
          {{ $t('landing.heroTitle') }}
        </h1>

        <p
          data-testid="hero-subtitle"
          class="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base"
        >
          {{ $t('landing.heroSubtitle') }}
        </p>

        <div
          class="flex flex-wrap items-center justify-center gap-3 pt-1 lg:justify-start"
        >
          <Button
            size="lg"
            data-testid="hero-copy-install-btn"
            @click="emit('copyInstall')"
          >
            <Check
              v-if="props.copyStatus === 'copied'"
              data-icon="inline-start"
            />
            <AlertCircle
              v-else-if="props.copyStatus === 'failed'"
              data-icon="inline-start"
            />
            <Copy v-else data-icon="inline-start" />
            <span>{{ props.heroCopyLabel }}</span>
          </Button>

          <Button
            size="lg"
            variant="outline"
            data-testid="hero-download-btn"
            @click="emit('openReleases')"
          >
            <Download data-icon="inline-start" />
            <span>{{ props.desktopCtaLabel }}</span>
          </Button>
        </div>

        <div
          data-testid="hero-pillars"
          class="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs text-muted-foreground lg:justify-start"
        >
          <Badge variant="secondary" class="font-normal">
            {{ $t('landing.heroPillar1') }}
          </Badge>
          <Badge variant="secondary" class="font-normal">
            {{ $t('landing.heroPillar2') }}
          </Badge>
          <Badge variant="secondary" class="font-normal">
            {{ $t('landing.heroPillar3') }}
          </Badge>
        </div>
      </div>

      <!-- Browser Web UI Card with Interactive Particle Agent Inside -->
      <div class="w-full lg:col-span-5">
        <div
          data-testid="hero-agent-browser-frame"
          class="relative flex h-[380px] w-full flex-col overflow-hidden rounded-2xl border border-border/70 bg-card/90 shadow-xl backdrop-blur-md sm:h-[440px]"
        >
          <div
            class="flex items-center justify-between gap-2 border-b border-border/60 bg-muted/40 px-2.5 py-1.5"
          >
            <div class="flex items-center gap-1" aria-hidden="true">
              <span class="size-2 rounded-full bg-red-500/75"></span>
              <span class="size-2 rounded-full bg-amber-500/75"></span>
              <span class="size-2 rounded-full bg-emerald-500/75"></span>
            </div>

            <div
              class="flex max-w-[165px] flex-1 items-center justify-center truncate rounded border border-border/50 bg-background/75 px-2 py-0.5 font-mono text-[9.5px] leading-none text-muted-foreground sm:max-w-[200px]"
            >
              operon://agent/profile-01
            </div>

            <span
              data-testid="hero-agent-state-label"
              aria-live="polite"
              class="inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9.5px] leading-none font-medium transition-colors"
              :class="activeStateMeta?.badgeClass"
            >
              <span
                class="size-1.5 rounded-full"
                :class="activeStateMeta?.dotClass"
              ></span>
              <span>{{ activeStateMeta?.label }}</span>
            </span>
          </div>

          <div
            ref="viewportRef"
            class="relative flex flex-1 flex-col justify-end overflow-hidden p-3"
          >
            <ParticleAgent
              :dark="isDark"
              :state="activeAgentState"
              class="absolute inset-0 h-full w-full"
            />

            <svg
              v-if="simCursor.visible && simPath.d"
              aria-hidden="true"
              data-testid="hero-sim-path"
              class="pointer-events-none absolute inset-0 z-15 h-full w-full"
            >
              <path
                :d="simPath.d"
                fill="none"
                class="stroke-emerald-500/75 transition-opacity duration-300 dark:stroke-emerald-400/80"
                :class="simPath.fading ? 'opacity-20' : 'opacity-90'"
                stroke-width="1.5"
                stroke-dasharray="4 3"
              />
            </svg>

            <div
              v-show="simCursor.visible"
              aria-hidden="true"
              data-testid="hero-sim-cursor"
              class="pointer-events-none absolute top-0 left-0 z-20"
              :style="{
                transform: `translate3d(${simCursor.x}px, ${simCursor.y}px, 0) scale(${simCursor.clicking ? 0.86 : 1})`,
              }"
            >
              <span
                v-if="simCursor.clicking"
                class="absolute -top-2 -left-2 size-5 animate-ping rounded-full bg-emerald-400/45"
              ></span>
              <svg
                viewBox="0 0 24 24"
                class="size-4 drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]"
                fill="none"
              >
                <path
                  d="M5 3l14 8.5-6.2 1.8L10.3 19 5 3z"
                  class="fill-white stroke-zinc-900"
                  stroke-width="1.6"
                  stroke-linejoin="round"
                />
              </svg>
            </div>

            <div
              role="radiogroup"
              :aria-label="$t('landing.heroBadge')"
              class="relative z-10 mx-auto flex max-w-full flex-wrap justify-center gap-0.5 rounded-full border border-border/60 bg-background/85 p-1 shadow-sm backdrop-blur-md sm:gap-1"
            >
              <button
                v-for="item in agentStates"
                :key="item.id"
                type="button"
                role="radio"
                :data-testid="`hero-agent-state-${item.id}`"
                :aria-checked="activeAgentState === item.id"
                class="cursor-pointer rounded-full px-2 py-0.5 font-mono text-[9.5px] transition-colors sm:px-2.5 sm:py-1 sm:text-[10px]"
                :class="
                  activeAgentState === item.id
                    ? item.activePillClass
                    : 'text-muted-foreground hover:text-foreground'
                "
                @click="selectAgentState(item.id)"
              >
                {{ item.label }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
