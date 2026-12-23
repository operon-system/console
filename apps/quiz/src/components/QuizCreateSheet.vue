<script lang="ts" setup>
import type { QuizDetailRecord, QuizQuestionRecord } from '@operon/quiz-core';

import type { DraftQuestion } from '../draft-question';

import {
  computed,
  markRaw,
  nextTick,
  onBeforeUnmount,
  reactive,
  ref,
  shallowRef,
  watch,
} from 'vue';

import {
  Alert,
  AlertDescription,
  Button,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Spinner,
} from '@operon-core/shadcn-ui';

import { Plus, Save, Search, XCircle } from '@lucide/vue';

import { buildDraftQuestions } from '../draft-question';
import { $t } from '../locales';
import { useQuizStore } from '../stores/quiz';
import QuizDraftQuestionCard from './create/QuizDraftQuestionCard.vue';
import QuizMetaFields from './create/QuizMetaFields.vue';

defineOptions({ name: 'QuizCreateSheet' });

const props = defineProps<{
  editingQuiz?: null | QuizDetailRecord;
}>();

const emit = defineEmits<{
  created: [title: string, id: string];
  updated: [title: string, id: string];
}>();

const open = defineModel<boolean>('open', { default: false });

const isEditing = computed(() => Boolean(props.editingQuiz));

interface DraftQuestionRow {
  draft: DraftQuestion;
  key: number;
}

let nextQuestionKey = 1;

function nextRowKey(): number {
  const key = nextQuestionKey;
  nextQuestionKey += 1;
  return key;
}

function createDraftRow(): DraftQuestionRow {
  return {
    draft: {
      correctIndex: '0',
      correctIndices: [],
      explanation: '',
      mediaContent: '',
      options: ['', '', '', ''],
      question: '',
      questionType: 'single',
    },
    key: nextRowKey(),
  };
}

function cloneDraft(src: DraftQuestion): DraftQuestion {
  return {
    ...(src.analogy === undefined ? {} : { analogy: src.analogy }),
    correctIndex: src.correctIndex,
    correctIndices: [...(src.correctIndices ?? [])],
    ...(src.durationSeconds === undefined
      ? {}
      : { durationSeconds: src.durationSeconds }),
    explanation: src.explanation,
    ...(src.hint === undefined ? {} : { hint: src.hint }),
    ...(src.level === undefined ? {} : { level: src.level }),
    mediaContent: src.mediaContent,
    ...(src.mediaType === undefined ? {} : { mediaType: src.mediaType }),
    ...(src.optionExplanations
      ? { optionExplanations: { ...src.optionExplanations } }
      : {}),
    options: [...src.options],
    ...(src.points === undefined ? {} : { points: src.points }),
    question: src.question,
    questionType: src.questionType ?? 'single',
    ...(src.topic === undefined ? {} : { topic: src.topic }),
    ...(src.trace ? { trace: src.trace.map((note) => ({ ...note })) } : {}),
  };
}

function questionToDraftRow(q: QuizQuestionRecord): DraftQuestionRow {
  const opts = [...q.options.slice(0, 5)];
  while (opts.length < 4) opts.push('');
  const questionType =
    q.questionType === 'multi' || q.questionType === 'survey'
      ? q.questionType
      : 'single';
  return {
    draft: {
      ...(q.analogy === undefined ? {} : { analogy: q.analogy }),
      correctIndex: String(q.correctIndices[0] ?? 0),
      correctIndices: [...q.correctIndices],
      durationSeconds: q.durationSeconds,
      explanation: q.explanation ?? '',
      ...(q.hint === undefined ? {} : { hint: q.hint }),
      id: q.id,
      ...(q.level === undefined ? {} : { level: q.level }),
      mediaContent: q.mediaContent ?? '',
      mediaType: q.mediaType,
      ...(q.optionExplanations
        ? { optionExplanations: markRaw({ ...q.optionExplanations }) }
        : {}),
      options: opts,
      points: q.points,
      question: q.question,
      questionType,
      ...(q.topic === undefined ? {} : { topic: q.topic }),
      ...(q.trace
        ? { trace: markRaw(q.trace.map((note) => ({ ...note }))) }
        : {}),
    },
    key: nextRowKey(),
  };
}

