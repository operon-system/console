<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import {
  Badge,
  Button,
  CardContent,
  Confirmation,
  ConfirmationAccepted,
  ConfirmationAction,
  ConfirmationActions,
  ConfirmationRejected,
  ConfirmationRequest,
  ConfirmationTitle,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
  Queue,
  QueueItem,
  QueueItemContent,
  QueueItemIndicator,
  QueueSection,
  QueueSectionContent,
  QueueSectionLabel,
  QueueSectionTrigger,
  Suggestion,
  Suggestions,
  Tool,
  ToolHeader,
} from '@operon-core/shadcn-ui';

import {
  Activity,
  ArrowDown,
  ArrowUp,
  Bot,
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  LockKeyhole,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from '@lucide/vue';

import SpotlightCard from '#/components/SpotlightCard.vue';
import { $t } from '#/locales';

defineOptions({ name: 'HeroCarousel' });

type ActionBlockId = 'export' | 'login' | 'sync';
type ActionBlockStatus = 'healed' | 'stable' | 'watch';
type HarnessGateState = 'approved' | 'denied' | 'paused';
type HarnessProfileId = 'eu-vendor-02' | 'finance-ops' | 'ops-us-01';
type PromptPresetKey = 'portal' | 'triage';
type SlideId = 'blocks' | 'discovery' | 'harness' | 'workflow';
type WorkflowVersionKey = 'v1' | 'v2';

interface BlockState {
  altSelector: string;
  descKey: string;
  healed: boolean;
  id: ActionBlockId;
  passedRuns: number;
  previousSelector?: string;
  selector: string;
  status: ActionBlockStatus;
  titleKey: string;
  totalRuns: number;
}

interface ChainNodeDisplay {
  active: boolean;
  detail: string;
  error: boolean;
  label: string;
  shimmering: boolean;
  variant: 'default' | 'destructive' | 'outline' | 'secondary';
}

const BLOCK_ORDER: ActionBlockId[] = ['login', 'export', 'sync'];
const WORKFLOW_VERSION_SCORES: Record<WorkflowVersionKey, number> = {
  v1: 62,
  v2: 96,
};

function createInitialBlockRecords(): Record<ActionBlockId, BlockState> {
  return {
    export: {
      altSelector: 'a[download="orders_w50.csv"]',
      descKey: 'landing.heroBlockDescExport',
      healed: true,
      id: 'export',
      passedRuns: 16,
      previousSelector: 'button.btn-old',
      selector: 'button[aria-label="Export CSV"]',
      status: 'healed',
      titleKey: 'landing.heroBlockTitleExport',
      totalRuns: 17,
    },
    login: {
      altSelector: 'button[aria-label="Sign in"]',
      descKey: 'landing.heroBlockDescLogin',
      healed: false,
      id: 'login',
      passedRuns: 49,
      selector: 'button[type="submit"][name="login"]',
      status: 'stable',
      titleKey: 'landing.heroBlockTitleLogin',
      totalRuns: 50,
    },
    sync: {
      altSelector: 'button[aria-label="Sync Sheet"]',
      descKey: 'landing.heroBlockDescSync',
      healed: false,
      id: 'sync',
      passedRuns: 4,
      selector: 'a[data-action="push"]',
      status: 'watch',
      titleKey: 'landing.heroBlockTitleSync',
      totalRuns: 6,
    },
  };
}

const activeIndex = ref(0);
const isPaused = ref(false);
const userInteracted = ref(false);
const activePrompt = ref<PromptPresetKey>('triage');
const pipelineStage = ref(2);
const activeBlockId = ref<ActionBlockId>('sync');
const blockRecords = ref<Record<ActionBlockId, BlockState>>(
  createInitialBlockRecords(),
);
const activeWorkflowVersion = ref<WorkflowVersionKey>('v2');
const chainPhase = ref<0 | 1 | 2 | 3 | 4>(4);
const activeHarnessProfile = ref<HarnessProfileId>('finance-ops');
const harnessGate = ref<HarnessGateState>('paused');
let rotateTimer: ReturnType<typeof setInterval> | undefined;
let stageTimer: ReturnType<typeof setInterval> | undefined;
let chainTimer: ReturnType<typeof setInterval> | undefined;

const VAULT_VENDOR_REF = '{{secrets@vendor_pin}}';
const HARNESS_PAYLOAD_JSON =
  '{"block":"vendor.payout.v1","auth":"{{secrets@vendor_pin}}"}';

const HARNESS_APPROVAL_MAP: Record<HarnessGateState, boolean | undefined> = {
  approved: true,
  denied: false,
  paused: undefined,
};

const HARNESS_STATE_MAP = {
  approved: 'approval-responded',
  denied: 'output-denied',
  paused: 'approval-requested',
} as const;

const HARNESS_BADGE_MAP: Record<
  HarnessGateState,
  { labelKey: string; variant: 'destructive' | 'outline' | 'secondary' }
> = {
  approved: { labelKey: 'landing.bentoGateApproved', variant: 'secondary' },
  denied: { labelKey: 'landing.bentoGateDenied', variant: 'destructive' },
  paused: { labelKey: 'landing.bentoGatePaused', variant: 'outline' },
};

const HARNESS_JOB_STATUS_MAP: Record<HarnessGateState, string> = {
  approved: 'landing.heroHarnessJobResumed',
  denied: 'landing.heroHarnessJobStopped',
  paused: 'landing.heroHarnessJobPaused',
};

const harnessApproval = computed(() => ({
  approved: HARNESS_APPROVAL_MAP[harnessGate.value],
  id: 'hero-harness-payout',
}));

const harnessAiState = computed(() => HARNESS_STATE_MAP[harnessGate.value]);
const harnessBadge = computed(() => HARNESS_BADGE_MAP[harnessGate.value]);
const harnessJobStatusKey = computed(
  () => HARNESS_JOB_STATUS_MAP[harnessGate.value],
);

const activeBlock = computed(() => blockRecords.value[activeBlockId.value]);

const promptPresets = computed(() => ({
  portal: {
    label: $t('landing.heroPrompt2Chip'),
    outcome: $t('landing.heroPrompt2Outcome'),
    prompt: $t('landing.heroPrompt2Text'),
    steps: [
      {
        badge: $t('landing.heroPrompt2Badge1'),
        label: $t('landing.heroPrompt2Step1'),
      },
      {
        badge: $t('landing.heroPrompt2Badge2'),
        label: $t('landing.heroPrompt2Step2'),
      },
      {
        badge: $t('landing.heroPrompt2Badge3'),
        label: $t('landing.heroPrompt2Step3'),
      },
    ],
  },
  triage: {
    label: $t('landing.heroPrompt1Chip'),
    outcome: $t('landing.heroPrompt1Outcome'),
    prompt: $t('landing.heroPrompt1Text'),
    steps: [
      {
        badge: $t('landing.heroPrompt1Badge1'),
        label: $t('landing.heroPrompt1Step1'),
      },
      {
        badge: $t('landing.heroPrompt1Badge2'),
        label: $t('landing.heroPrompt1Step2'),
      },
      {
        badge: $t('landing.heroPrompt1Badge3'),
        label: $t('landing.heroPrompt1Step3'),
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

const chainSteps = computed(() => [
  {
    id: 'triage',
    outputEdge: 'live_ids[18]',
    title: $t('landing.heroChainStep1Title'),
  },
  {
    id: 'export',
    outputEdge: 'orders_w50.csv',
    title: $t('landing.heroChainStep2Title'),
  },
  {
    id: 'normalize',
    outputEdge: 'clean_rows[298]',
    title: $t('landing.heroChainStep3Title'),
  },
  {
    id: 'publish',
    outputEdge: null,
    title: $t('landing.heroChainStep4Title'),
  },
]);

const harnessProfiles = computed(() => [
  {
    id: 'finance-ops' as const,
    meta: 'Win32 · Direct Vault',
    scope: $t('landing.heroHarnessProfile1Scope'),
    tag: $t('landing.heroHarnessProfile1Tag'),
    variant: 'outline' as const,
  },
  {
    id: 'ops-us-01' as const,
    meta: 'macOS · US Proxy',
    scope: $t('landing.heroHarnessProfile2Scope'),
    tag: $t('landing.heroHarnessProfile2Tag'),
    variant: 'secondary' as const,
  },
  {
    id: 'eu-vendor-02' as const,
    meta: 'Linux · EU Proxy',
    scope: $t('landing.heroHarnessProfile3Scope'),
    tag: $t('landing.heroHarnessProfile3Tag'),
    variant: 'destructive' as const,
  },
]);

const slides = computed(() => [
  {
    badge: $t('landing.heroSlide1Badge'),
    bullets: [$t('landing.heroSlide1Bullet1'), $t('landing.heroSlide1Bullet2')],
    desc: $t('landing.heroSlide1Desc'),
    icon: Bot,
    id: 'discovery' as SlideId,
    tab: $t('landing.heroSlide1Tab'),
    title: $t('landing.heroSlide1Title'),
  },
  {
    badge: $t('landing.heroSlide2Badge'),
    bullets: [$t('landing.heroSlide2Bullet1'), $t('landing.heroSlide2Bullet2')],
    desc: $t('landing.heroSlide2Desc'),
    icon: Activity,
    id: 'blocks' as SlideId,
    tab: $t('landing.heroSlide2Tab'),
    title: $t('landing.heroSlide2Title'),
  },
  {
    badge: $t('landing.heroSlide3Badge'),
    bullets: [$t('landing.heroSlide3Bullet1'), $t('landing.heroSlide3Bullet2')],
    desc: $t('landing.heroSlide3Desc'),
    icon: Layers,
    id: 'workflow' as SlideId,
    tab: $t('landing.heroSlide3Tab'),
    title: $t('landing.heroSlide3Title'),
  },
  {
    badge: $t('landing.heroSlide4Badge'),
    bullets: [$t('landing.heroSlide4Bullet1'), $t('landing.heroSlide4Bullet2')],
    desc: $t('landing.heroSlide4Desc'),
    icon: ShieldCheck,
    id: 'harness' as SlideId,
    tab: $t('landing.heroSlide4Tab'),
    title: $t('landing.heroSlide4Title'),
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
  const maxStage = currentPromptFlow.value.steps.length - 1;
  if (
    typeof window === 'undefined' ||
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  ) {
    pipelineStage.value = maxStage;
    return;
  }
  pipelineStage.value = 0;
  stageTimer = setInterval(() => {
    if (pipelineStage.value >= maxStage) {
      clearStageTimer();
      return;
    }
    pipelineStage.value += 1;
  }, 850);
}

function selectPromptPreset(key: PromptPresetKey) {
  userInteracted.value = true;
  activePrompt.value = key;
  draftPrompt.value = promptPresets.value[key].prompt;
  replayPromptPipeline();
}

function submitPromptInput() {
  userInteracted.value = true;
  const nextText = draftPrompt.value.trim();
  if (!nextText) {
    draftPrompt.value = currentPromptFlow.value.prompt;
  }
  replayPromptPipeline();
}

function getBlockScore(block: BlockState): number {
  return Math.round((block.passedRuns / block.totalRuns) * 100);
}

function getBlockStatusBadge(status: ActionBlockStatus): {
  label: string;
  variant: 'default' | 'destructive' | 'outline' | 'secondary';
} {
  if (status === 'healed') {
    return {
      label: $t('landing.heroBlockStatusHealed'),
      variant: 'default',
    };
  }
  if (status === 'watch') {
    return {
      label: $t('landing.heroBlockStatusWatch'),
      variant: 'destructive',
    };
  }
  return {
    label: $t('landing.heroBlockStatusStable'),
    variant: 'secondary',
  };
}

function getBlockTokenLabel(block: BlockState): string {
  if (block.status === 'watch') {
    return $t('landing.heroBlockTokenPending');
  }
  if (block.healed) {
    return $t('landing.heroBlockTokenHealed');
  }
  return $t('landing.heroBlockTokenZero');
}

function selectActionBlock(id: ActionBlockId) {
  userInteracted.value = true;
  activeBlockId.value = id;
}

function simulateBlockPass() {
  userInteracted.value = true;
  const block = blockRecords.value[activeBlockId.value];
  block.passedRuns += 1;
  block.totalRuns += 1;
  const score = getBlockScore(block);
  if (score >= 90 && block.status === 'watch') {
    block.status = 'stable';
  }
}

function simulateBlockHeal() {
  userInteracted.value = true;
  const block = blockRecords.value[activeBlockId.value];
  const prev = block.selector;
  block.passedRuns += 1;
  block.totalRuns += 1;
  block.previousSelector = prev;
  block.selector = block.altSelector;
  block.altSelector = prev;
  block.status = 'healed';
  block.healed = true;
}

function resetBlockScores() {
  userInteracted.value = true;
  blockRecords.value = createInitialBlockRecords();
  activeBlockId.value = 'sync';
}

function clearChainTimer() {
  if (chainTimer) {
    clearInterval(chainTimer);
    chainTimer = undefined;
  }
}

function selectWorkflowVersion(version: WorkflowVersionKey) {
  userInteracted.value = true;
  clearChainTimer();
  activeWorkflowVersion.value = version;
  chainPhase.value = version === 'v1' ? 1 : 4;
}

function runWorkflowChain() {
  userInteracted.value = true;
  clearChainTimer();
  const isV1 = activeWorkflowVersion.value === 'v1';
  const targetSequence: (0 | 1 | 2 | 3 | 4)[] = isV1 ? [0, 1] : [0, 2, 3, 4];
  if (
    typeof window === 'undefined' ||
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  ) {
    chainPhase.value = isV1 ? 1 : 4;
    return;
  }
  let stepIdx = 0;
  const firstPhase = targetSequence[0];
  if (firstPhase !== undefined) {
    chainPhase.value = firstPhase;
  }
  chainTimer = setInterval(() => {
    stepIdx += 1;
    const nextPhase = targetSequence[stepIdx];
    if (nextPhase === undefined) {
      clearChainTimer();
      return;
    }
    chainPhase.value = nextPhase;
  }, 850);
}

function stepWorkflowChain() {
  userInteracted.value = true;
  clearChainTimer();
  if (activeWorkflowVersion.value === 'v1') {
    chainPhase.value = chainPhase.value === 0 ? 1 : 0;
    return;
  }
  const nextV2Map: Record<0 | 1 | 2 | 3 | 4, 0 | 2 | 3 | 4> = {
    0: 2,
    1: 2,
    2: 3,
    3: 4,
    4: 0,
  };
  chainPhase.value = nextV2Map[chainPhase.value];
}

function selectChainNode(idx: number) {
  userInteracted.value = true;
  clearChainTimer();
  if (activeWorkflowVersion.value === 'v1') {
    chainPhase.value = idx === 0 ? 0 : 1;
    return;
  }
  const nodePhaseMap: Record<number, 0 | 2 | 3 | 4> = {
    0: 0,
    1: 2,
    2: 3,
    3: 4,
  };
  chainPhase.value = nodePhaseMap[idx] ?? 4;
}

function selectHarnessProfile(id: HarnessProfileId) {
  userInteracted.value = true;
  activeHarnessProfile.value = id;
}

function setHarnessDecision(next: HarnessGateState) {
  userInteracted.value = true;
  harnessGate.value = next;
}

function getChainNodeDisplay(idx: number): ChainNodeDisplay {
  const phase = chainPhase.value;
  if (idx === 0) {
    if (phase === 0) {
      return {
        active: true,
        detail: $t('landing.heroChainStep1Detail'),
        error: false,
        label: $t('landing.heroChainStep1Active'),
        shimmering: true,
        variant: 'default',
      };
    }
    return {
      active: false,
      detail: $t('landing.heroChainStep1Detail'),
      error: false,
      label: $t('landing.heroChainStep1Done'),
      shimmering: false,
      variant: 'secondary',
    };
  }
  if (idx === 1) {
    if (phase < 1) {
      return {
        active: false,
        detail: $t('landing.heroChainStep2Detail'),
        error: false,
        label: $t('landing.heroChainStep2Wait'),
        shimmering: false,
        variant: 'outline',
      };
    }
    if (phase === 1) {
      return {
        active: true,
        detail: $t('landing.heroChainStep2ErrDetail'),
        error: true,
        label: $t('landing.heroChainStep2ErrBadge'),
        shimmering: false,
        variant: 'destructive',
      };
    }
    if (phase === 2) {
      return {
        active: true,
        detail: $t('landing.heroChainStep2HealDetail'),
        error: false,
        label: $t('landing.heroChainStep2HealBadge'),
        shimmering: true,
        variant: 'outline',
      };
    }
    return {
      active: false,
      detail: $t('landing.heroChainStep2Detail'),
      error: false,
      label: $t('landing.heroChainStep2Done'),
      shimmering: false,
      variant: 'secondary',
    };
  }
  if (idx === 2) {
    if (phase < 3) {
      return {
        active: false,
        detail: $t('landing.heroChainStep3Detail'),
        error: false,
        label: $t('landing.heroChainStep3Wait'),
        shimmering: false,
        variant: 'outline',
      };
    }
    if (phase === 3) {
      return {
        active: true,
        detail: $t('landing.heroChainStep3Detail'),
        error: false,
        label: $t('landing.heroChainStep3Active'),
        shimmering: true,
        variant: 'default',
      };
    }
    return {
      active: false,
      detail: $t('landing.heroChainStep3Detail'),
      error: false,
      label: $t('landing.heroChainStep3Done'),
      shimmering: false,
      variant: 'secondary',
    };
  }
  if (phase === 4) {
    return {
      active: true,
      detail: $t('landing.heroChainStep4Detail'),
      error: false,
      label: $t('landing.heroChainStep4Done'),
      shimmering: false,
      variant: 'default',
    };
  }
  return {
    active: false,
    detail: $t('landing.heroChainStep4Detail'),
    error: false,
    label: $t('landing.heroChainStep4Wait'),
    shimmering: false,
    variant: 'outline',
  };
}

function prevSlide() {
  userInteracted.value = true;
  activeIndex.value =
    (activeIndex.value - 1 + slides.value.length) % slides.value.length;
}

function nextSlide(fromAuto = false) {
  if (!fromAuto) {
    userInteracted.value = true;
  }
  activeIndex.value = (activeIndex.value + 1) % slides.value.length;
}

function selectSlide(idx: number) {
  userInteracted.value = true;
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
    if (!isPaused.value && !userInteracted.value) {
      nextSlide(true);
    }
  }, 6200);
});

onBeforeUnmount(() => {
  clearStageTimer();
  clearChainTimer();
  if (rotateTimer) {
    clearInterval(rotateTimer);
    rotateTimer = undefined;
  }
});
</script>

<template>
  <SpotlightCard
    data-testid="hero-carousel"
    class="w-full gap-0 overflow-hidden bg-card/90 py-0 text-left backdrop-blur-md"
    glow-color="neutral"
    outer-glow
    @mouseenter="isPaused = true"
    @mouseleave="isPaused = false"
    @focusin="isPaused = true"
    @focusout="isPaused = false"
    @keydown.left="prevSlide"
    @keydown.right="nextSlide()"
  >
    <!-- Slide Selector Header -->
    <div
      class="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/30 px-3 py-2.5 sm:px-5"
    >
      <div
        role="tablist"
        :aria-label="$t('landing.heroTablistAria')"
        data-testid="hero-carousel-tablist"
        class="flex flex-wrap items-center gap-1.5"
      >
        <button
          v-for="(slide, idx) in slides"
          :key="slide.id"
          type="button"
          role="tab"
          :data-testid="`hero-carousel-tab-${slide.id}`"
          :aria-selected="activeIndex === idx"
          :data-active="activeIndex === idx || undefined"
          class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-transparent px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground data-active:border-border data-active:bg-background data-active:text-foreground data-active:shadow-2xs"
          @click="selectSlide(idx)"
        >
          <span class="font-mono text-[10px] text-muted-foreground"
            >{{ idx + 1 }}.</span
          >
          <component :is="slide.icon" class="size-3.5 text-primary" />
          <span>{{ slide.tab }}</span>
        </button>
      </div>

      <div class="flex items-center gap-1.5">
        <span
          data-testid="hero-carousel-counter"
          class="px-1.5 font-mono text-[11px] text-muted-foreground"
        >
          {{ activeIndex + 1 }} / {{ slides.length }}
        </span>
        <Button
          size="icon"
          variant="outline"
          data-testid="hero-carousel-prev-btn"
          class="size-7"
          aria-label="Previous slide"
          @click="prevSlide"
        >
          <ChevronLeft class="size-3.5" />
        </Button>
        <Button
          size="icon"
          variant="outline"
          data-testid="hero-carousel-next-btn"
          class="size-7"
          aria-label="Next slide"
          @click="nextSlide()"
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
        :data-testid="`hero-carousel-panel-${slide.id}`"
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

          <div class="flex flex-col gap-3">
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

            <a
              href="#quickstart"
              data-testid="hero-carousel-install-link"
              class="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-primary hover:underline"
            >
              <span>{{ $t('landing.heroInstallHook') }}</span>
              <ArrowUp class="size-3" />
            </a>
          </div>
        </div>

        <!-- Visual Preview per Slide -->
        <div
          class="flex min-w-0 flex-col justify-center rounded-xl border border-border/70 bg-muted/25 p-4 text-xs lg:col-span-7"
        >
          <!-- Slide 1: DOM Discovery & Token-Saving Plan -->
          <div v-if="slide.id === 'discovery'" class="flex flex-col gap-2">
            <Suggestions class="scroll-fade-x pb-0.5">
              <Suggestion
                v-for="key in ['triage', 'portal'] as const"
                :key="key"
                :data-testid="`hero-prompt-preset-${key}`"
                :suggestion="promptPresets[key].label"
                :variant="activePrompt === key ? 'secondary' : 'outline'"
                class="h-6 px-2.5 text-[11px]"
                @click="selectPromptPreset(key)"
              />
            </Suggestions>

            <div class="flex flex-col">
              <Queue
                data-testid="hero-prompt-queue"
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
                        :key="`${activePrompt}-${sIdx}`"
                        :data-testid="`hero-prompt-step-${sIdx + 1}`"
                        class="cursor-pointer px-2 py-1"
                        @click="
                          userInteracted = true;
                          pipelineStage = sIdx;
                        "
                      >
                        <div class="flex items-center justify-between gap-2">
                          <div class="flex min-w-0 items-center gap-2">
                            <QueueItemIndicator
                              :completed="sIdx < pipelineStage"
                              :class="[
                                sIdx === pipelineStage &&
                                  pipelineStage < 2 &&
                                  'animate-pulse border-primary bg-primary',
                                sIdx === pipelineStage &&
                                  pipelineStage === 2 &&
                                  'border-primary bg-primary',
                              ]"
                            />
                            <QueueItemContent
                              :completed="sIdx < pipelineStage"
                              class="truncate text-[11px]"
                              :class="{
                                shimmer:
                                  sIdx === pipelineStage && pipelineStage < 2,
                                'font-medium text-foreground':
                                  sIdx === pipelineStage,
                              }"
                            >
                              {{ step.label }}
                            </QueueItemContent>
                          </div>
                          <Badge
                            :variant="
                              sIdx === 2 && pipelineStage === 2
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

                    <div
                      data-testid="hero-prompt-result"
                      class="mt-1.5 flex items-center justify-between gap-2 rounded-md border border-border/60 bg-muted/50 px-2.5 py-1.5 font-mono text-[10px]"
                    >
                      <span class="shrink-0 text-muted-foreground">
                        {{ $t('landing.heroToolResultLabel') }}
                      </span>
                      <code class="truncate text-foreground">
                        {{ currentPromptFlow.outcome }}
                      </code>
                    </div>
                  </QueueSectionContent>
                </QueueSection>
              </Queue>

              <form @submit.prevent="submitPromptInput">
                <InputGroup class="rounded-t-none bg-background/95 shadow-none">
                  <InputGroupTextarea
                    v-model="draftPrompt"
                    data-testid="hero-prompt-input"
                    rows="2"
                    class="h-13 min-h-13 field-sizing-fixed py-2 text-xs"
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
                        data-testid="hero-prompt-replay-btn"
                        class="font-mono text-[10px] text-muted-foreground"
                        @click="
                          userInteracted = true;
                          replayPromptPipeline();
                        "
                      >
                        <RotateCcw data-icon="inline-start" />
                        <span>{{ $t('landing.heroPromptReplay') }}</span>
                      </InputGroupButton>
                      <InputGroupButton
                        type="submit"
                        size="icon-xs"
                        variant="default"
                        data-testid="hero-prompt-submit-btn"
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

          <!-- Slide 2: Self-Learning & Scored Action Blocks -->
          <div
            v-else-if="slide.id === 'blocks'"
            class="flex flex-col gap-2 font-mono"
          >
            <div
              class="flex items-center justify-between gap-2 border-b border-border/60 pb-2 text-[11px]"
            >
              <span class="truncate text-muted-foreground">
                {{ $t('landing.heroBlockListLabel') }}
              </span>
              <Badge variant="outline" class="shrink-0 font-mono text-[9px]">
                {{ activeBlockId }}
              </Badge>
            </div>

            <div class="flex flex-col gap-1.5">
              <button
                v-for="id in BLOCK_ORDER"
                :key="id"
                type="button"
                :data-testid="`hero-block-item-${id}`"
                :data-active="activeBlockId === id || undefined"
                class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-border/70 bg-card px-2.5 py-1.5 text-left transition-colors hover:border-foreground/30 data-active:border-primary/70 data-active:bg-background"
                @click="selectActionBlock(id)"
              >
                <div class="flex min-w-0 flex-col gap-0.5">
                  <div class="flex items-center gap-2">
                    <span
                      class="truncate text-[11px] font-medium text-foreground"
                    >
                      {{ $t(blockRecords[id].titleKey) }}
                    </span>
                    <Badge
                      :variant="
                        getBlockStatusBadge(blockRecords[id].status).variant
                      "
                      class="h-4 shrink-0 px-1.5 font-mono text-[9px]"
                    >
                      {{ getBlockStatusBadge(blockRecords[id].status).label }}
                    </Badge>
                  </div>
                  <span class="truncate text-[10px] text-muted-foreground">
                    {{ $t(blockRecords[id].descKey) }}
                  </span>
                </div>

                <div class="flex shrink-0 flex-col items-end gap-0.5">
                  <div
                    class="flex items-center gap-1.5 text-[11px] font-semibold"
                  >
                    <span class="text-foreground"
                      >{{ getBlockScore(blockRecords[id]) }}%</span
                    >
                    <span class="text-[10px] font-normal text-muted-foreground">
                      {{
                        $t('landing.heroBlockRunsLabel', {
                          passed: blockRecords[id].passedRuns,
                          total: blockRecords[id].totalRuns,
                        })
                      }}
                    </span>
                  </div>
                  <Badge
                    variant="outline"
                    class="h-4 px-1.5 font-mono text-[9px]"
                  >
                    {{ getBlockTokenLabel(blockRecords[id]) }}
                  </Badge>
                </div>
              </button>
            </div>

            <div
              data-testid="hero-block-detail"
              class="flex flex-col gap-2 rounded-md border border-border/70 bg-card/90 p-2.5 text-[10px]"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="font-medium text-foreground">
                  {{ $t(activeBlock.titleKey) }} ·
                  {{ getBlockScore(activeBlock) }}% ({{
                    $t('landing.heroBlockRunsLabel', {
                      passed: activeBlock.passedRuns,
                      total: activeBlock.totalRuns,
                    })
                  }})
                </span>
                <Badge
                  :variant="getBlockStatusBadge(activeBlock.status).variant"
                  class="font-mono text-[9px]"
                >
                  {{ getBlockTokenLabel(activeBlock) }}
                </Badge>
              </div>

              <div class="flex flex-col gap-1 rounded bg-muted/50 px-2 py-1.5">
                <div
                  v-if="activeBlock.previousSelector"
                  class="flex items-center justify-between gap-2 text-muted-foreground"
                >
                  <span class="shrink-0">
                    {{ $t('landing.heroBlockSelectorOldLabel') }}
                  </span>
                  <code class="truncate line-through">
                    {{ activeBlock.previousSelector }}
                  </code>
                </div>
                <div class="flex items-center justify-between gap-2">
                  <span class="shrink-0 text-muted-foreground">
                    {{ $t('landing.heroBlockSelectorLabel') }}
                  </span>
                  <code class="truncate text-foreground">
                    {{ activeBlock.selector }}
                  </code>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  data-testid="hero-block-simulate-pass-btn"
                  class="h-6 px-2 font-mono text-[10px]"
                  @click="simulateBlockPass"
                >
                  <Play data-icon="inline-start" />
                  <span>{{ $t('landing.heroBlockSimPassBtn') }}</span>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  data-testid="hero-block-simulate-heal-btn"
                  class="h-6 px-2 font-mono text-[10px]"
                  @click="simulateBlockHeal"
                >
                  <Wrench data-icon="inline-start" />
                  <span>{{ $t('landing.heroBlockSimHealBtn') }}</span>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  data-testid="hero-block-reset-btn"
                  class="ml-auto h-6 px-2 font-mono text-[10px]"
                  @click="resetBlockScores"
                >
                  <RotateCcw data-icon="inline-start" />
                  <span>{{ $t('landing.heroBlockResetBtn') }}</span>
                </Button>
              </div>
            </div>
          </div>

          <!-- Slide 3: Versioned Workflows -->
          <div
            v-else-if="slide.id === 'workflow'"
            class="flex flex-col gap-2 font-mono"
          >
            <div
              class="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2 text-[11px]"
            >
              <span class="truncate text-muted-foreground">
                {{ $t('landing.heroChainPromptLabel') }}
              </span>

              <div class="flex shrink-0 flex-wrap items-center gap-1.5">
                <Button
                  size="sm"
                  :variant="
                    activeWorkflowVersion === 'v1' ? 'destructive' : 'outline'
                  "
                  data-testid="hero-workflow-version-v1"
                  :data-active="activeWorkflowVersion === 'v1' || undefined"
                  class="h-6 px-2 font-mono text-[10px]"
                  @click="selectWorkflowVersion('v1')"
                >
                  {{
                    $t('landing.heroChainVersionV1', {
                      score: WORKFLOW_VERSION_SCORES.v1,
                    })
                  }}
                </Button>
                <Button
                  size="sm"
                  :variant="
                    activeWorkflowVersion === 'v2' ? 'default' : 'outline'
                  "
                  data-testid="hero-workflow-version-v2"
                  :data-active="activeWorkflowVersion === 'v2' || undefined"
                  class="h-6 px-2 font-mono text-[10px]"
                  @click="selectWorkflowVersion('v2')"
                >
                  {{
                    $t('landing.heroChainVersionV2', {
                      score: WORKFLOW_VERSION_SCORES.v2,
                    })
                  }}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  data-testid="hero-chain-run-btn"
                  class="h-6 px-2 font-mono text-[10px]"
                  @click="runWorkflowChain"
                >
                  <Play data-icon="inline-start" />
                  <span>{{ $t('landing.heroChainRunBtn') }}</span>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  data-testid="hero-chain-step-btn"
                  class="h-6 px-2 font-mono text-[10px]"
                  @click="stepWorkflowChain"
                >
                  <span>{{ $t('landing.heroChainStepBtn') }}</span>
                </Button>
              </div>
            </div>

            <div
              class="rounded bg-muted/50 px-2.5 py-1 text-[10px]"
              :class="
                activeWorkflowVersion === 'v1'
                  ? 'text-destructive'
                  : 'text-muted-foreground'
              "
            >
              {{
                activeWorkflowVersion === 'v1'
                  ? $t('landing.heroChainVersionSummaryV1')
                  : $t('landing.heroChainVersionSummaryV2')
              }}
            </div>

            <div class="flex flex-col gap-1">
              <div
                v-for="(node, nIdx) in chainSteps"
                :key="node.id"
                class="flex flex-col gap-1"
              >
                <button
                  type="button"
                  :data-testid="`hero-chain-node-${node.id}`"
                  :data-active="getChainNodeDisplay(nIdx).active || undefined"
                  class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border bg-card px-2.5 py-1.5 text-left transition-colors hover:border-foreground/30 data-active:bg-background"
                  :class="
                    getChainNodeDisplay(nIdx).error
                      ? 'border-destructive/60'
                      : 'data-active:border-primary/60'
                  "
                  @click="selectChainNode(nIdx)"
                >
                  <div class="flex min-w-0 flex-col gap-0.5">
                    <span
                      class="truncate text-[11px] font-medium text-foreground"
                    >
                      {{ nIdx + 1 }}. {{ node.title }}
                    </span>
                    <span
                      class="truncate text-[10px]"
                      :class="[
                        getChainNodeDisplay(nIdx).error
                          ? 'text-destructive'
                          : 'text-muted-foreground',
                        getChainNodeDisplay(nIdx).shimmering && 'shimmer',
                      ]"
                    >
                      {{ getChainNodeDisplay(nIdx).detail }}
                    </span>
                  </div>
                  <Badge
                    :variant="getChainNodeDisplay(nIdx).variant"
                    class="shrink-0 font-mono text-[9px]"
                  >
                    {{ getChainNodeDisplay(nIdx).label }}
                  </Badge>
                </button>

                <div
                  v-if="node.outputEdge"
                  class="flex items-center gap-1.5 px-3 text-[10px] text-muted-foreground"
                >
                  <ArrowDown class="size-2.5 shrink-0" />
                  <span>{{ $t('landing.heroChainOutPrefix') }}</span>
                  <code class="rounded bg-muted px-1 text-foreground">
                    {{ node.outputEdge }}
                  </code>
                </div>
              </div>
            </div>
          </div>

          <!-- Slide 4: Multi-Profile Safe Harness & Smart Job Pause -->
          <div v-else class="flex min-w-0 flex-col gap-2">
            <div class="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
              <button
                v-for="prof in harnessProfiles"
                :key="prof.id"
                type="button"
                :data-testid="`hero-harness-profile-${prof.id}`"
                :data-active="activeHarnessProfile === prof.id || undefined"
                class="flex min-w-0 cursor-pointer flex-col gap-1 rounded-md border border-border/70 bg-card p-2 text-left transition-colors hover:border-foreground/30 data-active:border-primary data-active:bg-background"
                @click="selectHarnessProfile(prof.id)"
              >
                <div class="flex min-w-0 items-center justify-between gap-1">
                  <span
                    class="truncate font-mono text-[10px] font-semibold text-foreground"
                  >
                    {{ prof.id }}
                  </span>
                  <Badge
                    :variant="prof.variant"
                    class="h-4 shrink-0 px-1 text-[8px]"
                  >
                    {{ prof.tag }}
                  </Badge>
                </div>
                <span
                  class="truncate font-mono text-[9px] text-muted-foreground"
                >
                  {{ prof.meta }}
                </span>
              </button>
            </div>

            <div class="grid min-w-0">
              <!-- Profile 1: finance-ops (Secrets Masking + Smart Pause Confirmation Gate) -->
              <div
                data-testid="hero-harness-panel-finance-ops"
                :inert="activeHarnessProfile !== 'finance-ops' || undefined"
                :aria-hidden="
                  activeHarnessProfile !== 'finance-ops' || undefined
                "
                class="col-start-1 row-start-1 flex min-w-0 flex-col gap-2 transition-opacity duration-200"
                :class="
                  activeHarnessProfile === 'finance-ops'
                    ? 'z-10 opacity-100'
                    : 'pointer-events-none invisible opacity-0'
                "
              >
                <Tool :open="true" class="min-w-0 bg-card/90">
                  <ToolHeader
                    type="workflow_run"
                    title="finance-ops · vendor.payout"
                    :state="harnessAiState"
                    class="px-3 py-2"
                  />
                  <div
                    class="flex min-w-0 flex-col gap-1 border-t border-border/60 px-3 py-2 font-mono text-[10px]"
                  >
                    <div class="truncate text-foreground">
                      {{ HARNESS_PAYLOAD_JSON }}
                    </div>
                    <div
                      class="flex min-w-0 items-center gap-1.5 text-muted-foreground"
                    >
                      <LockKeyhole class="size-3 shrink-0" />
                      <span class="truncate">
                        {{
                          $t('landing.heroHarnessSecretNote', {
                            ref: VAULT_VENDOR_REF,
                          })
                        }}
                      </span>
                    </div>
                  </div>
                </Tool>

                <Confirmation
                  data-testid="hero-harness-confirmation"
                  :approval="harnessApproval"
                  :state="harnessAiState"
                  class="min-w-0 gap-2 bg-card p-2.5"
                  :class="[
                    harnessGate === 'paused' && 'border-border',
                    harnessGate === 'approved' && 'border-primary/40',
                    harnessGate === 'denied' && 'border-destructive/50',
                  ]"
                >
                  <ConfirmationTitle
                    class="flex w-full min-w-0 flex-wrap items-center justify-between gap-2 text-xs font-medium text-foreground"
                  >
                    <span class="flex min-w-0 max-w-full items-start gap-1.5">
                      <ShieldAlert
                        v-if="harnessGate === 'paused'"
                        class="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
                      />
                      <Check
                        v-else-if="harnessGate === 'approved'"
                        class="mt-0.5 size-3.5 shrink-0 text-foreground"
                      />
                      <X
                        v-else
                        class="mt-0.5 size-3.5 shrink-0 text-destructive"
                      />
                      <span
                        class="min-w-0 leading-snug whitespace-normal break-words"
                        :class="{ shimmer: harnessGate === 'paused' }"
                      >
                        {{ $t('landing.heroHarnessConfirmTitle') }}
                      </span>
                    </span>
                    <div class="flex shrink-0 items-center gap-1">
                      <Badge
                        data-testid="hero-harness-job-status"
                        :variant="harnessBadge.variant"
                        class="shrink-0 font-mono text-[9px]"
                      >
                        {{ $t(harnessJobStatusKey) }}
                      </Badge>
                      <Badge
                        :variant="harnessBadge.variant"
                        class="shrink-0 font-mono text-[9px]"
                      >
                        {{
                          harnessBadge.labelKey ? $t(harnessBadge.labelKey) : ''
                        }}
                      </Badge>
                    </div>
                  </ConfirmationTitle>

                  <ConfirmationRequest>
                    <div
                      class="flex flex-wrap items-center justify-between gap-2"
                    >
                      <span class="text-[11px] text-muted-foreground">
                        {{ $t('landing.heroHarnessConfirmPrompt') }}
                      </span>
                      <ConfirmationActions>
                        <ConfirmationAction
                          size="sm"
                          data-testid="hero-harness-approve-btn"
                          class="h-6 px-2 text-[10px]"
                          @click="setHarnessDecision('approved')"
                        >
                          {{ $t('landing.bentoGateApproveBtn') }}
                        </ConfirmationAction>
                        <ConfirmationAction
                          size="sm"
                          variant="outline"
                          data-testid="hero-harness-deny-btn"
                          class="h-6 px-2 text-[10px]"
                          @click="setHarnessDecision('denied')"
                        >
                          {{ $t('landing.bentoGateDenyBtn') }}
                        </ConfirmationAction>
                      </ConfirmationActions>
                    </div>
                  </ConfirmationRequest>

                  <ConfirmationAccepted>
                    <div
                      class="flex flex-wrap items-center justify-between gap-2"
                    >
                      <span class="font-mono text-[10px] text-foreground">
                        {{ $t('landing.heroHarnessApprovedOut') }}
                      </span>
                      <ConfirmationAction
                        size="sm"
                        variant="ghost"
                        data-testid="hero-harness-reset-approved-btn"
                        class="h-6 px-2 text-[10px]"
                        @click="setHarnessDecision('paused')"
                      >
                        <RotateCcw data-icon="inline-start" />
                        <span>{{ $t('landing.bentoGateResetBtn') }}</span>
                      </ConfirmationAction>
                    </div>
                  </ConfirmationAccepted>

                  <ConfirmationRejected>
                    <div
                      class="flex flex-wrap items-center justify-between gap-2"
                    >
                      <span class="font-mono text-[10px] text-destructive">
                        {{ $t('landing.heroHarnessDeniedOut') }}
                      </span>
                      <ConfirmationAction
                        size="sm"
                        variant="ghost"
                        data-testid="hero-harness-reset-denied-btn"
                        class="h-6 px-2 text-[10px]"
                        @click="setHarnessDecision('paused')"
                      >
                        <RotateCcw data-icon="inline-start" />
                        <span>{{ $t('landing.bentoGateResetBtn') }}</span>
                      </ConfirmationAction>
                    </div>
                  </ConfirmationRejected>
                </Confirmation>
              </div>

              <!-- Profile 2: ops-us-01 (Cross-Profile Boundary Enforcement) -->
              <div
                data-testid="hero-harness-panel-ops-us-01"
                :inert="activeHarnessProfile !== 'ops-us-01' || undefined"
                :aria-hidden="activeHarnessProfile !== 'ops-us-01' || undefined"
                class="col-start-1 row-start-1 flex min-w-0 flex-col gap-2 transition-opacity duration-200"
                :class="
                  activeHarnessProfile === 'ops-us-01'
                    ? 'z-10 opacity-100'
                    : 'pointer-events-none invisible opacity-0'
                "
              >
                <Tool :open="true" class="min-w-0 bg-card/90">
                  <ToolHeader
                    type="browser_interact"
                    title="ops-us-01 · portal.sync.v2"
                    state="output-available"
                    class="px-3 py-2"
                  />
                  <div
                    class="flex min-w-0 flex-col gap-1 border-t border-border/60 px-3 py-2 font-mono text-[10px]"
                  >
                    <div class="truncate text-foreground">
                      {"profile":"ops-us-01","dir":"~/.operon/profiles/ops-us-01"}
                    </div>
                    <div class="text-muted-foreground">
                      {{ $t('landing.heroHarnessProfile2Scope') }}
                    </div>
                  </div>
                </Tool>

                <div
                  class="min-w-0 rounded-md border border-border bg-card p-3 font-mono text-[10px] text-foreground"
                >
                  {{ $t('landing.heroHarnessProfile2Out') }}
                </div>
              </div>

              <!-- Profile 3: eu-vendor-02 (Fail-Closed Proxy Guard) -->
              <div
                data-testid="hero-harness-panel-eu-vendor-02"
                :inert="activeHarnessProfile !== 'eu-vendor-02' || undefined"
                :aria-hidden="
                  activeHarnessProfile !== 'eu-vendor-02' || undefined
                "
                class="col-start-1 row-start-1 flex min-w-0 flex-col gap-2 transition-opacity duration-200"
                :class="
                  activeHarnessProfile === 'eu-vendor-02'
                    ? 'z-10 opacity-100'
                    : 'pointer-events-none invisible opacity-0'
                "
              >
                <Tool :open="true" class="min-w-0 bg-card/90">
                  <ToolHeader
                    type="browser_launch"
                    title="eu-vendor-02 · proxy_probe"
                    state="output-error"
                    class="px-3 py-2"
                  />
                  <div
                    class="flex min-w-0 flex-col gap-1 border-t border-border/60 px-3 py-2 font-mono text-[10px]"
                  >
                    <div class="truncate text-destructive">
                      {"profile":"eu-vendor-02","status":"ERR_PROXY_TIMEOUT"}
                    </div>
                    <div class="text-muted-foreground">
                      {{ $t('landing.heroHarnessProfile3Scope') }}
                    </div>
                  </div>
                </Tool>

                <div
                  class="min-w-0 rounded-md border border-destructive/50 bg-card p-3 font-mono text-[10px] text-destructive"
                >
                  {{ $t('landing.heroHarnessProfile3Out') }}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </CardContent>
  </SpotlightCard>
</template>
