<script setup lang="ts">
import type {
  FigureEngine,
  ParticleAgentState,
  PointerState,
} from './particle-agent/engine';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { createParticleFigure } from './particle-agent/engine';

export type { ParticleAgentState };

defineOptions({ name: 'ParticleAgent' });

const props = withDefaults(
  defineProps<{
    class?: string;
    dark?: boolean;
    followCursor?: boolean;
    level?: number;
    state?: ParticleAgentState;
  }>(),
  {
    class: undefined,
    dark: true,
    followCursor: true,
    level: undefined,
    state: 'idle',
  },
);

const UNITS_PER_SLOT = 2.25;

const canvasRef = ref<HTMLCanvasElement | null>(null);
const slotRef = ref<HTMLDivElement | null>(null);
const reduced = ref(false);

let engine: FigureEngine | null = null;
let resizeObserver: null | ResizeObserver = null;
let mediaQuery: MediaQueryList | null = null;
let voiceRaf = 0;

const pointerRef: { current: PointerState } = {
  current: { on: false, x: 0, y: 0 },
};
const loudnessRef = { current: 0 };

const resting = computed(() => props.followCursor && props.state === 'idle');

function stopVoiceLoop() {
  if (voiceRaf) {
    cancelAnimationFrame(voiceRaf);
    voiceRaf = 0;
  }
}

function updateVoiceLoop() {
  stopVoiceLoop();
  if (props.state !== 'voice') {
    loudnessRef.current = 0;
    return;
  }
  if (props.level !== undefined) {
    loudnessRef.current = props.level;
    return;
  }
  if (typeof window === 'undefined') {
    return;
  }
  const start = performance.now();
  const tick = (now: number) => {
    const t = (now - start) / 1000;
    const phrase = Math.max(0, Math.sin(t * 1.3)) ** 0.4;
    const syllable = 0.5 + 0.5 * Math.sin(t * 17 + Math.sin(t * 5.3) * 2);
    loudnessRef.current = 0.12 + 0.55 * phrase * syllable;
    voiceRaf = requestAnimationFrame(tick);
  };
  voiceRaf = requestAnimationFrame(tick);
}

function handleReducedChange(event: MediaQueryListEvent) {
  reduced.value = event.matches;
  mountFigure();
}

function unmountFigure() {
  resizeObserver?.disconnect();
  resizeObserver = null;
  engine?.destroy();
  engine = null;
}

function mountFigure() {
  unmountFigure();
  const el = canvasRef.value;
  const home = slotRef.value;
  if (!el || !home) {
    return;
  }
  const figure = initFigure(el, home);
  if (!figure) {
    return;
  }
  engine = figure;
  engine.setDark(props.dark);
  engine.setState(props.state);
}

function initFigure(
  el: HTMLCanvasElement,
  home: HTMLDivElement,
): FigureEngine | null {
  const figure = createParticleFigure(el, {
    dark: props.dark,
    level: loudnessRef,
    pointer: pointerRef,
    reduced: reduced.value,
  });
  if (!figure) {
    return null;
  }

  const measure = () => {
    const c = el.getBoundingClientRect();
    const s = home.getBoundingClientRect();
    if (!c.width || !c.height) {
      return;
    }
    figure.setFrame(
      c.width,
      c.height,
      s.left - c.left + s.width / 2,
      s.top - c.top + s.height / 2,
      s.height / UNITS_PER_SLOT,
    );
  };

  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(el);
    resizeObserver.observe(home);
  }
  measure();
  return figure;
}

watch(
  () => props.state,
  (nextState, prevState) => {
    engine?.setState(nextState);
    if (prevState === 'warning' && nextState !== 'warning') {
      engine?.ripple(1.4);
      engine?.pulse();
    }
    updateVoiceLoop();
  },
);

watch(
  () => props.dark,
  (nextDark) => {
    engine?.setDark(nextDark);
  },
);

watch(
  () => props.level,
  () => {
    updateVoiceLoop();
  },
);

watch(resting, (isResting) => {
  if (!isResting) {
    pointerRef.current = { ...pointerRef.current, on: false };
  }
});

onMounted(() => {
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function'
  ) {
    mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    reduced.value = mediaQuery.matches;
    mediaQuery.addEventListener('change', handleReducedChange);
  }
  mountFigure();
  updateVoiceLoop();
});

onBeforeUnmount(() => {
  stopVoiceLoop();
  mediaQuery?.removeEventListener('change', handleReducedChange);
  mediaQuery = null;
  unmountFigure();
});

function handlePointerMove(event: PointerEvent) {
  if (event.pointerType === 'touch') {
    return;
  }
  pointerRef.current = {
    on: resting.value,
    x: event.clientX,
    y: event.clientY,
  };
}

function handlePointerLeave() {
  pointerRef.current = { ...pointerRef.current, on: false };
}
</script>

<template>
  <div
    data-testid="particle-agent-stage"
    class="overflow-hidden bg-transparent"
    :class="[props.class ?? 'relative h-[420px] w-full']"
    @pointermove="handlePointerMove"
    @pointerleave="handlePointerLeave"
  >
    <div class="relative h-full w-full">
      <canvas
        ref="canvasRef"
        aria-hidden="true"
        class="pointer-events-none absolute inset-0 h-full w-full"
      ></canvas>
      <div class="pointer-events-none absolute inset-0 grid place-items-center">
        <div ref="slotRef" class="h-[82%] w-full"></div>
      </div>
    </div>
  </div>
</template>
