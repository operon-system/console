<script lang="ts" setup>
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { EmptyState, Page } from '@operon/common-ui';
import { useKernelNotifications } from '@operon/kernel';
import { isSafeImageDataUrl } from '@operon/quiz-core';

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Progress,
  Skeleton,
} from '@operon-core/shadcn-ui';

import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  CheckSquare,
  CircleDot,
  Flag,
  LayoutGrid,
  MessageSquareWarning,
  Repeat,
  RotateCcw,
  Volume2,
  VolumeX,
  XCircle,
} from '@lucide/vue';

import InlineCodeText from '../components/InlineCodeText.vue';
import QuizCodeTraceBlock from '../components/play/QuizCodeTraceBlock.vue';
import QuizFeedbackPanel from '../components/play/QuizFeedbackPanel.vue';
import QuizPlayHeader from '../components/play/QuizPlayHeader.vue';
import QuizQuestionGrid from '../components/play/QuizQuestionGrid.vue';
import QuizQuestionOptions from '../components/play/QuizQuestionOptions.vue';
import QuizNotificationBell from '../components/QuizNotificationBell.vue';
import QuizVoiceGuideDialog from '../components/QuizVoiceGuideDialog.vue';
import { usePlaySession } from '../composables/usePlaySession';
import { usePlayShortcuts } from '../composables/usePlayShortcuts';
import {
  buildFeedbackSpeech,
  useQuizSpeech,
} from '../composables/useQuizSpeech';
import { $t } from '../locales';

defineOptions({ name: 'QuizPlayView' });

const FEEDBACK_CHIME_SETTLE_MS = 320;

const router = useRouter();
const showGrid = ref(false);
const hintOpen = ref(false);
const voiceGuideOpen = ref(false);

const speech = useQuizSpeech(
  () => {
    voiceGuideOpen.value = true;
  },
  () => session.store.activeQuiz?.language,
);
const session = usePlaySession({
  onAnswerChecked: ({ isCorrect, item }) => {
    const shouldSpeak = speech.shouldSpeakFeedbackOnCheck();
    speech.stopReading();
    if (!shouldSpeak) return;
    speech.speakFeedback(buildFeedbackSpeech(item, isCorrect, false), {
      delayMs: session.soundEnabled.value
        ? FEEDBACK_CHIME_SETTLE_MS
        : undefined,
    });
  },
  onOptionSelected: ({ isMultiSelect }) => {
    if (!isMultiSelect) {
      speech.stopReading({ preserveListening: true });
    }
  },
  onStopSpeech: speech.stopReading,
});

const safeImageUrl = computed(() => {
  const q = session.currentQuestion.value;
  if (q?.mediaType !== 'image_data' || !q.mediaContent) return null;
  return isSafeImageDataUrl(q.mediaContent) ? q.mediaContent : null;
});

function levelLabel(level?: string): string {
  if (level === 'recognize') return $t('quiz.levelRecognize');
  if (level === 'understand') return $t('quiz.levelUnderstand');
  if (level === 'apply') return $t('quiz.levelApply');
  return '';
}

const kernelNotifications = useKernelNotifications();
watch(
  () => session.loadError.value,
  (message) => {
    if (!message) return;
    void kernelNotifications?.push?.({
      body: message,
      channels: ['in-app', 'toast'],
      id: 'quiz-play-load-error',
      severity: 'error',
      title: $t('quiz.loadFailed'),
    });
  },
);

watch(
  () => session.currentQuestion.value?.id,
  (nextId) => {
    hintOpen.value = false;
    speech.resetQuestionSpeech();
    if (nextId && speech.autoRead.value && session.currentQuestion.value) {
      speech.speakQuestion(
        session.currentQuestion.value.question,
        session.displayOptions.value,
        { isAuto: true },
      );
    }
  },
  { flush: 'post' },
);

function handleJump(idx: number) {
  session.jumpToQuestion(idx);
  showGrid.value = false;
}

function handleReadAloud() {
  const q = session.currentQuestion.value;
  if (!q) return;
  speech.toggleReadAloud(q.question, session.displayOptions.value);
}