const QUESTION_BATCH = 12;
const store = useQuizStore();
const saving = ref(false);
const errMsg = ref<null | string>(null);
const questionFilter = ref('');
const debouncedQuestionFilter = ref('');
const visibleLimit = ref(QUESTION_BATCH);
const scrollBodyRef = ref<HTMLElement | null>(null);
let filterTimer: null | ReturnType<typeof setTimeout> = null;

watch(questionFilter, (val) => {
  if (filterTimer !== null) clearTimeout(filterTimer);
  const trimmed = val.trim().toLowerCase();
  if (!trimmed) {
    filterTimer = null;
    debouncedQuestionFilter.value = '';
    visibleLimit.value = QUESTION_BATCH;
    return;
  }
  filterTimer = setTimeout(() => {
    filterTimer = null;
    debouncedQuestionFilter.value = trimmed;
    visibleLimit.value = QUESTION_BATCH;
  }, 150);
});

onBeforeUnmount(() => {
  if (filterTimer !== null) {
    clearTimeout(filterTimer);
    filterTimer = null;
  }
});

const meta = reactive({
  category: 'general',
  description: '',
  difficulty: 'medium',
  logo: '',
  title: '',
});

const questions = shallowRef<DraftQuestionRow[]>([createDraftRow()]);

function resetForm() {
  meta.title = '';
  meta.category = 'general';
  meta.description = '';
  meta.difficulty = 'medium';
  meta.logo = '';
  questionFilter.value = '';
  debouncedQuestionFilter.value = '';
  visibleLimit.value = QUESTION_BATCH;
  questions.value = [createDraftRow()];
  errMsg.value = null;
}

const filteredQuestions = computed(() => {
  const q = debouncedQuestionFilter.value;
  if (!q) {
    return questions.value.map((row, idx) => ({ idx, row }));
  }
  const matched: { idx: number; row: DraftQuestionRow }[] = [];
  for (const [idx, row] of questions.value.entries()) {
    if (row.draft.question.toLowerCase().includes(q)) {
      matched.push({ idx, row });
    }
  }
  return matched;
});

const visibleQuestions = computed(() =>
  filteredQuestions.value.slice(0, visibleLimit.value),
);
const remainingQuestionsCount = computed(() =>
  Math.max(0, filteredQuestions.value.length - visibleQuestions.value.length),
);

function updateRowDraft(row: DraftQuestionRow, next: DraftQuestion) {
  row.draft = next;
}

function duplicateQuestion(index: number) {
  const src = questions.value[index];
  if (!src) return;
  const next = [...questions.value];
  next.splice(index + 1, 0, {
    draft: cloneDraft(src.draft),
    key: nextRowKey(),
  });
  questions.value = next;
}

function removeQuestion(index: number) {
  if (questions.value.length <= 1) return;
  const next = [...questions.value];
  next.splice(index, 1);
  questions.value = next;
}

watch(
  [open, () => props.editingQuiz],
  ([isOpen, quiz]) => {
    if (!isOpen) return;
    saving.value = false;
    errMsg.value = null;
    questionFilter.value = '';
    debouncedQuestionFilter.value = '';
    visibleLimit.value = QUESTION_BATCH;
    if (!quiz) {
      resetForm();
      return;
    }
    meta.title = quiz.title;
    meta.category = quiz.category || 'general';
    meta.description = quiz.description ?? '';
    meta.difficulty = quiz.difficulty || 'medium';
    meta.logo = quiz.logo ?? '';
    questions.value = quiz.questions.map((q) => questionToDraftRow(q));
  },
  { immediate: true },
);

async function addQuestion() {
  const row = createDraftRow();
  questions.value = [...questions.value, row];
  visibleLimit.value = Math.max(visibleLimit.value, questions.value.length);
  await nextTick();
  scrollBodyRef.value?.scrollTo({
    behavior: 'smooth',
    top: scrollBodyRef.value.scrollHeight,
  });
  const input = document.querySelector<HTMLInputElement>(`#quiz-q-${row.key}`);
  input?.focus({ preventScroll: true });
}

