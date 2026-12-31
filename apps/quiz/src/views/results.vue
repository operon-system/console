<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { EmptyState, Page } from '@operon/common-ui';
import { useKernelNotifications } from '@operon/kernel';

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Progress,
  Skeleton,
  toast,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';

import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ImageDown,
  Play,
  RotateCcw,
  XCircle,
} from '@lucide/vue';

import InlineCodeText from '../components/InlineCodeText.vue';
import QuizCodeTraceBlock from '../components/play/QuizCodeTraceBlock.vue';
import { $t } from '../locales';
import { useQuizStore } from '../stores/quiz';
import { buildBreakdownStats } from '../utils/results-analysis';
import { shareOrDownloadScoreCard } from '../utils/score-card';
import { formatElapsedTimer } from '../utils/session';

defineOptions({ name: 'QuizResultsView' });

const route = useRoute();
const router = useRouter();
const store = useQuizStore();
const kernelNotifications = useKernelNotifications();

const RESPONSE_BATCH = 25;
const loading = ref(true);
const loadError = ref<null | string>(null);
watch(loadError, (message) => {
  if (!message) return;
  void kernelNotifications?.push?.({
    body: message,
    channels: ['in-app', 'toast'],
    id: 'quiz-results-load-error',
    severity: 'error',
    title: $t('quiz.loadFailed'),
  });
});
const breakdownFilter = ref<'all' | 'wrong'>('all');
const expandedMap = ref<Record<string, boolean>>({});
const visibleLimit = ref(RESPONSE_BATCH);
const copiedSummary = ref(false);
let copyTimer: null | ReturnType<typeof setTimeout> = null;
let isUnmounted = false;
let loadSeq = 0;
const quizId = computed(() => String(route.params.id ?? ''));
const result = computed(() =>
  store.lastResult?.attempt.quizId === quizId.value ? store.lastResult : null,
);

function isCardOpen(item: { isCorrect: boolean; questionId: string }): boolean {
  return expandedMap.value[item.questionId] ?? !item.isCorrect;
}

function setCardOpen(questionId: string, open: boolean) {
  expandedMap.value = { ...expandedMap.value, [questionId]: open };
}

function formatAttemptTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  return new Intl.DateTimeFormat(undefined, {
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    month: '2-digit',
  }).format(ts);
}

const formattedResponses = computed(() =>
  (result.value?.responses ?? []).map((item) => ({
    ...item,
    correctAnswerText: item.correctIndices
      .map((i) => item.options[i] ?? '')
      .filter(Boolean)
      .join(', '),
    yourAnswerText:
      item.selectedIndices
        .map((i) => item.options[i] ?? '')
        .filter(Boolean)
        .join(', ') || '—',
  })),
);
const wrongResponses = computed(() =>
  formattedResponses.value.filter((item) => !item.isCorrect),
);
const breakdownStats = computed(() =>
  buildBreakdownStats(result.value?.responses ?? []),
);
const hasAnalysis = computed(
  () =>
    breakdownStats.value.topics.length > 0 ||
    breakdownStats.value.levels.length > 0,
);

function levelDisplayLabel(level: string): string {
  if (level === 'recognize') return $t('quiz.levelRecognize');
  if (level === 'understand') return $t('quiz.levelUnderstand');
  if (level === 'apply') return $t('quiz.levelApply');
  return level;
}

function practiceTopic(topic: string) {
  void router.push({
    name: 'QuizPlay',
    params: { id: quizId.value },
    query: { topic },
  });
}

function accuracyBadgeVariant(
  pct: number,
): 'default' | 'destructive' | 'secondary' {
  if (pct >= 80) return 'default';
  if (pct >= 50) return 'secondary';
  return 'destructive';
}
const filteredResponses = computed(() =>
  breakdownFilter.value === 'wrong'
    ? wrongResponses.value
    : formattedResponses.value,
);
const visibleResponses = computed(() =>
  filteredResponses.value.slice(0, visibleLimit.value),
);
const remainingResponsesCount = computed(() =>
  Math.max(0, filteredResponses.value.length - visibleResponses.value.length),
);
const allVisibleExpanded = computed(
  () =>
    visibleResponses.value.length > 0 &&
    visibleResponses.value.every((item) => isCardOpen(item)),
);

