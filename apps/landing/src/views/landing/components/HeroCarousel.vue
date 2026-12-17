<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import {
  Badge,
  Button,
  CardContent,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
  Queue,
  QueueItem,
  QueueItemContent,
  QueueItemIndicator,
  QueueList,
  QueueSection,
  QueueSectionContent,
  QueueSectionLabel,
  QueueSectionTrigger,
  Suggestion,
  Suggestions,
} from '@operon-core/shadcn-ui';

import {
  ArrowUp,
  Bot,
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  RotateCcw,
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

const draftPrompt = ref(currentPromptFlow.value.prompt);

watch(
  () => currentPromptFlow.value.prompt,
  (nextPrompt) => {
    draftPrompt.value = nextPrompt;
  },
);

const BATCH_PROFILES = [
  { id: 'US-01', running: true, task: 'Checkout sync · mirror active' },
  { id: 'US-02', running: true, task: 'Order export · CDP attached' },
  { id: 'EU-01', running: true, task: 'Inventory audit · proxy OK' },
  { id: 'EU-02', running: false, task: 'Waiting admission slot' },
  { id: 'JP-01', running: false, task: 'Waiting admission slot' },
  { id: 'SG-01', running: false, task: 'Waiting admission slot' },
] as const;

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
    icon: Layers,
    id: 'scale',
    tab: $t('landing.heroSlide2Tab'),
    title: $t('landing.heroSlide2Title'),
  },
  {
    badge: $t('landing.heroSlide3Badge'),
    bullets: [$t('landing.heroSlide3Bullet1'), $t('landing.heroSlide3Bullet2')],
    desc: $t('landing.heroSlide3Desc'),
    icon: ShieldCheck,
    id: 'harness',
    tab: $t('landing.heroSlide3Tab'),
    title: $t('landing.heroSlide3Title'),
  },
]);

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
  draftPrompt.value = promptPresets.value[key].prompt;
  replayPromptPipeline();
}

