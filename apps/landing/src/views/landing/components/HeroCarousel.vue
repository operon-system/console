<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { Badge, Button, CardContent } from '@operon-core/shadcn-ui';

import {
  Bot,
  Check,
  ChevronLeft,
  ChevronRight,
  FolderLock,
  GitBranch,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from '@lucide/vue';

import SpotlightCard from '#/components/SpotlightCard.vue';
import { $t } from '#/locales';

defineOptions({ name: 'HeroCarousel' });

type PromptPresetKey = 'facebook' | 'portal';

const activeIndex = ref(0);
const isPaused = ref(false);
const activePrompt = ref<PromptPresetKey>('facebook');
const pipelineStage = ref(3);
let rotateTimer: ReturnType<typeof setInterval> | undefined;
let stageTimer: ReturnType<typeof setInterval> | undefined;

const promptPresets = computed(() => ({
  facebook: {
    label: $t('landing.heroPrompt1Chip'),
    prompt: $t('landing.heroPrompt1Text'),
    steps: [
      {
        badge: 'DOM',
        label: $t('landing.heroPrompt1Step1'),
      },
      {
        badge: 'post_url, text',
        label: $t('landing.heroPrompt1Step2'),
      },
      {
        badge: 'block',
        label: $t('landing.heroPrompt1Step3'),
      },
      {
        badge: 'fb.comment.v2',
        label: $t('landing.heroPrompt1Step4'),
      },
    ],
  },
  portal: {
    label: $t('landing.heroPrompt2Chip'),
    prompt: $t('landing.heroPrompt2Text'),
    steps: [
      {
        badge: 'DOM',
        label: $t('landing.heroPrompt2Step1'),
      },
      {
        badge: 'date_range, csv',
        label: $t('landing.heroPrompt2Step2'),
      },
      {
        badge: 'block',
        label: $t('landing.heroPrompt2Step3'),
      },
      {
        badge: 'portal.export.v2',
        label: $t('landing.heroPrompt2Step4'),
      },
    ],
  },
}));

const currentPromptFlow = computed(
  () => promptPresets.value[activePrompt.value],
);

const slides = computed(() => [
  {
    badge: $t('landing.heroSlide1Badge'),
    bullets: [$t('landing.heroSlide1Bullet1'), $t('landing.heroSlide1Bullet2')],
    desc: $t('landing.heroSlide1Desc'),
    icon: Bot,
    id: 'agent',
    tab: $t('landing.heroSlide1Tab'),
    title: $t('landing.heroSlide1Title'),
  },
  {
    badge: $t('landing.heroSlide2Badge'),
    bullets: [$t('landing.heroSlide2Bullet1'), $t('landing.heroSlide2Bullet2')],
    desc: $t('landing.heroSlide2Desc'),
    icon: FolderLock,
    id: 'isolation',
    tab: $t('landing.heroSlide2Tab'),
    title: $t('landing.heroSlide2Title'),
  },
  {
    badge: $t('landing.heroSlide3Badge'),
    bullets: [$t('landing.heroSlide3Bullet1'), $t('landing.heroSlide3Bullet2')],
    desc: $t('landing.heroSlide3Desc'),
    icon: GitBranch,
    id: 'self-heal',
    tab: $t('landing.heroSlide3Tab'),
    title: $t('landing.heroSlide3Title'),
  },
  {
    badge: $t('landing.heroSlide4Badge'),
    bullets: [$t('landing.heroSlide4Bullet1'), $t('landing.heroSlide4Bullet2')],
    desc: $t('landing.heroSlide4Desc'),
    icon: ShieldCheck,
    id: 'gate',
    tab: $t('landing.heroSlide4Tab'),
    title: $t('landing.heroSlide4Title'),
  },
]);

const activeSlide = computed(
  () => slides.value[activeIndex.value] ?? slides.value[0],
);

function clearStageTimer() {
  if (stageTimer) {
    clearInterval(stageTimer);
    stageTimer = undefined;
  }
}

function replayPromptPipeline() {
  clearStageTimer();
  if (
    typeof window === 'undefined' ||
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  ) {
    pipelineStage.value = 3;
    return;
  }
  pipelineStage.value = 0;
  stageTimer = setInterval(() => {
    if (pipelineStage.value >= 3) {
      clearStageTimer();
      return;
    }
    pipelineStage.value += 1;
  }, 850);
}

function selectPromptPreset(key: PromptPresetKey) {
  activePrompt.value = key;
  replayPromptPipeline();
}

function prevSlide() {
  activeIndex.value =
    (activeIndex.value - 1 + slides.value.length) % slides.value.length;
}

function nextSlide() {
  activeIndex.value = (activeIndex.value + 1) % slides.value.length;
}

function selectSlide(idx: number) {
  activeIndex.value = idx;
}

watch(activeIndex, (nextVal) => {
  if (nextVal === 0) {
    replayPromptPipeline();
  }
});

onMounted(() => {
  replayPromptPipeline();
  if (typeof window === 'undefined') {
    return;
  }
  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) {
    return;
  }
  rotateTimer = setInterval(() => {
    if (!isPaused.value) {
      nextSlide();
    }
  }, 6200);
});