function toggleAllVisible() {
  const nextOpen = !allVisibleExpanded.value;
  const next = { ...expandedMap.value };
  for (const item of visibleResponses.value) {
    next[item.questionId] = nextOpen;
  }
  expandedMap.value = next;
}

watch([breakdownFilter, quizId], () => {
  visibleLimit.value = RESPONSE_BATCH;
});
watch(
  () => result.value?.attempt.id,
  () => {
    expandedMap.value = {};
    visibleLimit.value = RESPONSE_BATCH;
  },
);
const canPlayAgainRandom = computed(
  () =>
    route.query.shuffle === '1' ||
    route.query.shuffle === 'true' ||
    typeof route.query.count === 'string',
);

function attemptModeLabel(mode: string): string {
  if (mode === 'review_mistakes') return $t('quiz.reviewMistakes');
  if (mode === 'due') return $t('quiz.modeDue');
  if (mode === 'bookmarked') return $t('quiz.modeBookmarked');
  return $t('quiz.playSolo');
}

function playAgain() {
  const query: Record<string, string> = {};
  if (canPlayAgainRandom.value) {
    query.shuffle = '1';
  }
  if (typeof route.query.count === 'string') {
    query.count = route.query.count;
  }
  void router.push({
    name: 'QuizPlay',
    params: { id: quizId.value },
    query: Object.keys(query).length > 0 ? query : undefined,
  });
}

async function copySummary() {
  const r = result.value;
  if (!r) return;
  const title = store.activeQuiz?.title ?? $t('quiz.title');
  const timeText = formatElapsedTimer(r.attempt.durationMs);
  const text = $t('quiz.copyResultTemplate', {
    accuracy: r.attempt.accuracyPct,
    max: r.attempt.maxScore,
    score: r.attempt.score,
    time: timeText,
    title,
  });
  try {
    await navigator.clipboard.writeText(text);
    copiedSummary.value = true;
    toast.success($t('quiz.resultCopied'));
    if (copyTimer !== null) clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      copiedSummary.value = false;
      copyTimer = null;
    }, 1800);
  } catch {
    toast.error($t('quiz.resultCopyFailed'));
  }
}

async function saveScoreCard() {
  const r = result.value;
  if (!r) return;
  const completedTs = Date.parse(r.attempt.completedAt);
  const dateLabel = Number.isFinite(completedTs)
    ? new Intl.DateTimeFormat(undefined, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }).format(completedTs)
    : '—';
  try {
    const outcome = await shareOrDownloadScoreCard({
      accuracyPct: r.attempt.accuracyPct,
      dateLabel,
      labels: {
        accuracy: $t('quiz.accuracyLabel'),
        score: $t('quiz.scoreLabel'),
        time: $t('quiz.timeSpentLabel'),
      },
      maxScore: r.attempt.maxScore,
      score: r.attempt.score,
      timeText: formatElapsedTimer(r.attempt.durationMs),
      title: store.activeQuiz?.title ?? $t('quiz.title'),
    });
    if (outcome === 'downloaded') {
      toast.success($t('quiz.scoreCardSaved'));
    }
  } catch {
    toast.error($t('quiz.resultCopyFailed'));
  }
}

function scrollResultsToTop() {
  if (typeof document === 'undefined') return;
  const scroller = document.querySelector<HTMLElement>(
    '[data-layout-region="page-content"]',
  );
  scroller?.scrollTo({ behavior: 'smooth', top: 0 });
}

