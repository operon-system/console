<script lang="ts" setup>
import type { QuizQuestionRecord } from '@operon/quiz-core';

import type { PlayQuestionItem } from '../../utils/session';

import { computed, ref, watch } from 'vue';

import { EmptyState } from '@operon/common-ui';
import { isAnswerCorrect } from '@operon/quiz-core';

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Progress,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';

import { ArrowLeft, ArrowRight, RotateCcw } from '@lucide/vue';

import { usePlayShortcuts } from '../../composables/usePlayShortcuts';
import { $t } from '../../locales';
import InlineCodeText from '../InlineCodeText.vue';
import QuizCodeTraceBlock from '../play/QuizCodeTraceBlock.vue';
import QuizFeedbackPanel from '../play/QuizFeedbackPanel.vue';
import QuizQuestionGrid from '../play/QuizQuestionGrid.vue';
import QuizQuestionOptions from '../play/QuizQuestionOptions.vue';

defineOptions({ name: 'LearnQuizTab' });

const props = withDefaults(
  defineProps<{
    active?: boolean;
    initialTopic?: string;
    questions: QuizQuestionRecord[];
    quizId?: string;
  }>(),
  {
    active: true,
    initialTopic: undefined,
    quizId: '',
  },
);

const emit = defineEmits<{
  openPlay: [filter: { kind?: 'code' | 'multi'; topic?: string }];
}>();

const LEARN_STATE_PREFIX = 'operon-quiz-learn-state:v1:';

function storageKey(): null | string {
  return props.quizId
    ? `${LEARN_STATE_PREFIX}${encodeURIComponent(props.quizId)}`
    : null;
}

function restoreLearnState() {
  const key = storageKey();
  if (!key || globalThis.sessionStorage === undefined) return false;
  try {
    const raw = globalThis.sessionStorage.getItem(key);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as {
      checkedCorrectMap?: Record<string, boolean>;
      checkedMap?: Record<string, boolean>;
      currentIdx?: number;
      selectedMap?: Record<string, number[]>;
    };
    const validIds = new Set(props.questions.map((q) => q.id));
    const filterBool = (src?: Record<string, boolean>) => {
      const out: Record<string, boolean> = {};
      if (!src || typeof src !== 'object') return out;
      for (const [id, val] of Object.entries(src)) {
        if (validIds.has(id) && val) out[id] = true;
      }
      return out;
    };
    const nextSelected: Record<string, number[]> = {};
    if (parsed.selectedMap && typeof parsed.selectedMap === 'object') {
      for (const [id, val] of Object.entries(parsed.selectedMap)) {
        if (validIds.has(id) && Array.isArray(val)) {
          nextSelected[id] = val.filter((n) => typeof n === 'number');
        }
      }
    }
    selectedMap.value = nextSelected;
    checkedMap.value = filterBool(parsed.checkedMap);
    checkedCorrectMap.value = filterBool(parsed.checkedCorrectMap);
    if (
      typeof parsed.currentIdx === 'number' &&
      Number.isInteger(parsed.currentIdx) &&
      parsed.currentIdx >= 0
    ) {
      currentIdx.value = Math.min(
        parsed.currentIdx,
        Math.max(0, props.questions.length - 1),
      );
    }
    return true;
  } catch {
    return false;
  }
}

function persistLearnState() {
  const key = storageKey();
  if (!key || globalThis.sessionStorage === undefined) return;
  try {
    globalThis.sessionStorage.setItem(
      key,
      JSON.stringify({
        checkedCorrectMap: checkedCorrectMap.value,
        checkedMap: checkedMap.value,
        currentIdx: currentIdx.value,
        selectedMap: selectedMap.value,
      }),
    );
  } catch {
    // Ignore quota or restricted storage errors.
  }
}

const topicFilter = ref(props.initialTopic || 'all');
const kindFilter = ref<'all' | 'code' | 'multi' | 'wrong'>('all');
const currentIdx = ref(0);
const selectedMap = ref<Record<string, number[]>>({});
const checkedMap = ref<Record<string, boolean>>({});
const checkedCorrectMap = ref<Record<string, boolean>>({});
const hintOpen = ref<Record<string, boolean>>({});

restoreLearnState();

watch(
  () => props.initialTopic,
  (val) => {
    if (val) {
      topicFilter.value = val;
      currentIdx.value = 0;
    }
  },
);