function submitPromptInput() {
  const nextText = draftPrompt.value.trim();
  if (!nextText) {
    draftPrompt.value = currentPromptFlow.value.prompt;
  }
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

    <!-- Active Slide Body (CSS Grid overlay keeps height fixed to tallest slide) -->
    <CardContent class="grid p-0">
      <div
        v-for="(slide, idx) in slides"
        :key="slide.id"
        role="tabpanel"
        :inert="idx !== activeIndex || undefined"
        :aria-hidden="idx !== activeIndex || undefined"
        class="col-start-1 row-start-1 grid grid-cols-1 grid-rows-[auto_1fr] gap-6 p-5 transition-opacity duration-200 sm:p-7 lg:grid-cols-12 lg:grid-rows-none"
        :class="[
          idx === activeIndex
            ? 'z-10 opacity-100'
            : 'pointer-events-none invisible opacity-0',
        ]"
      >
        <div class="flex flex-col justify-between gap-4 lg:col-span-5">
          <div class="flex flex-col gap-3">
            <Badge variant="secondary" class="w-fit font-mono text-[11px]">
              {{ slide.badge }}
            </Badge>
            <h2
              class="text-lg font-semibold tracking-tight text-foreground sm:text-xl"
            >
              {{ slide.title }}
            </h2>
            <p class="text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {{ slide.desc }}
            </p>
          </div>

          <ul class="flex flex-col gap-2 text-xs text-foreground">
            <li
              v-for="bullet in slide.bullets"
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
          <!-- Slide 1: Queue + Prompt Input Live Pipeline -->
          <div v-if="slide.id === 'agent'" class="flex flex-col gap-2">
            <Suggestions class="scroll-fade-x pb-0.5">
              <Suggestion
                v-for="key in ['facebook', 'portal'] as const"
                :key="key"
                :suggestion="promptPresets[key].label"
                :variant="activePrompt === key ? 'secondary' : 'outline'"
                class="h-6 px-2.5 text-[11px]"
                @click="selectPromptPreset(key)"
              />
            </Suggestions>

            <div class="flex flex-col">
              <Queue
                class="rounded-b-none border-b-0 bg-card/85 px-2.5 pt-2 pb-1.5 shadow-none"
              >
                <QueueSection default-open>
                  <QueueSectionTrigger
                    class="bg-transparent px-1.5 py-1 text-[11px] hover:bg-muted/50"
                  >
                    <QueueSectionLabel
                      :count="currentPromptFlow.steps.length"
                      :label="$t('landing.heroQueueRunningLabel')"
                    />
                  </QueueSectionTrigger>
                  <QueueSectionContent>
                    <ul
                      class="mt-1 flex flex-col gap-0.5 font-mono text-[11px]"
                    >
                      <QueueItem
                        v-for="(step, sIdx) in currentPromptFlow.steps"
                        :key="step.badge"
                        class="cursor-pointer px-2 py-1"
                        @click="pipelineStage = sIdx"
                      >
                        <div class="flex items-center justify-between gap-2">
                          <div class="flex min-w-0 items-center gap-2">
                            <QueueItemIndicator
                              :completed="sIdx < pipelineStage"
                              :class="[
                                sIdx === pipelineStage &&
                                  pipelineStage < 3 &&
                                  'animate-pulse border-primary bg-primary',
                                sIdx === pipelineStage &&
                                  pipelineStage === 3 &&
                                  'border-primary bg-primary',
                              ]"
                            />
                            <QueueItemContent
                              :completed="sIdx < pipelineStage"
                              class="truncate text-[11px]"
                              :class="{
                                shimmer:
                                  sIdx === pipelineStage && pipelineStage < 3,
                                'font-medium text-foreground':
                                  sIdx === pipelineStage,
                              }"
                            >
                              {{ step.label }}
                            </QueueItemContent>
                          </div>
                          <Badge
                            :variant="
                              sIdx === 3 && pipelineStage === 3
                                ? 'default'
                                : 'outline'
                            "
                            class="shrink-0 font-mono text-[10px]"
                          >
                            {{ step.badge }}
                          </Badge>
                        </div>
                      </QueueItem>
                    </ul>
                  </QueueSectionContent>
                </QueueSection>
              </Queue>

              <form @submit.prevent="submitPromptInput">
                <InputGroup class="rounded-t-none bg-background/95 shadow-none">
                  <InputGroupTextarea
                    v-model="draftPrompt"
                    rows="1"
                    class="min-h-9 py-2 text-xs"
                    :placeholder="$t('landing.heroPromptPlaceholder')"
                    @keydown.enter.exact.prevent="submitPromptInput"
                  />
                  <InputGroupAddon
                    align="block-end"
                    class="justify-between border-t border-border/50 pt-1.5 pb-1.5"
                  >
                    <Badge
                      variant="secondary"
                      class="gap-1 font-mono text-[10px]"
                    >
                      <Sparkles class="size-3 text-primary" />
                      <span>work-01</span>
                    </Badge>

                    <div class="flex items-center gap-1">
                      <InputGroupButton
                        type="button"
                        size="xs"
                        variant="ghost"
                        class="font-mono text-[10px] text-muted-foreground"
                        @click="replayPromptPipeline"
                      >
                        <RotateCcw data-icon="inline-start" />
                        <span>{{ $t('landing.heroPromptReplay') }}</span>
                      </InputGroupButton>
                      <InputGroupButton
                        type="submit"
                        size="icon-xs"
                        variant="default"
                        :aria-label="$t('landing.heroPromptRunAria')"
                      >
                        <ArrowUp />
                      </InputGroupButton>
                    </div>
                  </InputGroupAddon>
                </InputGroup>
              </form>
            </div>
          </div>

          <!-- Slide 2: Batch Scale & Admission Queue -->
          <div
            v-else-if="slide.id === 'scale'"
            class="flex flex-col gap-2.5 font-mono"
          >
            <div
              class="flex items-center justify-between border-b border-border/60 pb-2 text-[11px] text-muted-foreground"
            >
              <span>$ opn browser tile --grid 3x3 --batch 9</span>
              <Badge variant="secondary" class="text-[10px]">
                0px gap · capped
              </Badge>
            </div>
            <Queue class="bg-card/85 px-2.5 py-2 shadow-none">
              <QueueList
                class="scroll-fade-y mt-0 [&_[data-slot=scroll-area-viewport]]:max-h-[156px]"
              >
                <QueueItem
                  v-for="slot in BATCH_PROFILES"
                  :key="slot.id"
                  class="px-2 py-1"
                >
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex min-w-0 items-center gap-2">
                      <QueueItemIndicator
                        :class="
                          slot.running
                            ? 'animate-pulse border-primary bg-primary'
                            : undefined
                        "
                      />
                      <QueueItemContent
                        class="truncate text-[11px]"
                        :class="{ shimmer: slot.running }"
                      >
                        {{ slot.id }} · {{ slot.task }}
                      </QueueItemContent>
                    </div>
                    <Badge
                      :variant="slot.running ? 'secondary' : 'outline'"
                      class="shrink-0 font-mono text-[10px]"
                    >
                      {{
                        slot.running
                          ? $t('landing.heroScaleRunning')
                          : $t('landing.heroScaleQueued')
                      }}
                    </Badge>
                  </div>
                </QueueItem>
              </QueueList>
            </Queue>
            <div
              class="flex items-center justify-between rounded-md bg-card px-3 py-2 text-[11px] text-muted-foreground"
            >
              <span>Concurrent cap: 3 active · 3 queued</span>
              <Badge variant="outline" class="text-[10px]">RAM Guard</Badge>
            </div>
          </div>

          <!-- Slide 3: Agent Harness Runtime Boundary -->
          <div v-else class="flex flex-col gap-2.5 font-mono">
            <div
              class="flex items-center justify-between rounded-md border border-border/60 bg-card px-3 py-2"
            >
              <span class="text-foreground"
                >MCP Bridge (stdio · 127.0.0.1)</span
              >
              <Badge variant="secondary" class="text-[10px]">
                Cursor · Claude
              </Badge>
            </div>
            <div
              class="flex items-center justify-between rounded-md border border-border/60 bg-card px-3 py-2"
            >
              <span class="text-foreground">Credentials Injection</span>
              <Badge variant="outline" class="text-[10px]">
                Local Vault Only
              </Badge>
            </div>
            <div
              class="flex items-center justify-between rounded-md border border-primary/40 bg-card px-3 py-2"
            >
              <span class="text-foreground">Risky Step Policy</span>
              <Badge variant="default" class="text-[10px]">Human Confirm</Badge>
            </div>
          </div>
        </div>
      </div>
    </CardContent>
  </SpotlightCard>
</template>