async function loadResults(targetQuizId: string) {
  const seq = ++loadSeq;
  const requestedAttemptId =
    typeof route.query.attempt === 'string' ? route.query.attempt.trim() : '';
  const hasFreshSubmit =
    store.lastResult?.attempt.quizId === targetQuizId &&
    store.activeQuiz?.id === targetQuizId &&
    (!requestedAttemptId || store.lastResult.attempt.id === requestedAttemptId);
  loading.value = !hasFreshSubmit;
  loadError.value = null;
  try {
    const tasks: Promise<unknown>[] = [];
    if (store.activeQuiz?.id !== targetQuizId) {
      tasks.push(store.openQuiz(targetQuizId));
    }
    if (
      !hasFreshSubmit ||
      store.attempts[0]?.id !== store.lastResult?.attempt.id
    ) {
      tasks.push(store.loadAttempts(targetQuizId));
    }
    if (!hasFreshSubmit) {
      tasks.push(store.loadMistakes(targetQuizId));
    }
    const settled = await Promise.allSettled(tasks);
    if (isUnmounted || seq !== loadSeq) return;
    const errors = settled
      .filter(
        (item): item is PromiseRejectedResult => item.status === 'rejected',
      )
      .map((item) =>
        item.reason instanceof Error
          ? item.reason.message
          : String(item.reason),
      );
    const needsAttemptLoad = requestedAttemptId
      ? store.lastResult?.attempt.id !== requestedAttemptId ||
        store.lastResult?.attempt.quizId !== targetQuizId
      : store.lastResult?.attempt.quizId !== targetQuizId;
    if (needsAttemptLoad) {
      try {
        const loaded = requestedAttemptId
          ? await store.loadAttemptResult(targetQuizId, requestedAttemptId)
          : null;
        if (!loaded) {
          await store.loadLatestResult(targetQuizId);
        }
      } catch (error) {
        if (isUnmounted || seq !== loadSeq) return;
        errors.push(error instanceof Error ? error.message : String(error));
      }
    }
    if (isUnmounted || seq !== loadSeq) return;
    if (errors.length > 0) {
      loadError.value = errors.join(' · ');
    }
  } finally {
    if (!isUnmounted && seq === loadSeq) {
      loading.value = false;
    }
  }
}

async function selectAttempt(attemptId: string) {
  if (result.value?.attempt.id === attemptId) {
    scrollResultsToTop();
    return;
  }
  const seq = ++loadSeq;
  loadError.value = null;
  try {
    const loaded = await store.loadAttemptResult(quizId.value, attemptId);
    if (!isUnmounted && seq === loadSeq && loaded) {
      void router.replace({
        query: { ...route.query, attempt: attemptId },
      });
      scrollResultsToTop();
    }
  } catch (error) {
    if (!isUnmounted && seq === loadSeq) {
      loadError.value = error instanceof Error ? error.message : String(error);
    }
  }
}

onMounted(() => {
  void loadResults(quizId.value);
});

watch(quizId, (nextQuizId) => {
  if (!isUnmounted) {
    void loadResults(nextQuizId);
  }
});

watch(
  () => route.query.attempt,
  (nextAttempt) => {
    if (isUnmounted || typeof nextAttempt !== 'string') return;
    const trimmed = nextAttempt.trim();
    if (!trimmed || result.value?.attempt.id === trimmed) return;
    void store.loadAttemptResult(quizId.value, trimmed);
  },
);

onBeforeUnmount(() => {
  isUnmounted = true;
  if (copyTimer !== null) {
    clearTimeout(copyTimer);
    copyTimer = null;
  }
});
</script>