function handleToggleFeedbackSpeech() {
  const item = session.currentItem.value;
  if (!item || !session.isChecked.value) return;
  speech.toggleFeedbackSpeech(
    buildFeedbackSpeech(item, session.isCurrentCorrect.value, true),
  );
}

function handleToggleAutoRead() {
  const q = session.currentQuestion.value;
  speech.toggleAutoRead(q?.question, session.displayOptions.value);
}

usePlayShortcuts({
  canAdvance: () =>
    (session.isChecked.value || session.isExamMode.value) &&
    !session.submitting.value,
  canGoNext: () =>
    session.currentIndex.value + 1 < session.sessionItems.value.length,
  canGoPrevious: () => session.currentIndex.value > 0,
  getOptionCount: () => session.currentQuestion.value?.options.length ?? 0,
  hasSelection: () => session.currentSelected.value.length > 0,
  isChecked: () => session.isChecked.value,
  isExamMode: () => session.isExamMode.value,
  isSubmitting: () => session.submitting.value,
  onAdvance: () => {
    if (!session.isExamMode.value && session.allChecked.value) {
      void session.submitSessionNow();
      return;
    }
    void session.advanceOrFinish();
  },
  onCheck: session.checkCurrent,
  onNext: () => {
    session.jumpToQuestion(session.currentIndex.value + 1);
  },
  onPrevious: session.goPrevious,
  onSelectOption: session.selectOption,
});
</script>

