<script lang="ts" setup>
import type { QuizQuestionRecord, QuizResponseInput } from '@operon/quiz-core';

import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { EmptyState, Page } from '@operon/common-ui';
import { isAnswerCorrect } from '@operon/quiz-core';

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
  Progress,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  XCircle,
} from '@lucide/vue';

import { $t } from '../locales';
import { useQuizStore } from '../stores/quiz';

defineOptions({ name: 'QuizPlayView' });

const route = useRoute();
const router = useRouter();
const store = useQuizStore();

const quizId = computed(() => String(route.params.id ?? ''));
const mode = computed<'review_mistakes' | 'solo'>(() =>
  route.query.mode === 'review_mistakes' ? 'review_mistakes' : 'solo',
);

const questions = ref<QuizQuestionRecord[]>([]);
const currentIndex = ref(0);
const selectedMap = ref<Record<string, number[]>>({});
const checkedMap = ref<Record<string, boolean>>({});
const questionStartedAt = ref(Date.now());
const runStartedAt = ref(Date.now());
const responseMsMap = ref<Record<string, number>>({});
const submitting = ref(false);
const loadError = ref<null | string>(null);
const submitError = ref<null | string>(null);

const currentQuestion = computed(() => questions.value[currentIndex.value]);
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
  const q = currentQuestion.value;
  if (!q) return false;
  return isAnswerCorrect(q, currentSelected.value);
});
const progressPct = computed(() => {
  if (questions.value.length === 0) return 0;
  return Math.round(((currentIndex.value + 1) / questions.value.length) * 100);
});

function selectOption(optIdx: number) {
  const q = currentQuestion.value;
  if (!q || isChecked.value) return;

  if (q.questionType === 'multi') {
    const existing = selectedMap.value[q.id] ?? [];
    selectedMap.value[q.id] = existing.includes(optIdx)
      ? existing.filter((x) => x !== optIdx)
      : [...existing, optIdx];
    return;
  }
  selectedMap.value[q.id] = [optIdx];
}

function checkCurrent() {
  const q = currentQuestion.value;
  if (!q || currentSelected.value.length === 0) return;
  responseMsMap.value[q.id] = Math.max(
    100,
    Date.now() - questionStartedAt.value,
  );
  checkedMap.value[q.id] = true;
}

async function advanceOrFinish() {
  if (currentIndex.value + 1 < questions.value.length) {
    currentIndex.value += 1;
    questionStartedAt.value = Date.now();
    return;
  }

  submitting.value = true;
  submitError.value = null;
  try {
    const answers: QuizResponseInput[] = questions.value.map((q) => ({
      questionId: q.id,
      responseMs: responseMsMap.value[q.id] ?? 0,
      selectedIndices: selectedMap.value[q.id] ?? [],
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
  void router.push({
    name: 'QuizResults',
    params: { id: quizId.value },
  });
}

function handleKeydown(event: KeyboardEvent) {
  const q = currentQuestion.value;
  if (!q) return;
  const target = event.target as HTMLElement | null;
  if (
    target &&
    ['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)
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
  if (event.key === 'Enter') {
    if (!isChecked.value && currentSelected.value.length > 0) {
      checkCurrent();
    } else if (isChecked.value && !submitting.value) {
      void advanceOrFinish();
    }
  }
}

onMounted(async () => {
  window.addEventListener('keydown', handleKeydown);
  try {
    const detail = await store.openQuiz(quizId.value);
    if (!detail) return;
    questions.value =
      mode.value === 'review_mistakes'
        ? await store.loadMistakes(quizId.value)
        : detail.questions;
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : String(error);
    return;
  }
  runStartedAt.value = Date.now();
  questionStartedAt.value = Date.now();
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <Page
    content-class="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-4"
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
      <Badge variant="outline">
        {{
          mode === 'review_mistakes'
            ? $t('quiz.reviewMistakes')
            : $t('quiz.playSolo')
        }}
      </Badge>
    </template>

    <div
      v-if="loadError"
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
      v-else-if="questions.length === 0"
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

    <Card v-else-if="currentQuestion">
      <CardHeader class="gap-3">
        <div
          class="flex items-center justify-between gap-2 text-xs text-muted-foreground"
        >
          <span>{{ store.activeQuiz?.title }}</span>
          <span>
            {{
              $t('quiz.questionProgress', {
                current: currentIndex + 1,
                total: questions.length,
              })
            }}
          </span>
        </div>
        <Progress :model-value="progressPct" />
        <CardTitle class="pt-2 text-lg leading-snug">
          {{ currentQuestion.question }}
        </CardTitle>
      </CardHeader>

      <CardContent class="flex flex-col gap-4">
        <CodeBlock
          v-if="
            currentQuestion.mediaType === 'code' && currentQuestion.mediaContent
          "
          size="sm"
        >
          <CodeBlockContent class="text-xs">
            {{ currentQuestion.mediaContent }}
          </CodeBlockContent>
        </CodeBlock>

        <img
          v-else-if="
            currentQuestion.mediaType === 'image_data' &&
            currentQuestion.mediaContent
          "
          :src="currentQuestion.mediaContent"
          alt="Question attachment"
          class="max-h-64 rounded-lg border border-border object-contain"
        />

        <div class="flex flex-col gap-2">
          <Button
            v-for="(option, optIdx) in currentQuestion.options"
            :key="optIdx"
            type="button"
            :variant="
              currentSelected.includes(optIdx) ? 'secondary' : 'outline'
            "
            :class="
              cn(
                'h-auto justify-start gap-3 px-4 py-3 text-left whitespace-normal',
                isChecked &&
                  currentQuestion.correctIndices.includes(optIdx) &&
                  'border-primary bg-primary/10',
                isChecked &&
                  currentSelected.includes(optIdx) &&
                  !currentQuestion.correctIndices.includes(optIdx) &&
                  'border-destructive bg-destructive/10',
              )
            "
            @click="selectOption(optIdx)"
          >
            <Badge variant="outline" class="shrink-0 font-mono">
              {{ optIdx + 1 }}
            </Badge>
            <span class="flex-1 text-sm">{{ option }}</span>
          </Button>
        </div>

        <Alert
          v-if="isChecked"
          :variant="isCurrentCorrect ? 'default' : 'destructive'"
        >
          <CheckCircle2 v-if="isCurrentCorrect" />
          <XCircle v-else />
          <AlertTitle>
            {{
              isCurrentCorrect ? $t('quiz.correctBadge') : $t('quiz.wrongBadge')
            }}
          </AlertTitle>
          <AlertDescription v-if="currentQuestion.explanation">
            {{ currentQuestion.explanation }}
          </AlertDescription>
        </Alert>

        <Alert v-if="submitError" variant="destructive">
          <XCircle />
          <AlertTitle>{{ $t('quiz.submitFailed') }}</AlertTitle>
          <AlertDescription>{{ submitError }}</AlertDescription>
        </Alert>
      </CardContent>

      <CardFooter class="flex justify-end gap-2">
        <Button
          v-if="!isChecked"
          type="button"
          :disabled="currentSelected.length === 0"
          @click="checkCurrent"
        >
          <span>{{ $t('quiz.checkAnswer') }}</span>
        </Button>
        <Button
          v-else
          type="button"
          :disabled="submitting"
          @click="advanceOrFinish"
        >
          <span>
            {{
              currentIndex + 1 < questions.length
                ? $t('quiz.nextQuestion')
                : $t('quiz.finishQuiz')
            }}
          </span>
          <ArrowRight data-icon="inline-end" />
        </Button>
      </CardFooter>
    </Card>
  </Page>
</template>