watch(
  () => [props.quizId, props.questions] as const,
  ([nextId], [prevId]) => {
    hintOpen.value = {};
    topicFilter.value = props.initialTopic || 'all';
    kindFilter.value = 'all';
    if (nextId !== prevId && restoreLearnState()) return;
    currentIdx.value = 0;
    selectedMap.value = {};
    checkedMap.value = {};
    checkedCorrectMap.value = {};
    persistLearnState();
  },
);

watch(
  [selectedMap, checkedMap, checkedCorrectMap, currentIdx],
  persistLearnState,
  { deep: false },
);

const topicOptions = computed(() => {
  const counts = new Map<string, number>();
  for (const q of props.questions) {
    if (q.topic) counts.set(q.topic, (counts.get(q.topic) ?? 0) + 1);
  }
  return [...counts.entries()].map(([value, count]) => ({ count, value }));
});

const items = computed<PlayQuestionItem[]>(() =>
  props.questions.map((question) => ({
    optionOrder: question.options.map((_, i) => i),
    question,
  })),
);

const filteredItems = computed(() =>
  items.value.filter((item) => {
    const q = item.question;
    if (topicFilter.value !== 'all' && q.topic !== topicFilter.value) {
      return false;
    }
    if (kindFilter.value === 'code' && q.mediaType !== 'code') return false;
    if (kindFilter.value === 'multi' && q.questionType !== 'multi') {
      return false;
    }
    if (kindFilter.value === 'wrong') {
      return Boolean(checkedMap.value[q.id]) && !checkedCorrectMap.value[q.id];
    }
    return true;
  }),
);

watch([topicFilter, kindFilter], () => {
  currentIdx.value = 0;
});

watch(
  () => filteredItems.value.length,
  (len) => {
    if (currentIdx.value >= len) currentIdx.value = Math.max(0, len - 1);
  },
);

const currentItem = computed(
  () => filteredItems.value[currentIdx.value] ?? null,
);
const currentQ = computed(() => currentItem.value?.question ?? null);
const currentSelected = computed(() =>
  currentQ.value ? (selectedMap.value[currentQ.value.id] ?? []) : [],
);
const isCurrentChecked = computed(() =>
  currentQ.value ? Boolean(checkedMap.value[currentQ.value.id]) : false,
);
const isCurrentCorrect = computed(() =>
  currentQ.value ? Boolean(checkedCorrectMap.value[currentQ.value.id]) : false,
);
const isMulti = computed(
  () =>
    currentQ.value?.questionType === 'multi' ||
    currentQ.value?.questionType === 'survey',
);
const selectionHint = computed(() => {
  const t = currentQ.value?.questionType;
  if (t === 'multi') return $t('quiz.hintMulti');
  if (t === 'survey') return $t('quiz.hintSurvey');
  return $t('quiz.hintSingle');
});

const summary = computed(() => {
  let done = 0;
  let ok = 0;
  for (const q of props.questions) {
    if (checkedMap.value[q.id]) {
      done += 1;
      if (checkedCorrectMap.value[q.id]) ok += 1;
    }
  }
  return { done, ok, total: props.questions.length };
});

function levelLabel(level?: string): string {
  if (level === 'recognize') return $t('quiz.levelRecognize');
  if (level === 'understand') return $t('quiz.levelUnderstand');
  if (level === 'apply') return $t('quiz.levelApply');
  return '';
}

function handleKindChange(val: unknown) {
  if (val === 'all' || val === 'code' || val === 'multi' || val === 'wrong') {
    kindFilter.value = val;
  }
}

function handleSelect(displayIdx: number) {
  const q = currentQ.value;
  if (!q || checkedMap.value[q.id]) return;
  const cur = new Set(selectedMap.value[q.id]);
  if (isMulti.value) {
    if (cur.has(displayIdx)) cur.delete(displayIdx);
    else cur.add(displayIdx);
  } else {
    cur.clear();
    cur.add(displayIdx);
  }
  selectedMap.value = {
    ...selectedMap.value,
    [q.id]: [...cur].toSorted((a, b) => a - b),
  };
}

function handleCheck() {
  const q = currentQ.value;
  if (!q) return;
  const picked = selectedMap.value[q.id] ?? [];
  if (picked.length === 0) return;
  checkedMap.value = { ...checkedMap.value, [q.id]: true };
  checkedCorrectMap.value = {
    ...checkedCorrectMap.value,
    [q.id]: isAnswerCorrect(q, picked),
  };
}

function handleRetry() {
  const q = currentQ.value;
  if (!q) return;
  checkedMap.value = { ...checkedMap.value, [q.id]: false };
  checkedCorrectMap.value = { ...checkedCorrectMap.value, [q.id]: false };
  selectedMap.value = { ...selectedMap.value, [q.id]: [] };
}