<template>
  <Page
    content-class="flex min-h-0 w-full flex-1 flex-col gap-3 p-3 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:gap-4 sm:p-4"
    :footer-class="
      session.currentQuestion.value && session.currentItem.value
        ? 'border-t border-border/60 bg-card/95 px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:px-4'
        : 'hidden'
    "
    footer-fixed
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
      <div class="flex shrink-0 items-center gap-1">
        <QuizPlayHeader
          :is-exam-mode="session.isExamMode.value"
          :loading="session.loading.value"
          :mode="session.mode.value"
          :session-count="session.sessionItems.value.length"
          :shuffle="Boolean(session.sessionOptions.value.shuffle)"
          :sound-enabled="session.soundEnabled.value"
          :timer="session.timer"
          :total-available="session.totalAvailable.value"
          @toggle-sound="session.onToggleSound"
        />
        <QuizNotificationBell />
      </div>
    </template>

    <div
      class="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-3 sm:gap-4 md:max-w-3xl"
    >
      <Card v-if="session.loading.value" class="gap-4 py-5 sm:py-6">
        <CardHeader class="gap-3 px-4 sm:px-6">
          <div class="flex items-center justify-between gap-2">
            <Skeleton class="h-4 w-40" />
            <Skeleton class="h-4 w-20" />
          </div>
          <Skeleton class="h-2 w-full" />
          <Skeleton class="mt-2 h-7 w-4/5" />
        </CardHeader>
        <CardContent class="flex flex-col gap-3 px-4 sm:px-6">
          <Skeleton v-for="i in 4" :key="i" class="h-14 w-full" />
        </CardContent>
      </Card>

      <div
        v-else-if="session.loadError.value"
        class="flex flex-1 items-center justify-center rounded-xl border border-border/70 bg-card p-6"
      >
        <EmptyState
          :description="session.loadError.value"
          :title="$t('quiz.loadFailed')"
        >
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
        v-else-if="
          session.quizNotFound.value || session.sessionItems.value.length === 0
        "
        class="flex flex-1 items-center justify-center rounded-xl border border-border/70 bg-card p-6"
      >
        <EmptyState
          :title="
            session.quizNotFound.value
              ? $t('quiz.quizNotFound')
              : session.mode.value === 'due'
                ? $t('quiz.noDueToday')
                : session.mode.value === 'bookmarked'
                  ? $t('quiz.noBookmarksSaved')
                  : $t('quiz.noMistakesLeft')
          "
        >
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
        v-else-if="session.currentQuestion.value && session.currentItem.value"
        class="min-w-0 shrink-0 gap-0 overflow-hidden py-0"
      >
        <div
          :key="session.currentQuestion.value.id"
          class="flex min-w-0 flex-col"
        >
          <CardHeader class="flex min-w-0 flex-col gap-2.5 p-4 sm:gap-3 sm:p-6">
            <div
              class="flex w-full min-w-0 items-center justify-between gap-2 text-xs text-muted-foreground sm:text-sm"
            >
              <span class="min-w-0 truncate">{{
                session.store.activeQuiz?.title
              }}</span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                class="h-7 shrink-0 gap-1 px-2 text-xs font-medium tabular-nums lg:hidden"
                :aria-expanded="showGrid"
                data-testid="quiz-grid-toggle"
                @click="showGrid = !showGrid"
              >
                <LayoutGrid class="size-3.5" />
                <span>
                  {{
                    $t('quiz.questionProgress', {
                      current: session.currentIndex.value + 1,
                      total: session.sessionItems.value.length,
                    })
                  }}
                </span>
              </Button>
              <span
                class="hidden shrink-0 text-xs font-medium tabular-nums lg:inline"
              >
                {{
                  $t('quiz.questionProgress', {
                    current: session.currentIndex.value + 1,
                    total: session.sessionItems.value.length,
                  })
                }}
              </span>
            </div>
            <QuizQuestionGrid
              v-if="showGrid"
              class="max-h-36 overflow-y-auto lg:hidden"
              :checked-correct-map="session.checkedCorrectMap.value"
              :checked-map="session.checkedMap.value"
              :current-index="session.currentIndex.value"
              :flagged-map="session.flaggedMap.value"
              :is-exam-mode="session.isExamMode.value"
              :items="session.sessionItems.value"
              :selected-map="session.selectedMap.value"
              @jump="handleJump"
            />
            <Progress :model-value="session.progressPct.value" />
            <div
              v-if="
                session.currentQuestion.value.topic ||
                session.currentQuestion.value.level ||
                session.currentQuestion.value.points ||
                session.currentQuestion.value.durationSeconds
              "
              class="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs text-muted-foreground"
            >
              <div class="flex flex-wrap items-center gap-1.5">
                <Badge
                  v-if="session.currentQuestion.value.topic"
                  variant="secondary"
                  class="font-mono text-[11px] font-normal"
                >
                  {{ session.currentQuestion.value.topic }}
                </Badge>
                <Badge
                  v-if="levelLabel(session.currentQuestion.value.level)"
                  variant="outline"
                  class="text-[11px] font-normal"
                >
                  {{ levelLabel(session.currentQuestion.value.level) }}
                </Badge>
              </div>
              <span class="tabular-nums">
                {{
                  $t('quiz.questionMeta', {
                    points: session.currentQuestion.value.points,
                    seconds: session.currentQuestion.value.durationSeconds,
                  })
                }}
              </span>
            </div>
            <CardTitle
              class="w-full min-w-0 pt-1 text-base leading-relaxed break-words [overflow-wrap:anywhere] sm:text-xl sm:leading-snug"
            >
              <InlineCodeText :text="session.currentQuestion.value.question" />
            </CardTitle>
          </CardHeader>

          <CardContent
            class="flex flex-col gap-3.5 p-4 pt-0 sm:gap-4 sm:p-6 sm:pt-0"
          >
            <QuizCodeTraceBlock
              v-if="
                session.currentQuestion.value.mediaType === 'code' &&
                session.currentQuestion.value.mediaContent
              "
              :code="session.currentQuestion.value.mediaContent"
              :show-trace="session.isChecked.value && !session.isExamMode.value"
              :trace="session.currentQuestion.value.trace"
            />
            <img
              v-else-if="safeImageUrl"
              :src="safeImageUrl"
              :alt="$t('quiz.questionAttachmentAlt')"
              class="mx-auto max-h-48 w-auto rounded-xl border border-border bg-slate-50 object-contain p-2 dark:bg-slate-200/95 sm:max-h-64"
            />

            <div class="flex flex-wrap items-center justify-between gap-2">
              <Badge
                :variant="session.isMultiSelect.value ? 'secondary' : 'outline'"
                class="gap-1.5 text-xs font-medium"
              >
                <CheckSquare
                  v-if="session.isMultiSelect.value"
                  class="size-3.5"
                />
                <CircleDot v-else class="size-3.5" />
                <span>{{ session.selectionHint.value }}</span>
              </Badge>
              <div class="ml-auto flex shrink-0 items-center gap-1">
                <div
                  v-if="
                    !session.isExamMode.value &&
                    (session.liveScore.value.correct > 0 ||
                      session.liveScore.value.wrong > 0)
                  "
                  class="mr-1 flex items-center gap-1.5 text-xs font-medium tabular-nums"
                  data-testid="quiz-live-score"
                >
                  <span class="inline-flex items-center gap-1 text-success">
                    <CheckCircle2 class="size-3.5" />{{
                      session.liveScore.value.correct
                    }}
                  </span>
                  <span class="inline-flex items-center gap-1 text-destructive">
                    <XCircle class="size-3.5" />{{
                      session.liveScore.value.wrong
                    }}
                  </span>
                </div>
                <Button
                  v-if="speech.speechAvailable"
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  class="size-8"
                  :aria-label="
                    speech.speakingQuestion.value
                      ? $t('quiz.stopReading')
                      : $t('quiz.readAloud')
                  "
                  :title="
                    speech.speakingQuestion.value
                      ? $t('quiz.stopReading')
                      : $t('quiz.readAloud')
                  "
                  data-testid="quiz-read-aloud-btn"
                  @click="handleReadAloud"
                >
                  <VolumeX
                    v-if="speech.speakingQuestion.value"
                    class="size-4 text-primary"
                  />
                  <Volume2 v-else class="size-4 text-muted-foreground" />
                </Button>
                <Button
                  v-if="speech.speechAvailable"
                  type="button"
                  :variant="speech.autoRead.value ? 'secondary' : 'ghost'"
                  size="sm"
                  class="h-8 gap-1 px-2 text-xs"
                  :class="
                    speech.autoRead.value
                      ? 'text-primary'
                      : 'text-muted-foreground'
                  "
                  :aria-label="
                    speech.autoRead.value
                      ? $t('quiz.autoReadOn')
                      : $t('quiz.autoReadOff')
                  "
                  :aria-pressed="speech.autoRead.value"
                  :title="
                    speech.autoRead.value
                      ? $t('quiz.autoReadOn')
                      : $t('quiz.autoReadOff')
                  "
                  data-testid="quiz-auto-read-btn"
                  @click="handleToggleAutoRead"
                >
                  <Repeat class="size-3.5" />
                  <span>{{ $t('quiz.autoRead') }}</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  class="size-8"
                  :class="
                    session.isCurrentBookmarked.value
                      ? 'text-primary'
                      : 'text-muted-foreground'
                  "
                  :aria-label="$t('quiz.bookmarkQuestion')"
                  :aria-pressed="session.isCurrentBookmarked.value"
                  :title="$t('quiz.bookmarkQuestion')"
                  data-testid="quiz-bookmark-btn"
                  @click="session.toggleBookmarkCurrent"
                >
                  <Bookmark
                    class="size-4"
                    :class="session.isCurrentBookmarked.value && 'fill-current'"
                  />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  class="size-8"
                  :class="
                    session.flaggedMap.value[session.currentQuestion.value.id]
                      ? 'text-warning'
                      : 'text-muted-foreground'
                  "
                  :aria-label="$t('quiz.flagQuestion')"
                  :aria-pressed="
                    Boolean(
                      session.flaggedMap.value[
                        session.currentQuestion.value.id
                      ],
                    )
                  "
                  :title="$t('quiz.flagQuestion')"
                  data-testid="quiz-flag-btn"
                  @click="session.toggleFlagCurrent"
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
                  @click="session.reportCurrentQuestion"
                >
                  <MessageSquareWarning class="size-4" />
                </Button>
              </div>
            </div>

            <div
              v-if="
                session.currentQuestion.value.hint && !session.isChecked.value
              "
              class="flex flex-col gap-2"
            >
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
                {{ session.currentQuestion.value.hint }}
              </div>
            </div>

            <div class="flex flex-col">
              <QuizQuestionOptions
                :is-checked="session.isChecked.value"
                :is-multi-select="session.isMultiSelect.value"
                :item="session.currentItem.value"
                :selected="session.currentSelected.value"
                :selection-hint="session.selectionHint.value"
                show-inline-explanations
                @select="session.selectOption"
              />
              <QuizFeedbackPanel
                inline-option-notes
                inline-trace
                :is-checked="session.isChecked.value"
                :is-current-correct="session.isCurrentCorrect.value"
                :item="session.currentItem.value"
                :selected="session.currentSelected.value"
                :show-speak-button="speech.speechAvailable"
                :speaking-feedback="speech.speakingFeedback.value"
                :submit-error="session.submitError.value"
                @toggle-speak="handleToggleFeedbackSpeech"
              />
            </div>
          </CardContent>
        </div>
      </Card>

      <div
        v-if="
          session.currentQuestion.value &&
          session.currentItem.value &&
          session.sessionItems.value.length > 1
        "
        class="hidden flex-col gap-2 rounded-xl border border-border bg-card p-3 lg:flex"
      >
        <span class="text-xs font-medium text-muted-foreground">
          {{ $t('quiz.questionGridToggle') }}
        </span>
        <QuizQuestionGrid
          :checked-correct-map="session.checkedCorrectMap.value"
          :checked-map="session.checkedMap.value"
          :current-index="session.currentIndex.value"
          :flagged-map="session.flaggedMap.value"
          :is-exam-mode="session.isExamMode.value"
          :items="session.sessionItems.value"
          :selected-map="session.selectedMap.value"
          @jump="handleJump"
        />
      </div>
    </div>

    <template #footer>
      <div
        v-if="session.currentQuestion.value && session.currentItem.value"
        class="mx-auto flex w-full max-w-2xl items-center justify-between gap-2 md:max-w-3xl"
      >
        <div class="flex items-center gap-2">
          <Button
            v-if="session.currentIndex.value > 0"
            type="button"
            variant="outline"
            class="h-12 shrink-0 touch-manipulation px-3.5 sm:px-4"
            @click="session.goPrevious"
          >
            <ArrowLeft data-icon="inline-start" />
            <span class="hidden sm:inline">{{ $t('quiz.prevQuestion') }}</span>
          </Button>
          <span
            class="hidden text-xs text-muted-foreground lg:inline"
            data-testid="quiz-shortcut-hint"
            >{{ $t('quiz.shortcutHint') }}</span
          >
        </div>

        <Button
          v-if="session.isExamMode.value"
          type="button"
          class="h-12 flex-1 text-base font-semibold touch-manipulation transition-transform active:scale-[0.98] sm:w-auto sm:min-w-44 sm:flex-none"
          :disabled="session.submitting.value"
          @click="session.advanceOrFinish"
        >
          <span>{{
            session.currentIndex.value + 1 < session.sessionItems.value.length
              ? $t('quiz.nextQuestion')
              : $t('quiz.submitExam')
          }}</span>
          <ArrowRight data-icon="inline-end" />
        </Button>
        <Button
          v-else-if="!session.isChecked.value"
          type="button"
          class="h-12 flex-1 text-base font-semibold touch-manipulation transition-transform active:scale-[0.98] sm:w-auto sm:min-w-44 sm:flex-none"
          :disabled="session.currentSelected.value.length === 0"
          data-testid="quiz-check-btn"
          @click="session.checkCurrent"
        >
          <span>{{ $t('quiz.checkAnswer') }}</span>
        </Button>
        <Button
          v-else
          type="button"
          class="h-12 flex-1 text-base font-semibold touch-manipulation transition-transform active:scale-[0.98] sm:w-auto sm:min-w-44 sm:flex-none"
          :disabled="session.submitting.value"
          @click="
            session.allChecked.value
              ? session.submitSessionNow()
              : session.advanceOrFinish()
          "
        >
          <span>{{
            session.allChecked.value ||
            session.currentIndex.value + 1 >= session.sessionItems.value.length
              ? $t('quiz.finishQuiz')
              : $t('quiz.nextQuestion')
          }}</span>
          <ArrowRight data-icon="inline-end" />
        </Button>
      </div>
    </template>

    <QuizVoiceGuideDialog v-model:open="voiceGuideOpen" />
  </Page>
</template>
