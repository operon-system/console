<script lang="ts" setup>
import type { QuizResponseInput } from '@operon/quiz-core';

import type { PlayQuestionItem } from '../utils/session';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { confirm, EmptyState, Page } from '@operon/common-ui';
import { preferences } from '@operon/preferences';

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  CodeBlock,
  CodeBlockContent,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Progress,
  Skeleton,
  toast,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CheckSquare,
  CircleDot,
  Clock,
  Flag,
  LayoutGrid,
  MessageSquareWarning,
  RotateCcw,
  Volume2,
  VolumeX,
  XCircle,
} from '@lucide/vue';

import InlineCodeText from '../components/InlineCodeText.vue';
import QuizVoiceGuideDialog from '../components/QuizVoiceGuideDialog.vue';
import { $t } from '../locales';
import { useQuizStore } from '../stores/quiz';
import {
  buildPlaySession,
  buildPlaySessionStorageKey,
  clearPlaySession,
  formatElapsedTimer,
  isDisplayedAnswerCorrect,
  isDisplayedOptionCorrect,
  loadPlaySession,
  parsePlaySessionOptions,
  savePlaySession,
  toOriginalIndices,
} from '../utils/session';
import {
  isSoundEnabled,
  playComplete,
  playCorrect,
  playNext,
  playSelect,
  playWrong,
  toggleSound,
} from '../utils/sound';
import { isSpeechSupported, speakText, stopSpeech } from '../utils/speech';

defineOptions({ name: 'QuizPlayView' });

const route = useRoute();
const router = useRouter();
const store = useQuizStore();

const quizId = computed(() => String(route.params.id ?? ''));
const mode = computed<'review_mistakes' | 'solo'>(() =>
  route.query.mode === 'review_mistakes' ? 'review_mistakes' : 'solo',
);
const sessionOptions = computed(() => parsePlaySessionOptions(route.query));
const sessionStorageKey = computed(() =>
  buildPlaySessionStorageKey(quizId.value, mode.value, sessionOptions.value),
);

const sessionItems = ref<PlayQuestionItem[]>([]);
const totalAvailable = ref(0);
const currentIndex = ref(0);
const selectedMap = ref<Record<string, number[]>>({});
const checkedMap = ref<Record<string, boolean>>({});
const flaggedMap = ref<Record<string, boolean>>({});
const showGrid = ref(false);
const speaking = ref(false);
const speechAvailable = isSpeechSupported();
const isExamMode = computed(() => Boolean(sessionOptions.value.examMode));
const questionStartedAt = ref(Date.now());
const runStartedAt = ref(Date.now());
const responseMsMap = ref<Record<string, number>>({});
const submitting = ref(false);
const loading = ref(true);
const quizNotFound = ref(false);
const soundEnabled = ref(isSoundEnabled());
const voiceGuideOpen = ref(false);
const loadError = ref<null | string>(null);
const submitError = ref<null | string>(null);
const nowTick = ref(Date.now());
const countdownMinutes = ref(0);
let timeUpNotified = false;
let timerInterval: null | ReturnType<typeof setInterval> = null;

const COUNTDOWN_PRESETS = [0, 5, 10, 15, 30, 45] as const;

const elapsedMs = computed(() =>
  Math.max(0, nowTick.value - runStartedAt.value),
);
const remainingMs = computed(() =>
  countdownMinutes.value > 0
    ? Math.max(0, countdownMinutes.value * 60_000 - elapsedMs.value)
    : 0,
);
const isTimeLow = computed(
  () =>
    countdownMinutes.value > 0 &&
    remainingMs.value > 0 &&
    remainingMs.value <= 60_000,
);
const isTimeUp = computed(
  () => countdownMinutes.value > 0 && remainingMs.value === 0,
);
const timerDisplay = computed(() =>
  countdownMinutes.value > 0
    ? formatElapsedTimer(remainingMs.value)
    : formatElapsedTimer(elapsedMs.value),
);

function setTimerMode(minutes: number) {
  countdownMinutes.value = minutes;
  timeUpNotified = false;
  if (minutes > 0) {
    runStartedAt.value = Date.now();
    nowTick.value = Date.now();
  }
}

function startTimer() {
  if (timerInterval !== null) clearInterval(timerInterval);
  nowTick.value = Date.now();
  timerInterval = setInterval(() => {
    nowTick.value = Date.now();
    if (
      countdownMinutes.value > 0 &&
      !timeUpNotified &&
      nowTick.value - runStartedAt.value >= countdownMinutes.value * 60_000
    ) {
      timeUpNotified = true;
      toast.warning($t('quiz.timerUpTitle'), {
        description: $t('quiz.timerUpDesc'),
      });
    }
  }, 1000);
}

