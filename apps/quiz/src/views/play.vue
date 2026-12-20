<script lang="ts" setup>
import type { QuizResponseInput } from '@operon/quiz-core';

import type { PlayQuestionItem } from '../utils/session';

import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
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
  Check,
  CheckCircle2,
  CheckSquare,
  CircleDot,
  RotateCcw,
  XCircle,
} from '@lucide/vue';

import { $t } from '../locales';
import { useQuizStore } from '../stores/quiz';
import {
  buildPlaySession,
  isDisplayedAnswerCorrect,
  isDisplayedOptionCorrect,
  parsePlaySessionOptions,
  toOriginalIndices,
} from '../utils/session';

defineOptions({ name: 'QuizPlayView' });

const route = useRoute();
const router = useRouter();
const store = useQuizStore();

const quizId = computed(() => String(route.params.id ?? ''));
const mode = computed<'review_mistakes' | 'solo'>(() =>
  route.query.mode === 'review_mistakes' ? 'review_mistakes' : 'solo',
);
const sessionOptions = computed(() => parsePlaySessionOptions(route.query));

const sessionItems = ref<PlayQuestionItem[]>([]);
const totalAvailable = ref(0);
const currentIndex = ref(0);
const selectedMap = ref<Record<string, number[]>>({});
const checkedMap = ref<Record<string, boolean>>({});
const questionStartedAt = ref(Date.now());
const runStartedAt = ref(Date.now());
const responseMsMap = ref<Record<string, number>>({});
const submitting = ref(false);
const loadError = ref<null | string>(null);
const submitError = ref<null | string>(null);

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
const progressPct = computed(() => {
  if (sessionItems.value.length === 0) return 0;
  return Math.round(
    ((currentIndex.value + 1) / sessionItems.value.length) * 100,
  );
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
  if (currentIndex.value + 1 < sessionItems.value.length) {
    currentIndex.value += 1;
    questionStartedAt.value = Date.now();
    return;
  }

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
  const letterIdx = ['a', 'b', 'c', 'd', 'e'].indexOf(event.key.toLowerCase());
  if (letterIdx !== -1 && letterIdx < q.options.length) {
    selectOption(letterIdx);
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
    const rawQuestions =
      mode.value === 'review_mistakes'
        ? await store.loadMistakes(quizId.value)
        : detail.questions;
    totalAvailable.value = rawQuestions.length;
    sessionItems.value =
      mode.value === 'review_mistakes'
        ? buildPlaySession(rawQuestions, { shuffle: false })
        : buildPlaySession(rawQuestions, sessionOptions.value);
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
    content-class="mx-auto flex min-h-0 w-full max-w-2xl md:max-w-3xl flex-1 flex-col gap-3 p-3 sm:gap-4 sm:p-4"
    scrollable
  >
    <template #header-left>
      <Button
        size="sm"
        variant="ghost"
        class="min-h-9"
        @click="router.push({ name: 'QuizIndex' })"
      >
        <ArrowLeft data-icon="inline-start" />
        <span>{{ $t('quiz.backToLibrary') }}</span>
      </Button>
    </template>

    <template #header-right>
      <Badge
        v-if="mode !== 'review_mistakes' && sessionOptions.shuffle"
        variant="secondary"
      >
        {{
          $t('quiz.randomModeBadge', {
            count: sessionItems.length,
            total: totalAvailable,
          })
        }}
      </Badge>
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

    <Card v-else-if="currentQuestion && currentItem" class="overflow-visible">
      <CardHeader class="gap-2.5 p-4 sm:gap-3 sm:p-6">
        <div
          class="flex items-center justify-between gap-2 text-xs text-muted-foreground sm:text-sm"
        >
          <span class="truncate">{{ store.activeQuiz?.title }}</span>
          <span class="shrink-0 font-medium">
            {{
              $t('quiz.questionProgress', {
                current: currentIndex + 1,
                total: sessionItems.length,
              })
            }}
          </span>
        </div>
        <Progress :model-value="progressPct" />
        <CardTitle
          class="pt-1.5 text-base leading-relaxed sm:pt-2 sm:text-xl sm:leading-snug"
        >
          {{ currentQuestion.question }}
        </CardTitle>
      </CardHeader>

      <CardContent
        class="flex flex-col gap-3.5 p-4 pt-0 sm:gap-4 sm:p-6 sm:pt-0"
      >
        <CodeBlock
          v-if="
            currentQuestion.mediaType === 'code' && currentQuestion.mediaContent
          "
          size="sm"
        >
          <CodeBlockContent class="text-xs sm:text-sm">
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
          class="mx-auto max-h-48 w-auto rounded-xl border border-border bg-white object-contain p-2 sm:max-h-64"
        />

        <div class="flex items-center gap-2">
          <Badge
            :variant="isMultiSelect ? 'secondary' : 'outline'"
            class="gap-1.5 text-xs font-medium"
          >
            <CheckSquare v-if="isMultiSelect" class="size-3.5" />
            <CircleDot v-else class="size-3.5" />
            <span>{{ selectionHint }}</span>
          </Badge>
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
            :key="optIdx"
            type="button"
            variant="outline"
            :aria-pressed="currentSelected.includes(optIdx)"
            :class="
              cn(
                'h-auto min-h-13 w-full justify-start gap-3 px-3.5 py-3 text-left whitespace-normal touch-manipulation active:scale-[0.99] sm:min-h-14 sm:px-4 sm:py-3.5',
                !isChecked &&
                  currentSelected.includes(optIdx) &&
                  'border-primary bg-primary/10 text-foreground ring-2 ring-primary/30',
                isChecked &&
                  isDisplayedOptionCorrect(currentItem, optIdx) &&
                  'border-primary bg-primary/10 ring-1 ring-primary/30',
                isChecked &&
                  currentSelected.includes(optIdx) &&
                  !isDisplayedOptionCorrect(currentItem, optIdx) &&
                  'border-destructive bg-destructive/10 ring-1 ring-destructive/30',
              )
            "
            @click="selectOption(optIdx)"
          >
            <span
              :class="
                cn(
                  'flex size-5 shrink-0 items-center justify-center border-2 transition-colors',
                  isMultiSelect ? 'rounded-md' : 'rounded-full',
                  currentSelected.includes(optIdx)
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-muted-foreground/40 bg-background',
                )
              "
            >
              <Check
                v-if="isMultiSelect && currentSelected.includes(optIdx)"
                class="size-3.5 stroke-[3]"
              />
              <span
                v-else-if="!isMultiSelect && currentSelected.includes(optIdx)"
                class="size-2 rounded-full bg-primary-foreground"
              ></span>
            </span>
            <Badge
              variant="outline"
              :class="
                cn(
                  'size-7 shrink-0 justify-center font-mono text-xs font-semibold sm:size-8 sm:text-sm',
                  currentSelected.includes(optIdx) &&
                    'border-primary/60 bg-primary/15 text-primary',
                )
              "
            >
              {{ optionLetter(optIdx) }}
            </Badge>
            <span class="flex-1 text-base leading-snug sm:text-lg">{{
              option
            }}</span>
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

      <CardFooter
        class="sticky bottom-0 z-10 flex justify-end gap-2 border-t border-border/60 bg-card/95 px-4 py-3 backdrop-blur pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6"
      >
        <Button
          v-if="!isChecked"
          type="button"
          class="h-12 w-full text-base font-semibold touch-manipulation sm:w-auto sm:min-w-44"
          :disabled="currentSelected.length === 0"
          @click="checkCurrent"
        >
          <span>{{ $t('quiz.checkAnswer') }}</span>
        </Button>
        <Button
          v-else
          type="button"
          class="h-12 w-full text-base font-semibold touch-manipulation sm:w-auto sm:min-w-44"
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
  </Page>
</template>