onBeforeUnmount(() => {
  clearStageTimer();
  if (rotateTimer) {
    clearInterval(rotateTimer);
    rotateTimer = undefined;
  }
});
</script>

<template>
  <SpotlightCard
    class="w-full max-w-5xl gap-0 overflow-hidden bg-card/90 py-0 text-left backdrop-blur-md"
    glow-color="primary"
    outer-glow
    @mouseenter="isPaused = true"
    @mouseleave="isPaused = false"
    @focusin="isPaused = true"
    @focusout="isPaused = false"
    @keydown.left="prevSlide"
    @keydown.right="nextSlide"
  >
    <!-- Slide Selector Header -->
    <div
      class="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/30 px-3 py-2.5 sm:px-5"
    >
      <div
        role="tablist"
        aria-label="Browser Agent highlights"
        class="flex flex-wrap items-center gap-1.5"
      >
        <button
          v-for="(slide, idx) in slides"
          :key="slide.id"
          type="button"
          role="tab"
          :aria-selected="activeIndex === idx"
          :data-active="activeIndex === idx || undefined"
          class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-transparent px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground data-active:border-border data-active:bg-background data-active:text-foreground data-active:shadow-2xs"
          @click="selectSlide(idx)"
        >
          <component :is="slide.icon" class="size-3.5 text-primary" />
          <span>{{ slide.tab }}</span>
        </button>
      </div>

      <div class="flex items-center gap-1.5">
        <span class="px-1.5 font-mono text-[11px] text-muted-foreground">
          {{ activeIndex + 1 }} / {{ slides.length }}
        </span>
        <Button
          size="icon"
          variant="outline"
          class="size-7"
          aria-label="Previous slide"
          @click="prevSlide"
        >
          <ChevronLeft class="size-3.5" />
        </Button>
        <Button
          size="icon"
          variant="outline"
          class="size-7"
          aria-label="Next slide"
          @click="nextSlide"
        >
          <ChevronRight class="size-3.5" />
        </Button>
      </div>
    </div>

    <!-- Active Slide Body -->
    <CardContent
      v-if="activeSlide"
      class="grid min-h-[280px] grid-cols-1 gap-6 p-5 sm:p-7 lg:grid-cols-12"
    >
      <div class="flex flex-col justify-between gap-4 lg:col-span-5">
        <div class="flex flex-col gap-3">
          <Badge variant="secondary" class="w-fit font-mono text-[11px]">
            {{ activeSlide.badge }}
          </Badge>
          <h2
            class="text-lg font-semibold tracking-tight text-foreground sm:text-xl"
          >
            {{ activeSlide.title }}
          </h2>
          <p class="text-xs leading-relaxed text-muted-foreground sm:text-sm">
            {{ activeSlide.desc }}
          </p>
        </div>

        <ul class="flex flex-col gap-2 text-xs text-foreground">
          <li
            v-for="bullet in activeSlide.bullets"
            :key="bullet"
            class="flex items-center gap-2"
          >
            <Check class="size-3.5 shrink-0 text-primary" />
            <span>{{ bullet }}</span>
          </li>
        </ul>
      </div>

      <!-- Visual Preview per Slide -->
      <div
        class="flex flex-col justify-center rounded-xl border border-border/70 bg-muted/25 p-4 text-xs lg:col-span-7"
      >
        <!-- Slide 1: Prompt-to-Block Live Pipeline -->
        <div v-if="activeSlide.id === 'agent'" class="flex flex-col gap-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-1.5">
              <Button
                v-for="key in ['facebook', 'portal'] as const"
                :key="key"
                size="sm"
                :variant="activePrompt === key ? 'secondary' : 'ghost'"
                class="h-6 px-2 text-[11px]"
                @click="selectPromptPreset(key)"
              >
                {{ promptPresets[key].label }}
              </Button>
            </div>
            <Button
              size="sm"
              variant="ghost"
              class="h-6 px-2 font-mono text-[10px] text-muted-foreground"
              @click="replayPromptPipeline"
            >
              <RotateCcw class="size-3" />
              <span>{{ $t('landing.heroPromptReplay') }}</span>
            </Button>
          </div>

          <div
            class="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
          >
            <Sparkles class="size-3.5 shrink-0 text-primary" />
            <span class="font-medium">{{ currentPromptFlow.prompt }}</span>
          </div>

          <div class="flex flex-col gap-1.5 font-mono text-[11px]">
            <button
              v-for="(step, sIdx) in currentPromptFlow.steps"
              :key="step.badge"
              type="button"
              class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border px-3 py-1.5 text-left transition-colors"
              :class="[
                sIdx === pipelineStage &&
                  'border-primary/50 bg-card text-foreground',
                sIdx < pipelineStage &&
                  'border-border/60 bg-card text-foreground',
                sIdx > pipelineStage &&
                  'border-border/40 bg-card/40 text-muted-foreground opacity-65',
              ]"
              @click="pipelineStage = sIdx"
            >
              <span class="flex min-w-0 items-center gap-2">
                <Check
                  v-if="sIdx <= pipelineStage"
                  class="size-3 shrink-0 text-emerald-500"
                />
                <span
                  v-else
                  class="size-2 shrink-0 rounded-full bg-border"
                ></span>
                <span class="truncate">{{ step.label }}</span>
              </span>
              <Badge
                :variant="
                  sIdx === 3 && pipelineStage === 3 ? 'default' : 'outline'
                "
                class="shrink-0 font-mono text-[10px]"
              >
                {{ step.badge }}
              </Badge>
            </button>
          </div>
        </div>

        <div
          v-else-if="activeSlide.id === 'isolation'"
          class="flex flex-col gap-2.5 font-mono"
        >
          <div
            class="flex items-center justify-between rounded-md border border-border/60 bg-card px-3 py-2"
          >
            <span class="text-foreground">
              ~/.operon/data/browsers/prf_5356a9
            </span>
            <Badge variant="secondary" class="text-[10px]">US Proxy OK</Badge>
          </div>
          <div
            class="flex items-center justify-between rounded-md border border-border/60 bg-card px-3 py-2"
          >
            <span class="text-foreground">
              ~/.operon/data/browsers/prf_8b21c4
            </span>
            <Badge variant="secondary" class="text-[10px]">EU Proxy OK</Badge>
          </div>
          <div
            class="flex items-center justify-between rounded-md border border-destructive/40 bg-card px-3 py-2"
          >
            <span class="text-foreground">
              ~/.operon/data/browsers/prf_04d9e2
            </span>
            <Badge variant="destructive" class="text-[10px]">
              Proxy Drop · Stopped
            </Badge>
          </div>
        </div>

        <div
          v-else-if="activeSlide.id === 'self-heal'"
          class="flex flex-col gap-2.5 font-mono"
        >
          <div
            class="flex items-center justify-between text-[11px] text-muted-foreground"
          >
            <span>uniqueId: fb.comment.v2</span>
            <Badge variant="secondary" class="text-[10px]">v1 -> v2</Badge>
          </div>
          <div
            class="rounded-md border border-border/60 bg-card px-3 py-2 text-muted-foreground line-through"
          >
            - target: form div[role='textbox'] (shifted)
          </div>
          <div
            class="rounded-md border border-primary/40 bg-card px-3 py-2 text-foreground"
          >
            + target: [aria-label='Write a comment'] (self-healed)
          </div>
          <div class="text-[11px] text-muted-foreground">
            Saved updated action block selector to local workspace.
          </div>
        </div>

        <div v-else class="flex flex-col gap-2.5 font-mono">
          <div class="flex items-center justify-between text-[11px]">
            <span class="text-muted-foreground">
              MCP clients: Cursor · Claude · Hermes
            </span>
            <Badge variant="outline" class="text-[10px]">revocable token</Badge>
          </div>
          <div
            class="flex items-center justify-between rounded-md border border-amber-500/40 bg-card px-3 py-2.5"
          >
            <span class="flex items-center gap-2 text-foreground">
              <ShieldAlert class="size-3.5 text-amber-500" />
              <span>{{ $t('landing.bentoGateStep3') }}</span>
            </span>
            <Badge variant="outline" class="text-[10px]">
              {{ $t('landing.bentoGatePaused') }}
            </Badge>
          </div>
          <div
            class="rounded-md bg-card px-3 py-2 text-[11px] text-muted-foreground"
          >
            AES-256 disk vault · zero cloud sync
          </div>
        </div>
      </div>
    </CardContent>
  </SpotlightCard>
</template>