async function handleSave() {
  if (!meta.title.trim()) return;
  const { emptyCorrect, questions: validQuestions } = buildDraftQuestions(
    questions.value.map((row) => row.draft),
  );
  if (emptyCorrect.length > 0) {
    errMsg.value = $t('quiz.createErrEmptyCorrect', {
      n: emptyCorrect.join(', '),
    });
    return;
  }
  if (validQuestions.length === 0) {
    errMsg.value = $t('quiz.createErrNoQuestions');
    return;
  }

  saving.value = true;
  errMsg.value = null;
  try {
    const payload = {
      category: meta.category.trim() || 'general',
      description: meta.description.trim(),
      difficulty: meta.difficulty,
      logo: meta.logo,
      questions: validQuestions,
      source: props.editingQuiz?.source || 'manual',
      ...(props.editingQuiz?.tags === undefined
        ? {}
        : { tags: [...props.editingQuiz.tags] }),
      title: meta.title.trim(),
    };
    if (props.editingQuiz) {
      const updated = await store.updateQuiz(props.editingQuiz.id, payload);
      emit('updated', updated.title, updated.id);
      resetForm();
      open.value = false;
      return;
    }
    const created = await store.createQuiz(payload);
    if (created) {
      emit('created', created.title, created.id);
      resetForm();
      open.value = false;
    }
  } catch (error) {
    errMsg.value = error instanceof Error ? error.message : String(error);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent class="flex h-full w-full flex-col gap-0 p-0 sm:max-w-2xl">
      <SheetHeader
        class="shrink-0 border-b border-border/70 pt-5 pr-12 pb-4 pl-5 sm:pl-6"
      >
        <SheetTitle>
          {{ isEditing ? $t('quiz.editQuizTitle') : $t('quiz.createTitle') }}
        </SheetTitle>
        <SheetDescription>{{ $t('quiz.createDesc') }}</SheetDescription>
      </SheetHeader>

      <div
        ref="scrollBodyRef"
        class="flex flex-1 flex-col gap-6 overflow-y-auto px-5 py-5 sm:px-6"
      >
        <QuizMetaFields
          v-model:category="meta.category"
          v-model:description="meta.description"
          v-model:difficulty="meta.difficulty"
          v-model:logo="meta.logo"
          v-model:title="meta.title"
          id-prefix="quiz-create"
          show-description
          show-logo-picker
        />

        <Separator />

        <div class="flex flex-col gap-4">
          <InputGroup v-if="questions.length > 5">
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
            <InputGroupInput
              v-model="questionFilter"
              class="min-h-10"
              :placeholder="$t('quiz.searchQuestionsPlaceholder')"
            />
          </InputGroup>

          <QuizDraftQuestionCard
            v-for="{ idx, row } in visibleQuestions"
            :key="row.key"
            v-memo="[row.key, idx, questions.length > 1, row.draft]"
            :draft="row.draft"
            :can-remove="questions.length > 1"
            :index="idx"
            :row-key="row.key"
            @duplicate="duplicateQuestion(idx)"
            @remove="removeQuestion(idx)"
            @update:draft="(next) => updateRowDraft(row, next)"
          />

          <Button
            v-if="remainingQuestionsCount > 0"
            type="button"
            variant="outline"
            size="sm"
            class="self-center"
            @click="visibleLimit += QUESTION_BATCH"
          >
            {{ $t('common.more') }} ({{ remainingQuestionsCount }})
          </Button>

          <Button
            type="button"
            variant="outline"
            class="min-h-10 w-full border-dashed sm:w-auto sm:self-start"
            @click="addQuestion"
          >
            <Plus data-icon="inline-start" />
            <span>{{ $t('quiz.addQuestion') }}</span>
          </Button>
        </div>
      </div>

      <SheetFooter
        class="shrink-0 flex-col gap-3 border-t border-border/70 bg-background px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6"
      >
        <Alert v-if="errMsg" variant="destructive" aria-live="polite">
          <XCircle />
          <AlertDescription>{{ errMsg }}</AlertDescription>
        </Alert>
        <div class="flex w-full flex-row items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            class="min-h-10"
            @click="open = false"
          >
            {{ $t('common.cancel') }}
          </Button>
          <Button
            type="button"
            class="min-h-10"
            :disabled="saving || !meta.title.trim()"
            @click="handleSave"
          >
            <Spinner v-if="saving" data-icon="inline-start" />
            <Save v-else data-icon="inline-start" />
            <span>{{ $t('quiz.saveQuiz') }}</span>
          </Button>
        </div>
      </SheetFooter>
    </SheetContent>
  </Sheet>
</template>