<template>
  <Page
    content-class="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col gap-4 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4"
    scrollable
  >
    <template #header-left>
      <Button
        size="sm"
        variant="ghost"
        @click="router.push({ name: 'QuizIndex' })"
      >
        <ArrowLeft data-icon="inline-start" />
        <span>{{ $t('quiz.backToLibrary') }}</span>
      </Button>
    </template>

    <template #header-right>
      <Button
        size="sm"
        variant="outline"
        class="min-h-10 touch-manipulation sm:min-h-9"
        @click="playAgain"
      >
        <Play data-icon="inline-start" />
        <span>
          {{
            canPlayAgainRandom
              ? $t('quiz.playAgainRandom')
              : $t('quiz.retryQuiz')
          }}
        </span>
      </Button>
      <Button
        v-if="store.mistakes.length > 0"
        size="sm"
        class="min-h-10 touch-manipulation sm:min-h-9"
        @click="
          router.push({
            name: 'QuizPlay',
            params: { id: quizId },
            query: { mode: 'review_mistakes' },
          })
        "
      >
        <RotateCcw data-icon="inline-start" />
        <span>
          {{ $t('quiz.reviewMistakes') }} ({{ store.mistakes.length }})
        </span>
      </Button>
    </template>

    <div v-if="loading && !result" class="flex flex-col gap-3">
      <div class="grid grid-cols-3 gap-2 sm:gap-3">
        <Skeleton v-for="i in 3" :key="i" class="h-20 w-full rounded-xl" />
      </div>
      <Skeleton class="h-44 w-full rounded-xl" />
    </div>

    <template v-else>
      <EmptyState
        v-if="loadError && !result"
        :description="loadError"
        :title="$t('quiz.loadFailed')"
      />

      <div v-if="result" class="flex flex-col gap-2.5 sm:gap-3">
        <div class="grid grid-cols-3 gap-2 sm:gap-3">
          <Card class="gap-0 py-0">
            <CardHeader class="gap-1 p-3 sm:p-5">
              <CardDescription class="text-xs">
                {{ $t('quiz.accuracyLabel') }}
              </CardDescription>
              <CardTitle class="text-lg tabular-nums sm:text-2xl">
                {{ result.attempt.accuracyPct }}%
              </CardTitle>
            </CardHeader>
          </Card>
          <Card class="gap-0 py-0">
            <CardHeader class="gap-1 p-3 sm:p-5">
              <CardDescription class="text-xs">
                {{ $t('quiz.scoreLabel') }}
              </CardDescription>
              <CardTitle class="text-lg tabular-nums sm:text-2xl">
                {{ result.attempt.score }} / {{ result.attempt.maxScore }}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card class="gap-0 py-0">
            <CardHeader class="gap-1 p-3 sm:p-5">
              <CardDescription class="text-xs">
                {{ $t('quiz.timeSpentLabel') }}
              </CardDescription>
              <CardTitle class="text-lg font-mono tabular-nums sm:text-2xl">
                {{ formatElapsedTimer(result.attempt.durationMs) }}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            class="min-h-10 flex-1 touch-manipulation sm:min-h-9 sm:flex-none"
            data-testid="quiz-save-score-card"
            @click="saveScoreCard"
          >
            <ImageDown data-icon="inline-start" />
            <span>{{ $t('quiz.saveScoreCard') }}</span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            class="min-h-10 flex-1 touch-manipulation sm:min-h-9 sm:flex-none"
            @click="copySummary"
          >
            <Check v-if="copiedSummary" data-icon="inline-start" />
            <Copy v-else data-icon="inline-start" />
            <span>{{ $t('quiz.copyResultBtn') }}</span>
          </Button>
        </div>
      </div>

      <Card
        v-if="result && hasAnalysis"
        class="gap-3 py-4 sm:py-5"
        data-testid="quiz-results-analysis"
      >
        <CardHeader class="px-4 sm:px-5">
          <CardTitle class="text-sm">
            {{ $t('quiz.resultsAnalysisTitle') }}
          </CardTitle>
          <CardDescription class="text-xs">
            {{ $t('quiz.resultsAnalysisDesc') }}
          </CardDescription>
        </CardHeader>
        <CardContent class="flex flex-col gap-4 px-4 sm:px-5">
          <div
            v-if="breakdownStats.topics.length > 0"
            class="flex flex-col gap-2"
          >
            <div class="text-xs font-medium text-muted-foreground">
              {{ $t('quiz.resultsByTopic') }}
            </div>
            <div
              v-for="bucket in breakdownStats.topics"
              :key="bucket.key"
              class="flex flex-col gap-1.5 rounded-lg border border-border/60 p-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
              data-testid="quiz-topic-breakdown-row"
            >
              <div class="flex min-w-0 flex-1 flex-col gap-1">
                <div class="flex flex-wrap items-center gap-2 text-xs">
                  <span class="truncate font-medium text-foreground">
                    {{ bucket.key }}
                  </span>
                  <Badge
                    :variant="accuracyBadgeVariant(bucket.accuracyPct)"
                    class="tabular-nums"
                  >
                    {{ bucket.accuracyPct }}%
                  </Badge>
                  <span class="text-muted-foreground tabular-nums">
                    {{ bucket.correct }}/{{ bucket.total }}
                  </span>
                  <span
                    v-if="bucket.avgResponseMs > 0"
                    class="font-mono text-muted-foreground tabular-nums"
                  >
                    {{ Math.round(bucket.avgResponseMs / 1000) }}s
                  </span>
                </div>
                <Progress :model-value="bucket.accuracyPct" class="h-1.5" />
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                class="h-8 shrink-0 self-start text-xs sm:self-center"
                @click="practiceTopic(bucket.key)"
              >
                <Play data-icon="inline-start" />
                <span>{{ $t('quiz.practiceTopicBtn') }}</span>
              </Button>
            </div>
          </div>

          <div
            v-if="breakdownStats.levels.length > 0"
            class="flex flex-col gap-2"
          >
            <div class="text-xs font-medium text-muted-foreground">
              {{ $t('quiz.resultsByLevel') }}
            </div>
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div
                v-for="bucket in breakdownStats.levels"
                :key="bucket.key"
                class="flex flex-col gap-1.5 rounded-lg border border-border/60 p-2.5"
              >
                <div class="flex items-center justify-between gap-2 text-xs">
                  <span class="font-medium text-foreground">
                    {{ levelDisplayLabel(bucket.key) }}
                  </span>
                  <Badge
                    :variant="accuracyBadgeVariant(bucket.accuracyPct)"
                    class="tabular-nums"
                  >
                    {{ bucket.accuracyPct }}%
                  </Badge>
                </div>
                <Progress :model-value="bucket.accuracyPct" class="h-1.5" />
                <div
                  class="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums"
                >
                  <span>{{ bucket.correct }}/{{ bucket.total }}</span>
                  <span v-if="bucket.avgResponseMs > 0" class="font-mono">
                    {{ Math.round(bucket.avgResponseMs / 1000) }}s
                  </span>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div v-if="result" class="flex flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-foreground">
            {{ $t('quiz.questionBreakdown') }}
          </h2>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-if="visibleResponses.length > 0"
              type="button"
              variant="ghost"
              size="sm"
              class="h-8 px-2 text-xs text-muted-foreground"
              data-testid="quiz-results-toggle-all"
              @click="toggleAllVisible"
            >
              {{
                allVisibleExpanded
                  ? $t('quiz.collapseAllCards')
                  : $t('quiz.expandAllCards')
              }}
            </Button>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              :model-value="breakdownFilter"
              @update:model-value="
                (val) => {
                  if (val === 'all' || val === 'wrong') breakdownFilter = val;
                }
              "
            >
              <ToggleGroupItem value="all" class="h-8 px-2.5 text-xs">
                {{ $t('quiz.allLabel') }} ({{ result.responses.length }})
              </ToggleGroupItem>
              <ToggleGroupItem value="wrong" class="h-8 px-2.5 text-xs">
                {{ $t('quiz.wrongOnlyFilter') }} ({{ wrongResponses.length }})
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
        </div>

        <EmptyState
          v-if="visibleResponses.length === 0"
          class="min-h-[120px]"
          :title="$t('quiz.noMistakesLeft')"
        />

        <Collapsible
          v-for="item in visibleResponses"
          v-else
          :key="`${result.attempt.id}-${item.questionId}`"
          :open="isCardOpen(item)"
          :class="
            item.isCorrect
              ? 'rounded-lg border border-success/40 bg-success/10 text-success'
              : 'rounded-lg border border-destructive/40 bg-destructive/5 text-destructive'
          "
          data-testid="quiz-result-card"
          @update:open="(open) => setCardOpen(item.questionId, open)"
        >
          <CollapsibleTrigger
            class="group flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left text-sm font-medium transition-colors hover:bg-background/30"
          >
            <CheckCircle2
              v-if="item.isCorrect"
              class="mt-0.5 size-4 shrink-0"
            />
            <XCircle v-else class="mt-0.5 size-4 shrink-0" />
            <span class="min-w-0 flex-1 leading-snug">
              <InlineCodeText :text="item.question" />
            </span>
            <ChevronDown
              class="mt-0.5 size-4 shrink-0 opacity-70 transition-transform group-data-[state=open]:rotate-180"
            />
          </CollapsibleTrigger>
          <CollapsibleContent
            class="flex flex-col gap-1.5 border-t border-current/15 px-3.5 py-2.5 pl-10 text-xs leading-relaxed text-foreground/90"
          >
            <QuizCodeTraceBlock
              v-if="item.mediaType === 'code' && item.mediaContent?.trim()"
              :code="item.mediaContent"
              show-trace
              :trace="item.trace"
            />
            <span>
              {{ $t('quiz.yourAnswer') }}:
              <InlineCodeText :text="item.yourAnswerText" />
            </span>
            <span v-if="!item.isCorrect">
              {{ $t('quiz.correctAnswer') }}:
              <InlineCodeText :text="item.correctAnswerText" />
            </span>
            <span v-if="item.explanation" class="text-muted-foreground">
              <InlineCodeText :text="item.explanation" />
            </span>
          </CollapsibleContent>
        </Collapsible>

        <Button
          v-if="remainingResponsesCount > 0"
          type="button"
          variant="outline"
          size="sm"
          class="self-center"
          @click="visibleLimit += RESPONSE_BATCH"
        >
          {{ $t('common.more') }} ({{ remainingResponsesCount }})
        </Button>
      </div>

      <Card class="gap-3 py-4 sm:py-5">
        <CardHeader class="px-4 sm:px-5">
          <CardTitle class="text-sm">{{ $t('quiz.recentAttempts') }}</CardTitle>
        </CardHeader>
        <CardContent class="flex flex-col gap-2 px-4 sm:px-5">
          <EmptyState
            v-if="store.attempts.length === 0"
            :title="$t('quiz.noAttemptsYet')"
          >
            <Button
              size="sm"
              @click="router.push({ name: 'QuizPlay', params: { id: quizId } })"
            >
              <Play data-icon="inline-start" />
              <span>{{ $t('quiz.playSolo') }}</span>
            </Button>
          </EmptyState>
          <button
            v-for="attempt in store.attempts"
            v-else
            :key="attempt.id"
            type="button"
            :aria-pressed="result?.attempt.id === attempt.id"
            class="flex w-full cursor-pointer flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors hover:bg-accent/50"
            :class="
              result?.attempt.id === attempt.id
                ? 'border-primary/60 bg-primary/5 ring-1 ring-primary/30'
                : 'border-border/60'
            "
            data-testid="quiz-attempt-row"
            @click="selectAttempt(attempt.id)"
          >
            <div class="flex items-center gap-2">
              <Badge variant="outline">
                {{ attemptModeLabel(attempt.mode) }}
              </Badge>
              <span class="tabular-nums">
                {{ attempt.correctCount }} / {{ attempt.totalQuestions }}
              </span>
            </div>
            <div class="flex items-center gap-2.5 sm:gap-3">
              <span
                v-if="formatAttemptTime(attempt.completedAt)"
                class="hidden text-[11px] text-muted-foreground tabular-nums sm:inline"
              >
                {{ formatAttemptTime(attempt.completedAt) }}
              </span>
              <Badge variant="secondary" class="tabular-nums">
                {{ attempt.accuracyPct }}%
              </Badge>
              <span class="font-mono text-muted-foreground tabular-nums">
                {{ formatElapsedTimer(attempt.durationMs) }}
              </span>
            </div>
          </button>
        </CardContent>
      </Card>
    </template>
  </Page>
</template>
