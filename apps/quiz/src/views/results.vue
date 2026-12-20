<script lang="ts" setup>
import { computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { Page } from '@operon/common-ui';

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
} from '@operon-core/shadcn-ui';

import { ArrowLeft, CheckCircle2, Play, RotateCcw, XCircle } from '@lucide/vue';

import { $t } from '../locales';
import { useQuizStore } from '../stores/quiz';

defineOptions({ name: 'QuizResultsView' });

const route = useRoute();
const router = useRouter();
const store = useQuizStore();

const quizId = computed(() => String(route.params.id ?? ''));
const result = computed(() =>
  store.lastResult?.attempt.quizId === quizId.value ? store.lastResult : null,
);
const canPlayAgainRandom = computed(
  () =>
    route.query.shuffle === '1' ||
    route.query.shuffle === 'true' ||
    typeof route.query.count === 'string',
);

function playAgainRandom() {
  const query: Record<string, string> = { shuffle: '1' };
  if (typeof route.query.count === 'string') {
    query.count = route.query.count;
  }
  void router.push({
    name: 'QuizPlay',
    params: { id: quizId.value },
    query,
  });
}

onMounted(async () => {
  await Promise.allSettled([
    store.openQuiz(quizId.value),
    store.loadAttempts(quizId.value),
    store.loadMistakes(quizId.value),
  ]);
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
        v-if="canPlayAgainRandom"
        size="sm"
        variant="outline"
        class="min-h-9 touch-manipulation"
        @click="playAgainRandom"
      >
        <Play data-icon="inline-start" />
        <span>{{ $t('quiz.playAgainRandom') }}</span>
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
        <span
          >{{ $t('quiz.reviewMistakes') }} ({{ store.mistakes.length }})</span
        >
      </Button>
    </template>

    <div v-if="result" class="grid grid-cols-3 gap-2 sm:gap-3">
      <Card>
        <CardHeader class="p-3 sm:p-6 sm:pb-2">
          <CardDescription class="text-xs">
            {{ $t('quiz.accuracyLabel') }}
          </CardDescription>
          <CardTitle class="text-lg sm:text-2xl">
            {{ result.attempt.accuracyPct }}%
          </CardTitle>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader class="p-3 sm:p-6 sm:pb-2">
          <CardDescription class="text-xs">
            {{ $t('quiz.scoreLabel') }}
          </CardDescription>
          <CardTitle class="text-lg sm:text-2xl">
            {{ result.attempt.score }} / {{ result.attempt.maxScore }}
          </CardTitle>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader class="p-3 sm:p-6 sm:pb-2">
          <CardDescription class="text-xs">
            {{ $t('quiz.timeSpentLabel') }}
          </CardDescription>
          <CardTitle class="text-lg sm:text-2xl">
            {{ Math.round(result.attempt.durationMs / 1000) }}s
          </CardTitle>
        </CardHeader>
      </Card>
    </div>

    <div v-if="result" class="flex flex-col gap-3">
      <h2 class="text-sm font-semibold text-foreground">
        {{ $t('quiz.questionBreakdown') }}
      </h2>
      <Alert
        v-for="item in result.responses"
        :key="item.questionId"
        :variant="item.isCorrect ? 'default' : 'destructive'"
      >
        <CheckCircle2 v-if="item.isCorrect" />
        <XCircle v-else />
        <AlertTitle>{{ item.question }}</AlertTitle>
        <AlertDescription class="flex flex-col gap-1">
          <span>
            {{ $t('quiz.yourAnswer') }}:
            {{
              item.selectedIndices
                .map((i) => item.options[i] ?? '')
                .filter(Boolean)
                .join(', ') || '—'
            }}
          </span>
          <span v-if="!item.isCorrect">
            {{ $t('quiz.correctAnswer') }}:
            {{
              item.correctIndices
                .map((i) => item.options[i] ?? '')
                .filter(Boolean)
                .join(', ')
            }}
          </span>
          <span v-if="item.explanation">{{ item.explanation }}</span>
        </AlertDescription>
      </Alert>
    </div>

    <Card>
      <CardHeader>
        <CardTitle class="text-sm">{{ $t('quiz.recentAttempts') }}</CardTitle>
      </CardHeader>
      <CardContent class="flex flex-col gap-2">
        <div
          v-for="attempt in store.attempts"
          :key="attempt.id"
          class="flex items-center justify-between gap-2 rounded-lg border border-border/60 px-3 py-2 text-xs"
        >
          <div class="flex items-center gap-2">
            <Badge variant="outline">{{ attempt.mode }}</Badge>
            <span>
              {{ attempt.correctCount }} / {{ attempt.totalQuestions }}
            </span>
          </div>
          <div class="flex items-center gap-3">
            <Badge variant="secondary">{{ attempt.accuracyPct }}%</Badge>
            <span class="text-muted-foreground">
              {{ Math.round(attempt.durationMs / 1000) }}s
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  </Page>
</template>