function openExamMode() {
  const kind =
    kindFilter.value === 'code' || kindFilter.value === 'multi'
      ? kindFilter.value
      : undefined;
  const topic = topicFilter.value === 'all' ? undefined : topicFilter.value;
  emit('openPlay', { kind, topic });
}

function goNext() {
  if (currentIdx.value + 1 < filteredItems.value.length) {
    currentIdx.value += 1;
  }
}

function goPrevious() {
  if (currentIdx.value > 0) {
    currentIdx.value -= 1;
  }
}

usePlayShortcuts({
  active: () => props.active,
  canAdvance: () => currentIdx.value + 1 < filteredItems.value.length,
  canGoNext: () => currentIdx.value + 1 < filteredItems.value.length,
  canGoPrevious: () => currentIdx.value > 0,
  getOptionCount: () => currentQ.value?.options.length ?? 0,
  hasSelection: () => currentSelected.value.length > 0,
  isChecked: () => isCurrentChecked.value,
  isExamMode: () => false,
  isSubmitting: () => false,
  onAdvance: goNext,
  onCheck: handleCheck,
  onNext: goNext,
  onPrevious: goPrevious,
  onSelectOption: handleSelect,
});
</script>

<template>
  <div class="flex flex-col gap-3" data-testid="learn-quiz">
    <Card class="gap-2.5 p-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <Select v-if="topicOptions.length >= 2" v-model="topicFilter">
            <SelectTrigger
              class="h-8 min-w-44 bg-background text-xs"
              data-testid="learn-quiz-topic-filter"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">
                  {{ $t('quiz.learnAllTopics') }} ({{ questions.length }})
                </SelectItem>
                <SelectItem
                  v-for="opt in topicOptions"
                  :key="opt.value"
                  :value="opt.value"
                >
                  {{ opt.value }} ({{ opt.count }})
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            :model-value="kindFilter"
            class="flex flex-wrap justify-start"
            data-testid="learn-quiz-kind-filter"
            @update:model-value="handleKindChange"
          >
            <ToggleGroupItem value="all" class="h-8 px-2.5 text-xs">
              {{ $t('quiz.countAll') }}
            </ToggleGroupItem>
            <ToggleGroupItem value="code" class="h-8 px-2.5 text-xs">
              {{ $t('quiz.learnFilterCode') }}
            </ToggleGroupItem>
            <ToggleGroupItem value="multi" class="h-8 px-2.5 text-xs">
              {{ $t('quiz.learnFilterMulti') }}
            </ToggleGroupItem>
            <ToggleGroupItem value="wrong" class="h-8 px-2.5 text-xs">
              {{ $t('quiz.learnFilterWrong') }}
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <div
          class="flex items-center gap-3 text-xs text-muted-foreground tabular-nums"
        >
          <span>
            {{
              $t('quiz.learnCheckedCount', {
                done: summary.done,
                total: summary.total,
              })
            }}
          </span>
          <span class="font-medium text-emerald-600 dark:text-emerald-400">
            {{ $t('quiz.learnCorrectCount', { ok: summary.ok }) }}
          </span>
        </div>
      </div>
      <Progress
        :model-value="summary.total ? (summary.done / summary.total) * 100 : 0"
        class="h-1.5"
      />
    </Card>

    <div
      v-if="!currentItem || !currentQ"
      class="flex min-h-48 items-center justify-center rounded-xl border border-dashed border-border bg-card p-6"
    >
      <EmptyState
        :title="$t('quiz.hubFilterEmptyTitle')"
        :description="$t('quiz.hubFilterEmptyDesc')"
      >
        <Button
          size="sm"
          variant="outline"
          @click="
            topicFilter = 'all';
            kindFilter = 'all';
          "
        >
          {{ $t('quiz.hubFilterClear') }}
        </Button>
      </EmptyState>
    </div>

    <template v-else>
      <Card class="gap-0 overflow-hidden py-0">
        <CardHeader class="gap-2.5 p-4 sm:p-5">
          <div
            class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"
          >
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="font-semibold text-foreground tabular-nums">
                {{
                  $t('quiz.questionProgress', {
                    current: currentIdx + 1,
                    total: filteredItems.length,
                  })
                }}
              </span>
              <Badge
                v-if="currentQ.topic"
                variant="secondary"
                class="font-mono text-[11px] font-normal"
              >
                {{ currentQ.topic }}
              </Badge>
              <Badge
                v-if="levelLabel(currentQ.level)"
                variant="outline"
                class="text-[11px] font-normal"
              >
                {{ levelLabel(currentQ.level) }}
              </Badge>
              <Badge variant="outline" class="text-[11px] font-normal">
                {{ selectionHint }}
              </Badge>
            </div>
            <span class="tabular-nums">
              {{
                $t('quiz.questionMeta', {
                  points: currentQ.points,
                  seconds: currentQ.durationSeconds,
                })
              }}
            </span>
          </div>
          <CardTitle
            class="text-base leading-relaxed font-medium break-words sm:text-lg"
          >
            <InlineCodeText :text="currentQ.question" />
          </CardTitle>
        </CardHeader>

        <CardContent class="flex flex-col gap-3.5 p-4 pt-0 sm:p-5 sm:pt-0">
          <QuizCodeTraceBlock
            v-if="currentQ.mediaType === 'code' && currentQ.mediaContent"
            :code="currentQ.mediaContent"
            :show-trace="isCurrentChecked"
            :trace="currentQ.trace"
          />

          <QuizQuestionOptions
            :is-checked="isCurrentChecked"
            :is-multi-select="isMulti"
            :item="currentItem"
            :selected="currentSelected"
            :selection-hint="selectionHint"
            show-inline-explanations
            @select="handleSelect"
          />

          <div
            v-if="currentQ.hint && hintOpen[currentQ.id] && !isCurrentChecked"
            class="rounded-lg border border-dashed border-primary/40 bg-primary/5 px-3 py-2 text-xs leading-relaxed text-foreground"
            data-testid="learn-quiz-hint"
          >
            <InlineCodeText :text="currentQ.hint" />
          </div>

          <QuizFeedbackPanel
            inline-option-notes
            inline-trace
            :is-checked="isCurrentChecked"
            :is-current-correct="isCurrentCorrect"
            :item="currentItem"
            :selected="currentSelected"
            :submit-error="null"
          />

          <div
            class="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3"
          >
            <div class="flex flex-wrap items-center gap-2">
              <Button
                v-if="!isCurrentChecked && currentQ.hint"
                type="button"
                variant="outline"
                size="sm"
                class="h-8 text-xs"
                @click="
                  hintOpen = {
                    ...hintOpen,
                    [currentQ.id]: !hintOpen[currentQ.id],
                  }
                "
              >
                {{
                  hintOpen[currentQ.id]
                    ? $t('quiz.hideHint')
                    : $t('quiz.showHint')
                }}
              </Button>
              <Button
                v-if="!isCurrentChecked"
                type="button"
                size="sm"
                class="h-8 px-4 text-xs"
                :disabled="currentSelected.length === 0"
                data-testid="learn-quiz-check"
                @click="handleCheck"
              >
                {{ $t('quiz.checkAnswer') }}
              </Button>
              <Button
                v-else
                type="button"
                variant="outline"
                size="sm"
                class="h-8 text-xs"
                @click="handleRetry"
              >
                <RotateCcw data-icon="inline-start" />
                <span>{{ $t('quiz.retryQuestion') }}</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                class="h-8 text-xs text-primary"
                @click="openExamMode"
              >
                <span>{{ $t('quiz.examModeLink') }}</span>
              </Button>
            </div>

            <div class="flex items-center gap-2">
              <span
                class="hidden text-xs text-muted-foreground lg:inline"
                data-testid="learn-shortcut-hint"
              >
                {{ $t('quiz.shortcutHint') }}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                class="h-8 text-xs"
                :disabled="currentIdx === 0"
                @click="goPrevious"
              >
                <ArrowLeft data-icon="inline-start" />
                <span>{{ $t('quiz.prevQuestion') }}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                class="h-8 text-xs"
                :disabled="currentIdx >= filteredItems.length - 1"
                @click="goNext"
              >
                <span>{{ $t('quiz.nextQuestion') }}</span>
                <ArrowRight data-icon="inline-end" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <div
        v-if="filteredItems.length > 1"
        class="flex flex-col gap-2 rounded-xl border border-border bg-card p-3"
      >
        <span class="text-xs font-medium text-muted-foreground">
          {{ $t('quiz.questionGridToggle') }}
        </span>
        <QuizQuestionGrid
          :checked-correct-map="checkedCorrectMap"
          :checked-map="checkedMap"
          :current-index="currentIdx"
          :flagged-map="{}"
          :is-exam-mode="false"
          :items="filteredItems"
          :selected-map="selectedMap"
          @jump="(idx) => (currentIdx = idx)"
        />
      </div>
    </template>
  </div>
</template>
