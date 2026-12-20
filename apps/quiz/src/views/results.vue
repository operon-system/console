<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { EmptyState, Page } from '@operon/common-ui';

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
  toast,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';

import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ImageDown,
  Play,
  RotateCcw,
  XCircle,
} from '@lucide/vue';

import InlineCodeText from '../components/InlineCodeText.vue';
import { $t } from '../locales';
import { useQuizStore } from '../stores/quiz';
import { shareOrDownloadScoreCard } from '../utils/score-card';
import { formatElapsedTimer } from '../utils/session';

defineOptions({ name: 'QuizResultsView' });

const route = useRoute();
const router = useRouter();
const store = useQuizStore();

const loading = ref(true);
const breakdownFilter = ref<'all' | 'wrong'>('all');
const copiedSummary = ref(false);
const quizId = computed(() => String(route.params.id ?? ''));
const result = computed(() =>
  store.lastResult?.attempt.quizId === quizId.value ? store.lastResult : null,
);
const wrongResponses = computed(
  () => result.value?.responses.filter((item) => !item.isCorrect) ?? [],
);
const visibleResponses = computed(() =>
  breakdownFilter.value === 'wrong'
    ? wrongResponses.value
    : (result.value?.responses ?? []),
);
const canPlayAgainRandom = computed(
  () =>
    route.query.shuffle === '1' ||
    route.query.shuffle === 'true' ||
    typeof route.query.count === 'string',
);

function attemptModeLabel(mode: string): string {
  return mode === 'review_mistakes'
    ? $t('quiz.reviewMistakes')
    : $t('quiz.playSolo');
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
    setTimeout(() => {
      copiedSummary.value = false;
    }, 1800);
  } catch {
    toast.error($t('quiz.resultCopyFailed'));
  }
}

async function saveScoreCard() {
  const r = result.value;
  if (!r) return;
  try {
    const outcome = await shareOrDownloadScoreCard({
      accuracyPct: r.attempt.accuracyPct,
      dateLabel: new Intl.DateTimeFormat(undefined, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }).format(Date.parse(r.attempt.completedAt)),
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

onMounted(async () => {
  loading.value = true;
  try {
    await Promise.allSettled([
      store.openQuiz(quizId.value),
      store.loadAttempts(quizId.value),
      store.loadMistakes(quizId.value),
    ]);
    if (store.lastResult?.attempt.quizId !== quizId.value) {
      await store.loadLatestResult(quizId.value);
    }
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <Page
    content-class="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col gap-4"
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
        v-if="result"
        size="sm"
        variant="outline"
        class="min-h-9 touch-manipulation"
        :aria-label="$t('quiz.saveScoreCard')"
        :title="$t('quiz.saveScoreCard')"
        data-testid="quiz-save-score-card"
        @click="saveScoreCard"
      >
        <ImageDown data-icon="inline-start" />
        <span class="hidden sm:inline">{{ $t('quiz.saveScoreCard') }}</span>
      </Button>
      <Button
        v-if="result"
        size="sm"
        variant="outline"
        class="min-h-9 touch-manipulation"
        @click="copySummary"
      >
        <Check v-if="copiedSummary" data-icon="inline-start" />
        <Copy v-else data-icon="inline-start" />
        <span class="hidden sm:inline">{{ $t('quiz.copyResultBtn') }}</span>
      </Button>
      <Button
        size="sm"
        variant="outline"
        class="min-h-9 touch-manipulation"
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
        class="min-h-9 touch-manipulation"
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
      <div v-if="result" class="grid grid-cols-3 gap-2 sm:gap-3">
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

      <div v-if="result" class="flex flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-foreground">
            {{ $t('quiz.questionBreakdown') }}
          </h2>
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

        <EmptyState
          v-if="visibleResponses.length === 0"
          class="min-h-[120px]"
          :title="$t('quiz.noMistakesLeft')"
        />

        <Alert
          v-for="item in visibleResponses"
          v-else
          :key="item.questionId"
          :variant="item.isCorrect ? 'default' : 'destructive'"
          :class="
            item.isCorrect
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 *:data-[slot=alert-description]:text-emerald-800/90 dark:*:data-[slot=alert-description]:text-emerald-200/90'
              : ''
          "
        >
          <CheckCircle2 v-if="item.isCorrect" />
          <XCircle v-else />
          <AlertTitle><InlineCodeText :text="item.question" /></AlertTitle>
          <AlertDescription class="flex flex-col gap-1">
            <span>
              {{ $t('quiz.yourAnswer') }}:
              <InlineCodeText
                :text="
                  item.selectedIndices
                    .map((i) => item.options[i] ?? '')
                    .filter(Boolean)
                    .join(', ') || '—'
                "
              />
            </span>
            <span v-if="!item.isCorrect">
              {{ $t('quiz.correctAnswer') }}:
              <InlineCodeText
                :text="
                  item.correctIndices
                    .map((i) => item.options[i] ?? '')
                    .filter(Boolean)
                    .join(', ')
                "
              />
            </span>
            <span v-if="item.explanation">
              <InlineCodeText :text="item.explanation" />
            </span>
          </AlertDescription>
        </Alert>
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
          <div
            v-for="attempt in store.attempts"
            v-else
            :key="attempt.id"
            class="flex items-center justify-between gap-2 rounded-lg border border-border/60 px-3 py-2 text-xs"
          >
            <div class="flex items-center gap-2">
              <Badge variant="outline">
                {{ attemptModeLabel(attempt.mode) }}
              </Badge>
              <span class="tabular-nums">
                {{ attempt.correctCount }} / {{ attempt.totalQuestions }}
              </span>
            </div>
            <div class="flex items-center gap-3">
              <Badge variant="secondary" class="tabular-nums">
                {{ attempt.accuracyPct }}%
              </Badge>
              <span class="font-mono text-muted-foreground tabular-nums">
                {{ formatElapsedTimer(attempt.durationMs) }}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
    </template>
  </Page>
</template>