function stopTimer() {
  if (timerInterval !== null) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

const currentItem = computed(() => sessionItems.value[currentIndex.value]);
const currentQuestion = computed(() => currentItem.value?.question);
const isMultiSelect = computed(
  () =>
    currentQuestion.value?.questionType === 'multi' ||
    currentQuestion.value?.questionType === 'survey',
);
const selectionHint = computed(() => {
  const type = currentQuestion.value?.questionType;
  if (type === 'multi') return $t('quiz.hintMulti');
  if (type === 'survey') return $t('quiz.hintSurvey');
  return $t('quiz.hintSingle');
});
function optionLetter(idx: number): string {
  return String.fromCodePoint(65 + idx);
}
const displayOptions = computed(() => {
  const item = currentItem.value;
  if (!item) return [];
  return item.optionOrder.map(
    (origIdx) => item.question.options[origIdx] ?? '',
  );
});
const useTwoColumns = computed(() => {
  const opts = displayOptions.value;
  return opts.length >= 3 && opts.every((opt) => opt.length <= 24);
});
const isChecked = computed(() =>
  currentQuestion.value
    ? Boolean(checkedMap.value[currentQuestion.value.id])
    : false,
);
const currentSelected = computed(() =>
  currentQuestion.value
    ? (selectedMap.value[currentQuestion.value.id] ?? [])
    : [],
);
const isCurrentCorrect = computed(() => {
  const item = currentItem.value;
  if (!item) return false;
  return isDisplayedAnswerCorrect(item, currentSelected.value);
});
const hintOpen = ref(false);
const currentHint = computed(() => currentQuestion.value?.hint ?? '');
const currentAnalogy = computed(() => currentQuestion.value?.analogy ?? '');
const currentTrace = computed(() => currentQuestion.value?.trace ?? []);
const wrongOptionNotes = computed(() => {
  const item = currentItem.value;
  if (!item) return [];
  const map = item.question.optionExplanations ?? {};
  return currentSelected.value
    .filter((displayIdx) => !isDisplayedOptionCorrect(item, displayIdx))
    .map((displayIdx) => {
      const origIdx = item.optionOrder[displayIdx] ?? displayIdx;
      const note = map[String(origIdx)] ?? map[String(displayIdx)];
      return note ? { idx: displayIdx, note } : null;
    })
    .filter((v): v is { idx: number; note: string } => v !== null);
});
watch(currentIndex, () => {
  hintOpen.value = false;
});
const progressPct = computed(() => {
  if (sessionItems.value.length === 0) return 0;
  return Math.round(
    ((currentIndex.value + 1) / sessionItems.value.length) * 100,
  );
});
const liveScore = computed(() => {
  let correct = 0;
  let wrong = 0;
  for (const item of sessionItems.value) {
    if (!checkedMap.value[item.question.id]) continue;
    const selected = selectedMap.value[item.question.id] ?? [];
    if (isDisplayedAnswerCorrect(item, selected)) {
      correct += 1;
    } else {
      wrong += 1;
    }
  }
  return { correct, wrong };
});

function goPrevious() {
  if (currentIndex.value <= 0) return;
  currentIndex.value -= 1;
  persistSession();
  scrollPageToTop();
}

function onToggleSound() {
  soundEnabled.value = toggleSound();
}

function toggleFlagCurrent() {
  const q = currentQuestion.value;
  if (!q) return;
  flaggedMap.value[q.id] = !flaggedMap.value[q.id];
  persistSession();
}

function jumpToQuestion(idx: number) {
  if (idx < 0 || idx >= sessionItems.value.length) return;
  stopSpeech();
  speaking.value = false;
  currentIndex.value = idx;
  questionStartedAt.value = Date.now();
  showGrid.value = false;
  persistSession();
  scrollPageToTop();
}

function toggleReadAloud() {
  if (speaking.value) {
    stopSpeech();
    speaking.value = false;
    return;
  }
  const q = currentQuestion.value;
  if (!q) return;
  const optsText = displayOptions.value
    .map((o, i) => `${optionLetter(i)}. ${o}`)
    .join('. ');
  const lang = preferences.app.locale === 'vi-VN' ? 'vi-VN' : 'en-US';
  speaking.value = speakText(
    `${q.question}. ${optsText}`,
    lang,
    () => {
      speaking.value = false;
    },
    {
      onError: () => {
        toast.info($t('quiz.readAloudFailed'), {
          action: {
            label: $t('quiz.voiceGuideBtn'),
            onClick: () => {
              voiceGuideOpen.value = true;
            },
          },
          duration: 8000,
        });
      },
      onMissingVoice: (targetLang) => {
        if (targetLang.toLowerCase().startsWith('vi')) {
          toast.info($t('quiz.readAloudNoVoice'), {
            action: {
              label: $t('quiz.voiceGuideBtn'),
              onClick: () => {
                voiceGuideOpen.value = true;
              },
            },
            duration: 8000,
          });
        }
      },
    },
  );
}

async function reportCurrentQuestion() {
  const q = currentQuestion.value;
  if (!q) return;
  const report = [
    `Quiz ID: ${quizId.value}`,
    `Quiz: ${store.activeQuiz?.title ?? ''}`,
    `Question #${currentIndex.value + 1}: ${q.question}`,
    `Options: ${q.options.join(' | ')}`,
  ].join('\n');
  try {
    await navigator.clipboard?.writeText(report);
    toast.success($t('quiz.reportCopiedMsg'));
  } catch {
    toast.info(report);
  }
}

function gridButtonClass(item: PlayQuestionItem, idx: number): string {
  const qid = item.question.id;
  const isActive = idx === currentIndex.value;
  const isFlagged = Boolean(flaggedMap.value[qid]);
  const isDone = Boolean(checkedMap.value[qid]);
  const hasAnswer = (selectedMap.value[qid]?.length ?? 0) > 0;
  let stateClass =
    'bg-background border-border hover:bg-accent text-muted-foreground';
  if (!isExamMode.value && isDone) {
    stateClass = isDisplayedAnswerCorrect(item, selectedMap.value[qid] ?? [])
      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
      : 'bg-destructive/15 border-destructive/60 text-destructive';
  } else if (hasAnswer) {
    stateClass = 'bg-primary/15 border-primary/50 text-primary';
  }
  return cn(
    'relative flex h-8 min-w-8 items-center justify-center rounded-md border text-xs font-medium tabular-nums transition-colors',
    isActive && 'ring-offset-background ring-primary ring-2 ring-offset-1',
    stateClass,
    isFlagged && 'border-amber-500/80',
  );
}

function scrollPageToTop() {
  const scroller = document.querySelector<HTMLElement>(
    '[data-layout-region="page-content"]',
  );
  if (!scroller) return;
  const reduceMotion = globalThis.matchMedia?.(
    '(prefers-reduced-motion: reduce)',
  ).matches;
  scroller.scrollTo({
    behavior: reduceMotion ? 'auto' : 'smooth',
    top: 0,
  });
}

function persistSession() {
  if (sessionItems.value.length === 0) return;
  savePlaySession(sessionStorageKey.value, {
    checkedMap: checkedMap.value,
    currentIndex: currentIndex.value,
    elapsedMs: Date.now() - runStartedAt.value,
    flaggedMap: flaggedMap.value,
    items: sessionItems.value,
    responseMsMap: responseMsMap.value,
    selectedMap: selectedMap.value,
    totalAvailable: totalAvailable.value,
  });
}

function selectOption(optIdx: number) {
  const q = currentQuestion.value;
  if (!q || isChecked.value) return;

  if (q.questionType === 'multi') {
    const existing = selectedMap.value[q.id] ?? [];
    selectedMap.value[q.id] = existing.includes(optIdx)
      ? existing.filter((x) => x !== optIdx)
      : [...existing, optIdx];
    playSelect();
    persistSession();
    return;
  }
  selectedMap.value[q.id] = [optIdx];
  playSelect();
  persistSession();
}

function checkCurrent() {
  const item = currentItem.value;
  const q = currentQuestion.value;
  if (!item || !q || currentSelected.value.length === 0) return;
  responseMsMap.value[q.id] = Math.max(
    100,
    Date.now() - questionStartedAt.value,
  );
  checkedMap.value[q.id] = true;
  if (isDisplayedAnswerCorrect(item, currentSelected.value)) {
    playCorrect();
  } else {
    playWrong();
  }
  persistSession();
}

async function submitSessionNow() {
  submitting.value = true;
  submitError.value = null;
  try {
    const answers: QuizResponseInput[] = sessionItems.value.map((item) => ({
      questionId: item.question.id,
      responseMs: responseMsMap.value[item.question.id] ?? 0,
      selectedIndices: toOriginalIndices(
        selectedMap.value[item.question.id] ?? [],
        item.optionOrder,
      ),
    }));
    await store.submitAttempt(
      quizId.value,
      mode.value,
      Date.now() - runStartedAt.value,
      answers,
    );
  } catch (error) {
    submitError.value = error instanceof Error ? error.message : String(error);
    return;
  } finally {
    submitting.value = false;
  }
  clearPlaySession(sessionStorageKey.value);
  stopTimer();
  stopSpeech();
  playComplete();
  const resultsQuery: Record<string, string> = {};
  if (typeof route.query.count === 'string') {
    resultsQuery.count = route.query.count;
  }
  if (typeof route.query.shuffle === 'string') {
    resultsQuery.shuffle = route.query.shuffle;
  }
  void router.push({
    name: 'QuizResults',
    params: { id: quizId.value },
    query: Object.keys(resultsQuery).length > 0 ? resultsQuery : undefined,
  });
}

async function advanceOrFinish() {
  stopSpeech();
  speaking.value = false;
  if (currentIndex.value + 1 < sessionItems.value.length) {
    playNext();
    currentIndex.value += 1;
    questionStartedAt.value = Date.now();
    persistSession();
    scrollPageToTop();
    return;
  }

  if (isExamMode.value) {
    const unanswered = sessionItems.value.filter(
      (item) => (selectedMap.value[item.question.id]?.length ?? 0) === 0,
    ).length;
    if (unanswered > 0) {
      let confirmed = false;
      await confirm({
        beforeClose: ({ isConfirm }) => {
          confirmed = Boolean(isConfirm);
          return true;
        },
        cancelText: $t('common.cancel'),
        confirmText: $t('quiz.submitExam'),
        content: $t('quiz.unansweredConfirmDesc', { count: unanswered }),
        icon: 'warning',
        title: $t('quiz.unansweredConfirmTitle'),
      }).catch(() => {});
      if (!confirmed) return;
    }
  }
  await submitSessionNow();
}

function handleKeydown(event: KeyboardEvent) {
  const q = currentQuestion.value;
  if (!q || event.metaKey || event.ctrlKey || event.altKey) return;
  const target = event.target as HTMLElement | null;
  if (
    target &&
    (['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName) ||
      target.isContentEditable)
  ) {
    return;
  }
  if (['1', '2', '3', '4', '5'].includes(event.key)) {
    const idx = Number.parseInt(event.key, 10) - 1;
    if (idx < q.options.length) {
      selectOption(idx);
    }
    return;
  }
  const letterIdx = ['a', 'b', 'c', 'd', 'e'].indexOf(event.key.toLowerCase());
  if (letterIdx !== -1 && letterIdx < q.options.length) {
    selectOption(letterIdx);
    return;
  }
  if (event.key === 'ArrowLeft') {
    if (currentIndex.value > 0) goPrevious();
    return;
  }
  if (event.key === 'ArrowRight') {
    if ((isChecked.value || isExamMode.value) && !submitting.value) {
      void advanceOrFinish();
    }
    return;
  }
  if (event.key === 'Enter') {
    if (target && ['A', 'BUTTON'].includes(target.tagName)) {
      return;
    }
    if (isExamMode.value && !submitting.value) {
      void advanceOrFinish();
    } else if (!isChecked.value && currentSelected.value.length > 0) {
      checkCurrent();
    } else if (isChecked.value && !submitting.value) {
      void advanceOrFinish();
    }
  }
}

onMounted(async () => {
  window.addEventListener('keydown', handleKeydown);
  loading.value = true;
  quizNotFound.value = false;
  try {
    const detail = await store.openQuiz(quizId.value);
    if (!detail) {
      quizNotFound.value = true;
      return;
    }
    let rawQuestions =
      mode.value === 'review_mistakes' ||
      sessionOptions.value.source === 'mistakes'
        ? await store.loadMistakes(quizId.value)
        : detail.questions;
    const topicFilter =
      typeof route.query.topic === 'string' ? route.query.topic.trim() : '';
    if (topicFilter) {
      rawQuestions = rawQuestions.filter((q) => q.topic === topicFilter);
    }
    if (
      mode.value !== 'review_mistakes' &&
      sessionOptions.value.source === 'unseen'
    ) {
      const answeredIds = await store.getAnsweredQuestionIds(quizId.value);
      const unseen = rawQuestions.filter((q) => !answeredIds.has(q.id));
      const seen = rawQuestions.filter((q) => answeredIds.has(q.id));
      rawQuestions = [...unseen, ...seen];
    }
    if (sessionOptions.value.limitMinutes) {
      countdownMinutes.value = sessionOptions.value.limitMinutes;
    }
    const restored = topicFilter
      ? null
      : loadPlaySession(sessionStorageKey.value, rawQuestions);
    if (restored) {
      sessionItems.value = restored.items;
      totalAvailable.value = restored.totalAvailable;
      currentIndex.value = restored.currentIndex;
      selectedMap.value = restored.selectedMap;
      checkedMap.value = restored.checkedMap;
      flaggedMap.value = restored.flaggedMap;
      responseMsMap.value = restored.responseMsMap;
      runStartedAt.value = Date.now() - restored.elapsedMs;
      questionStartedAt.value = Date.now();
      startTimer();
      return;
    }
    totalAvailable.value = rawQuestions.length;
    sessionItems.value =
      mode.value === 'review_mistakes'
        ? buildPlaySession(rawQuestions, { shuffle: false })
        : buildPlaySession(rawQuestions, sessionOptions.value);
    runStartedAt.value = Date.now();
    questionStartedAt.value = Date.now();
    startTimer();
    persistSession();
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : String(error);
  } finally {
    loading.value = false;
  }
});

onBeforeUnmount(() => {
  stopTimer();
  stopSpeech();
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <Page
    content-class="mx-auto flex min-h-0 w-full max-w-2xl md:max-w-3xl flex-1 flex-col gap-3 p-3 sm:gap-4 sm:p-4"
    scrollable
  >
    <template #header-left>
      <Button
        size="sm"
        variant="ghost"
        class="-ml-2 min-h-9"
        @click="router.push({ name: 'QuizIndex' })"
      >
        <ArrowLeft data-icon="inline-start" />
        <span>{{ $t('quiz.backToLibrary') }}</span>
      </Button>
    </template>

    <template #header-right>
      <DropdownMenu v-if="!loading && sessionItems.length > 0">
        <DropdownMenuTrigger as-child>
          <Button
            type="button"
            variant="outline"
            size="sm"
            class="h-9 shrink-0 gap-1.5 font-mono text-xs tabular-nums"
            :class="
              (isTimeLow || isTimeUp) &&
              'border-destructive/60 text-destructive'
            "
            data-testid="quiz-play-timer"
            :aria-label="$t('quiz.timerModeLabel')"
          >
            <Clock class="size-3.5" />
            <span>{{ timerDisplay }}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="w-44">
          <DropdownMenuLabel class="text-xs">
            {{ $t('quiz.timerModeLabel') }}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            v-for="mins in COUNTDOWN_PRESETS"
            :key="mins"
            class="justify-between text-xs"
            @select="setTimerMode(mins)"
          >
            <span>
              {{
                mins === 0
                  ? $t('quiz.timerStopwatch')
                  : $t('quiz.timerMinutes', { minutes: mins })
              }}
            </span>
            <Check v-if="countdownMinutes === mins" class="size-3.5" />
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-9 shrink-0 touch-manipulation"
        :aria-label="soundEnabled ? $t('quiz.soundOn') : $t('quiz.soundOff')"
        :aria-pressed="soundEnabled"
        :title="soundEnabled ? $t('quiz.soundOn') : $t('quiz.soundOff')"
        @click="onToggleSound"
      >
        <Volume2 v-if="soundEnabled" />
        <VolumeX v-else class="text-muted-foreground" />
      </Button>
      <Badge
        v-if="
          !loading &&
          sessionItems.length > 0 &&
          mode !== 'review_mistakes' &&
          sessionOptions.shuffle
        "
        variant="secondary"
        class="hidden shrink-0 sm:inline-flex"
      >
        {{
          $t('quiz.randomModeBadge', {
            count: sessionItems.length,
            total: totalAvailable,
          })
        }}
      </Badge>
      <Badge variant="outline" class="hidden shrink-0 md:inline-flex">
        {{
          mode === 'review_mistakes'
            ? $t('quiz.reviewMistakes')
            : isExamMode
              ? $t('quiz.examBadge')
              : $t('quiz.playSolo')
        }}
      </Badge>
    </template>

    <Card v-if="loading" class="gap-4 py-5 sm:py-6">
      <CardHeader class="gap-3 px-4 sm:px-6">
        <div class="flex items-center justify-between gap-2">
          <Skeleton class="h-4 w-40" />
          <Skeleton class="h-4 w-20" />
        </div>
        <Skeleton class="h-2 w-full" />
        <Skeleton class="mt-2 h-7 w-4/5" />
      </CardHeader>
      <CardContent class="flex flex-col gap-3 px-4 sm:px-6">
        <Skeleton class="h-14 w-full" />
        <Skeleton class="h-14 w-full" />
        <Skeleton class="h-14 w-full" />
        <Skeleton class="h-14 w-full" />
      </CardContent>
    </Card>

    <div
      v-else-if="loadError"
      class="flex flex-1 flex-col gap-3 rounded-xl border border-border/70 bg-card p-6"
    >
      <Alert variant="destructive">
        <XCircle />
        <AlertTitle>{{ $t('quiz.loadFailed') }}</AlertTitle>
        <AlertDescription>{{ loadError }}</AlertDescription>
      </Alert>
      <Button
        size="sm"
        variant="outline"
        class="self-start"
        @click="router.push({ name: 'QuizIndex' })"
      >
        <RotateCcw data-icon="inline-start" />
        <span>{{ $t('quiz.backToLibrary') }}</span>
      </Button>
    </div>

    <div
      v-else-if="quizNotFound"
      class="flex flex-1 items-center justify-center rounded-xl border border-border/70 bg-card p-6"
    >
      <EmptyState :title="$t('quiz.quizNotFound')">
        <Button
          size="sm"
          variant="outline"
          @click="router.push({ name: 'QuizIndex' })"
        >
          <RotateCcw data-icon="inline-start" />
          <span>{{ $t('quiz.backToLibrary') }}</span>
        </Button>
      </EmptyState>
    </div>

    <div
      v-else-if="sessionItems.length === 0"
      class="flex flex-1 items-center justify-center rounded-xl border border-border/70 bg-card p-6"
    >
      <EmptyState :title="$t('quiz.noMistakesLeft')">
        <Button
          size="sm"
          variant="outline"
          @click="router.push({ name: 'QuizIndex' })"
        >
          <RotateCcw data-icon="inline-start" />
          <span>{{ $t('quiz.backToLibrary') }}</span>
        </Button>
      </EmptyState>
    </div>

    <Card
      v-else-if="currentQuestion && currentItem"
      class="min-w-0 shrink-0 gap-0 overflow-visible py-0"
    >
      <Transition
        mode="out-in"
        enter-active-class="transition duration-200 ease-out motion-reduce:transition-none"
        enter-from-class="translate-x-2 opacity-0"
        enter-to-class="translate-x-0 opacity-100"
        leave-active-class="transition duration-100 ease-in motion-reduce:transition-none"
        leave-from-class="translate-x-0 opacity-100"
        leave-to-class="-translate-x-2 opacity-0"
      >
        <div :key="currentQuestion.id" class="flex min-w-0 flex-col">
          <CardHeader class="flex min-w-0 flex-col gap-2.5 p-4 sm:gap-3 sm:p-6">
            <div
              class="flex w-full min-w-0 items-center justify-between gap-2 text-xs text-muted-foreground sm:text-sm"
            >
              <span class="min-w-0 truncate">{{
                store.activeQuiz?.title
              }}</span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                class="h-7 shrink-0 gap-1 px-2 text-xs font-medium tabular-nums"
                :aria-expanded="showGrid"
                data-testid="quiz-grid-toggle"
                @click="showGrid = !showGrid"
              >
                <LayoutGrid class="size-3.5" />
                <span>
                  {{
                    $t('quiz.questionProgress', {
                      current: currentIndex + 1,
                      total: sessionItems.length,
                    })
                  }}
                </span>
              </Button>
            </div>
            <div
              v-if="showGrid"
              class="flex flex-wrap gap-1.5 rounded-lg border border-border/70 bg-muted/20 p-2"
              data-testid="quiz-question-grid"
            >
              <button
                v-for="(item, idx) in sessionItems"
                :key="item.question.id"
                type="button"
                :class="gridButtonClass(item, idx)"
                @click="jumpToQuestion(idx)"
              >
                {{ idx + 1 }}
                <span
                  v-if="flaggedMap[item.question.id]"
                  class="absolute -top-1 -right-1 size-2 rounded-full bg-amber-500"
                ></span>
              </button>
            </div>
            <Progress :model-value="progressPct" />
            <CardTitle
              class="w-full min-w-0 pt-1.5 text-base leading-relaxed break-words [overflow-wrap:anywhere] sm:pt-2 sm:text-xl sm:leading-snug"
            >
              <InlineCodeText :text="currentQuestion.question" />
            </CardTitle>
          </CardHeader>

          <CardContent
            class="flex flex-col gap-3.5 p-4 pt-0 sm:gap-4 sm:p-6 sm:pt-0"
          >
            <CodeBlock
              v-if="
                currentQuestion.mediaType === 'code' &&
                currentQuestion.mediaContent
              "
              size="sm"
            >
              <CodeBlockContent wrap class="text-xs sm:text-sm">
                {{ currentQuestion.mediaContent }}
              </CodeBlockContent>
            </CodeBlock>

            <img
              v-else-if="
                currentQuestion.mediaType === 'image_data' &&
                currentQuestion.mediaContent
              "
              :src="currentQuestion.mediaContent"
              :alt="$t('quiz.questionAttachmentAlt')"
              class="mx-auto max-h-48 w-auto rounded-xl border border-border bg-slate-50 object-contain p-2 dark:bg-slate-200/95 sm:max-h-64"
            />

            <div class="flex flex-wrap items-center justify-between gap-2">
              <Badge
                :variant="isMultiSelect ? 'secondary' : 'outline'"
                class="gap-1.5 text-xs font-medium"
              >
                <CheckSquare v-if="isMultiSelect" class="size-3.5" />
                <CircleDot v-else class="size-3.5" />
                <span>{{ selectionHint }}</span>
              </Badge>
              <div class="ml-auto flex shrink-0 items-center gap-1">
                <div
                  v-if="
                    !isExamMode &&
                    (liveScore.correct > 0 || liveScore.wrong > 0)
                  "
                  class="mr-1 flex items-center gap-1.5 text-xs font-medium tabular-nums"
                  data-testid="quiz-live-score"
                >
                  <span
                    class="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400"
                  >
                    <CheckCircle2 class="size-3.5" />
                    {{ liveScore.correct }}
                  </span>
                  <span class="inline-flex items-center gap-1 text-destructive">
                    <XCircle class="size-3.5" />
                    {{ liveScore.wrong }}
                  </span>
                </div>
                <Button
                  v-if="speechAvailable"
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  class="size-8"
                  :aria-label="
                    speaking ? $t('quiz.stopReading') : $t('quiz.readAloud')
                  "
                  :title="
                    speaking ? $t('quiz.stopReading') : $t('quiz.readAloud')
                  "
                  data-testid="quiz-read-aloud-btn"
                  @click="toggleReadAloud"
                >
                  <VolumeX v-if="speaking" class="size-4 text-primary" />
                  <Volume2 v-else class="size-4 text-muted-foreground" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  class="size-8"
                  :class="
                    flaggedMap[currentQuestion.id]
                      ? 'text-amber-500'
                      : 'text-muted-foreground'
                  "
                  :aria-label="$t('quiz.flagQuestion')"
                  :aria-pressed="Boolean(flaggedMap[currentQuestion.id])"
                  :title="$t('quiz.flagQuestion')"
                  data-testid="quiz-flag-btn"
                  @click="toggleFlagCurrent"
                >
                  <Flag class="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  class="size-8 text-muted-foreground hover:text-foreground"
                  :aria-label="$t('quiz.reportQuestion')"
                  :title="$t('quiz.reportQuestion')"
                  data-testid="quiz-report-btn"
                  @click="reportCurrentQuestion"
                >
                  <MessageSquareWarning class="size-4" />
                </Button>
              </div>
            </div>

            <div v-if="currentHint && !isChecked" class="flex flex-col gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                class="w-fit -ml-1 h-8 px-2 text-muted-foreground"
                data-testid="quiz-hint-btn"
                @click="hintOpen = !hintOpen"
              >
                {{ hintOpen ? $t('quiz.hideHint') : $t('quiz.showHint') }}
              </Button>
              <div
                v-if="hintOpen"
                class="rounded-lg border border-dashed border-primary/40 bg-primary/5 px-3 py-2 text-sm text-foreground"
                data-testid="quiz-hint-box"
              >
                {{ currentHint }}
              </div>
            </div>

            <div
              :class="
                useTwoColumns
                  ? 'grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3'
                  : 'flex flex-col gap-2.5 sm:gap-3'
              "
            >
              <Button
                v-for="(option, optIdx) in displayOptions"
                :key="`${currentQuestion.id}-${optIdx}`"
                type="button"
                variant="outline"
                :aria-disabled="isChecked"
                :aria-pressed="currentSelected.includes(optIdx)"
                :class="
                  cn(
                    'h-auto min-h-13 w-full justify-start gap-3 px-3.5 py-3 text-left whitespace-normal touch-manipulation active:scale-[0.99] sm:min-h-14 sm:px-4 sm:py-3.5',
                    isChecked && 'cursor-default hover:bg-transparent',
                    !isChecked &&
                      currentSelected.includes(optIdx) &&
                      'border-primary bg-primary/10 text-foreground ring-2 ring-primary/30 hover:bg-primary/10',
                    isChecked &&
                      isDisplayedOptionCorrect(currentItem, optIdx) &&
                      'border-emerald-500 bg-emerald-500/10 text-foreground ring-1 ring-emerald-500/30 hover:bg-emerald-500/10',
                    isChecked &&
                      currentSelected.includes(optIdx) &&
                      !isDisplayedOptionCorrect(currentItem, optIdx) &&
                      'border-destructive bg-destructive/10 text-foreground ring-1 ring-destructive/30 hover:bg-destructive/10',
                  )
                "
                @click="selectOption(optIdx)"
              >
                <span
                  aria-hidden="true"
                  :class="
                    cn(
                      'flex size-5 shrink-0 items-center justify-center border-2 transition-colors',
                      isMultiSelect ? 'rounded-md' : 'rounded-full',
                      currentSelected.includes(optIdx)
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-muted-foreground/40 bg-background',
                      isChecked &&
                        isDisplayedOptionCorrect(currentItem, optIdx) &&
                        'border-emerald-600 bg-emerald-600 text-white',
                      isChecked &&
                        currentSelected.includes(optIdx) &&
                        !isDisplayedOptionCorrect(currentItem, optIdx) &&
                        'border-destructive bg-destructive text-white',
                    )
                  "
                >
                  <Check
                    v-if="
                      (isMultiSelect && currentSelected.includes(optIdx)) ||
                      (isChecked &&
                        isDisplayedOptionCorrect(currentItem, optIdx))
                    "
                    class="size-3.5 stroke-[3]"
                  />
                  <span
                    v-else-if="
                      !isMultiSelect && currentSelected.includes(optIdx)
                    "
                    class="size-2 rounded-full bg-current"
                  ></span>
                </span>
                <Badge
                  variant="outline"
                  :class="
                    cn(
                      'size-7 shrink-0 justify-center font-mono text-xs font-semibold sm:size-8 sm:text-sm',
                      currentSelected.includes(optIdx) &&
                        !isChecked &&
                        'border-primary/60 bg-primary/15 text-primary',
                      isChecked &&
                        isDisplayedOptionCorrect(currentItem, optIdx) &&
                        'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
                    )
                  "
                >
                  {{ optionLetter(optIdx) }}
                </Badge>
                <span
                  class="min-w-0 flex-1 text-base leading-snug break-words [overflow-wrap:anywhere] sm:text-lg"
                  ><InlineCodeText :text="option"
                /></span>
              </Button>
            </div>

            <Alert
              v-if="isChecked"
              aria-live="polite"
              :variant="isCurrentCorrect ? 'default' : 'destructive'"
              :class="
                isCurrentCorrect
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 *:data-[slot=alert-description]:text-emerald-800/90 dark:*:data-[slot=alert-description]:text-emerald-200/90'
                  : ''
              "
            >
              <CheckCircle2 v-if="isCurrentCorrect" />
              <XCircle v-else />
              <AlertTitle>
                {{
                  isCurrentCorrect
                    ? $t('quiz.correctBadge')
                    : $t('quiz.wrongBadge')
                }}
              </AlertTitle>
              <AlertDescription v-if="currentQuestion.explanation">
                <div>
                  <InlineCodeText :text="currentQuestion.explanation" />
                </div>
                <ul
                  v-if="wrongOptionNotes.length > 0"
                  class="mt-2 flex list-disc flex-col gap-1 pl-4 text-sm"
                  data-testid="quiz-wrong-notes"
                >
                  <li v-for="item in wrongOptionNotes" :key="item.idx">
                    <strong>{{ optionLetter(item.idx) }}.</strong>
                    <InlineCodeText :text="item.note" />
                  </li>
                </ul>
              </AlertDescription>
            </Alert>

            <div
              v-if="isChecked && currentAnalogy"
              class="rounded-lg border border-border/70 bg-muted/40 px-3 py-2.5 text-sm leading-relaxed text-foreground"
              data-testid="quiz-analogy"
            >
              <span class="font-semibold">{{ $t('quiz.analogyLabel') }}: </span>
              <InlineCodeText :text="currentAnalogy" />
            </div>

            <div
              v-if="isChecked && currentTrace.length > 0"
              class="rounded-lg border border-border/70 bg-muted/40 px-3 py-2.5 text-sm text-foreground"
              data-testid="quiz-trace"
            >
              <div class="mb-1 font-semibold">{{ $t('quiz.traceLabel') }}</div>
              <ul class="flex flex-col gap-1">
                <li v-for="step in currentTrace" :key="step.line">
                  <Badge variant="outline" class="mr-1.5 font-mono text-[11px]">
                    {{ $t('quiz.traceLine', { line: step.line }) }}
                  </Badge>
                  <InlineCodeText :text="step.note" />
                </li>
              </ul>
            </div>

            <Alert v-if="submitError" variant="destructive" aria-live="polite">
              <XCircle />
              <AlertTitle>{{ $t('quiz.submitFailed') }}</AlertTitle>
              <AlertDescription>{{ submitError }}</AlertDescription>
            </Alert>
          </CardContent>
        </div>
      </Transition>

      <CardFooter
        class="sticky bottom-0 z-10 flex items-center justify-between gap-2 rounded-b-xl border-t border-border/60 bg-card/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:px-6 [.border-t]:pt-3"
      >
        <div class="flex items-center gap-2">
          <Button
            v-if="currentIndex > 0"
            type="button"
            variant="outline"
            class="h-12 shrink-0 touch-manipulation px-3.5 sm:px-4"
            @click="goPrevious"
          >
            <ArrowLeft data-icon="inline-start" />
            <span class="hidden sm:inline">{{ $t('quiz.prevQuestion') }}</span>
          </Button>
          <span
            class="hidden text-xs text-muted-foreground lg:inline"
            data-testid="quiz-shortcut-hint"
          >
            {{ $t('quiz.shortcutHint') }}
          </span>
        </div>

        <Button
          v-if="isExamMode"
          type="button"
          class="h-12 flex-1 text-base font-semibold touch-manipulation transition-transform active:scale-[0.98] sm:w-auto sm:min-w-44 sm:flex-none"
          :disabled="submitting"
          @click="advanceOrFinish"
        >
          <span>
            {{
              currentIndex + 1 < sessionItems.length
                ? $t('quiz.nextQuestion')
                : $t('quiz.submitExam')
            }}
          </span>
          <ArrowRight data-icon="inline-end" />
        </Button>
        <Button
          v-else-if="!isChecked"
          type="button"
          class="h-12 flex-1 text-base font-semibold touch-manipulation transition-transform active:scale-[0.98] sm:w-auto sm:min-w-44 sm:flex-none"
          :disabled="currentSelected.length === 0"
          @click="checkCurrent"
        >
          <span>{{ $t('quiz.checkAnswer') }}</span>
        </Button>
        <Button
          v-else
          type="button"
          class="h-12 flex-1 text-base font-semibold touch-manipulation transition-transform active:scale-[0.98] sm:w-auto sm:min-w-44 sm:flex-none"
          :disabled="submitting"
          @click="advanceOrFinish"
        >
          <span>
            {{
              currentIndex + 1 < sessionItems.length
                ? $t('quiz.nextQuestion')
                : $t('quiz.finishQuiz')
            }}
          </span>
          <ArrowRight data-icon="inline-end" />
        </Button>
      </CardFooter>
    </Card>

    <QuizVoiceGuideDialog v-model:open="voiceGuideOpen" />
  </Page>
</template>
