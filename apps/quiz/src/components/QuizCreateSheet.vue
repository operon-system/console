<script lang="ts" setup>
import type { QuizDetailRecord } from '@operon/quiz-core';

import type { DraftQuestion } from '../draft-question';

import { computed, nextTick, reactive, ref, watch } from 'vue';

import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Field,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  Input,
  RadioGroup,
  RadioGroupItem,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Spinner,
  Textarea,
} from '@operon-core/shadcn-ui';

import { Copy, Plus, Save, Search, Trash2, XCircle } from '@lucide/vue';

import { buildDraftQuestions } from '../draft-question';
import { $t } from '../locales';
import { useQuizStore } from '../stores/quiz';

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

function createDraftRow(): DraftQuestionRow {
  const key = nextQuestionKey;
  nextQuestionKey += 1;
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
    key,
  };
}

const store = useQuizStore();
const saving = ref(false);
const errMsg = ref<null | string>(null);
const questionFilter = ref('');
const scrollBodyRef = ref<HTMLElement | null>(null);

const meta = reactive({
  category: 'general',
  description: '',
  difficulty: 'medium',
  title: '',
});

const questions = ref<DraftQuestionRow[]>([createDraftRow()]);

function resetForm() {
  meta.title = '';
  meta.category = 'general';
  meta.description = '';
  meta.difficulty = 'medium';
  questionFilter.value = '';
  questions.value = [createDraftRow()];
  errMsg.value = null;
}

const filteredQuestions = computed(() => {
  const q = questionFilter.value.trim().toLowerCase();
  return questions.value
    .map((row, idx) => ({ idx, row }))
    .filter(({ row }) =>
      q ? row.draft.question.toLowerCase().includes(q) : true,
    );
});

function duplicateQuestion(index: number) {
  const src = questions.value[index];
  if (!src) return;
  const key = nextQuestionKey;
  nextQuestionKey += 1;
  questions.value.splice(index + 1, 0, {
    draft: {
      correctIndex: src.draft.correctIndex,
      correctIndices: [...(src.draft.correctIndices ?? [])],
      explanation: src.draft.explanation,
      mediaContent: src.draft.mediaContent,
      options: [...src.draft.options],
      question: src.draft.question,
      questionType: src.draft.questionType ?? 'single',
    },
    key,
  });
}

function addFifthOption(row: DraftQuestionRow) {
  if (row.draft.options.length < 5) {
    row.draft.options.push('');
  }
}

function toggleMultiCorrect(row: DraftQuestionRow, optZeroIdx: number) {
  const current = row.draft.correctIndices ?? [];
  row.draft.correctIndices = current.includes(optZeroIdx)
    ? current.filter((i) => i !== optZeroIdx)
    : [...current, optZeroIdx].toSorted((a, b) => a - b);
}

watch(
  [open, () => props.editingQuiz],
  ([isOpen, quiz]) => {
    if (!isOpen) return;
    errMsg.value = null;
    questionFilter.value = '';
    if (!quiz) {
      resetForm();
      return;
    }
    meta.title = quiz.title;
    meta.category = quiz.category || 'general';
    meta.description = quiz.description ?? '';
    meta.difficulty = quiz.difficulty || 'medium';
    questions.value = quiz.questions.map((q) => {
      const opts = [...q.options.slice(0, 5)];
      while (opts.length < 4) opts.push('');
      const qType =
        q.questionType === 'multi' || q.questionType === 'survey'
          ? q.questionType
          : 'single';
      const key = nextQuestionKey;
      nextQuestionKey += 1;
      return {
        draft: {
          correctIndex: String(q.correctIndices[0] ?? 0),
          correctIndices: [...q.correctIndices],
          explanation: q.explanation ?? '',
          id: q.id,
          mediaContent: q.mediaType === 'code' ? q.mediaContent : '',
          options: opts,
          question: q.question,
          questionType: qType,
        },
        key,
      };
    });
  },
  { immediate: true },
);

async function addQuestion() {
  const row = createDraftRow();
  questions.value.push(row);
  await nextTick();
  scrollBodyRef.value?.scrollTo({
    behavior: 'smooth',
    top: scrollBodyRef.value.scrollHeight,
  });
  const input = document.querySelector<HTMLInputElement>(`#quiz-q-${row.key}`);
  input?.focus({ preventScroll: true });
}

function removeQuestion(index: number) {
  if (questions.value.length <= 1) return;
  questions.value.splice(index, 1);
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
      questions: validQuestions,
      source: props.editingQuiz?.source || 'manual',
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
        <FieldGroup class="gap-4">
          <Field>
            <FieldLabel for="quiz-create-title">
              {{ $t('quiz.importQuizTitle') }}
            </FieldLabel>
            <Input
              id="quiz-create-title"
              v-model="meta.title"
              class="min-h-10"
            />
          </Field>

          <Field>
            <FieldLabel for="quiz-create-desc">
              {{ $t('quiz.quizDescLabel') }}
            </FieldLabel>
            <Textarea
              id="quiz-create-desc"
              v-model="meta.description"
              rows="2"
            />
          </Field>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel for="quiz-create-cat">
                {{ $t('quiz.importQuizCategory') }}
              </FieldLabel>
              <Input
                id="quiz-create-cat"
                v-model="meta.category"
                class="min-h-10"
              />
            </Field>
            <Field>
              <FieldLabel for="quiz-create-difficulty">
                {{ $t('quiz.aiDifficulty') }}
              </FieldLabel>
              <Select v-model="meta.difficulty">
                <SelectTrigger id="quiz-create-difficulty" class="min-h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="easy">
                      {{ $t('quiz.aiEasy') }}
                    </SelectItem>
                    <SelectItem value="medium">
                      {{ $t('quiz.aiMedium') }}
                    </SelectItem>
                    <SelectItem value="hard">
                      {{ $t('quiz.aiHard') }}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
          </div>
        </FieldGroup>

        <Separator />

        <div class="flex flex-col gap-4">
          <div v-if="questions.length > 5" class="relative">
            <Search
              class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              v-model="questionFilter"
              class="min-h-10 pl-9"
              :placeholder="$t('quiz.searchQuestionsPlaceholder')"
            />
          </div>

          <Card
            v-for="{ idx, row } in filteredQuestions"
            :key="row.key"
            class="gap-4 py-4 shadow-none sm:py-5"
          >
            <CardHeader
              class="flex flex-row items-center justify-between gap-2 px-4 sm:px-5"
            >
              <CardTitle class="text-sm font-medium text-foreground">
                {{ $t('quiz.questionLabel') }} #{{ idx + 1 }}
              </CardTitle>
              <div class="flex items-center gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  class="min-h-9 text-muted-foreground hover:text-foreground"
                  :aria-label="`${$t('quiz.duplicateQuestion')} #${idx + 1}`"
                  :title="$t('quiz.duplicateQuestion')"
                  @click="duplicateQuestion(idx)"
                >
                  <Copy class="size-4" />
                </Button>
                <Button
                  v-if="questions.length > 1"
                  type="button"
                  size="sm"
                  variant="ghost"
                  class="min-h-9 text-muted-foreground hover:text-destructive"
                  :aria-label="`${$t('quiz.removeQuestion')} #${idx + 1}`"
                  @click="removeQuestion(idx)"
                >
                  <Trash2 data-icon="inline-start" />
                  <span>{{ $t('quiz.removeQuestion') }}</span>
                </Button>
              </div>
            </CardHeader>

            <CardContent class="px-4 sm:px-5">
              <FieldGroup class="gap-4">
                <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Field class="sm:col-span-2">
                    <FieldLabel :for="`quiz-q-${row.key}`">
                      {{ $t('quiz.questionLabel') }}
                    </FieldLabel>
                    <Input
                      :id="`quiz-q-${row.key}`"
                      v-model="row.draft.question"
                      class="min-h-10"
                    />
                  </Field>
                  <Field>
                    <FieldLabel :for="`quiz-type-${row.key}`">
                      {{ $t('quiz.questionType') }}
                    </FieldLabel>
                    <Select
                      :model-value="row.draft.questionType ?? 'single'"
                      @update:model-value="
                        (val) => {
                          row.draft.questionType =
                            val === 'multi' || val === 'survey'
                              ? val
                              : 'single';
                        }
                      "
                    >
                      <SelectTrigger
                        :id="`quiz-type-${row.key}`"
                        class="min-h-10"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="single">
                            {{ $t('quiz.typeSingle') }}
                          </SelectItem>
                          <SelectItem value="multi">
                            {{ $t('quiz.typeMulti') }}
                          </SelectItem>
                          <SelectItem value="survey">
                            {{ $t('quiz.typeSurvey') }}
                          </SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                </div>

                <FieldSet class="gap-2">
                  <FieldLegend variant="label" class="mb-1 text-sm">
                    {{
                      row.draft.questionType === 'survey'
                        ? $t('quiz.hintSurvey')
                        : row.draft.questionType === 'multi'
                          ? $t('quiz.hintMulti')
                          : $t('quiz.correctAnswer')
                    }}
                  </FieldLegend>
                  <div
                    v-if="row.draft.questionType === 'multi'"
                    class="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                  >
                    <div
                      v-for="optIdx in row.draft.options.length"
                      :key="optIdx"
                      class="flex items-center gap-2.5"
                    >
                      <Checkbox
                        :id="`q-${row.key}-mopt-${optIdx}`"
                        :model-value="
                          (row.draft.correctIndices ?? []).includes(optIdx - 1)
                        "
                        :aria-label="
                          $t('quiz.selectCorrectOptionAria', { n: optIdx })
                        "
                        @update:model-value="
                          toggleMultiCorrect(row, optIdx - 1)
                        "
                      />
                      <Input
                        v-model="row.draft.options[optIdx - 1]"
                        class="min-h-10 flex-1"
                        :aria-label="
                          $t('quiz.optionPlaceholder', { n: optIdx })
                        "
                        :placeholder="
                          $t('quiz.optionPlaceholder', { n: optIdx })
                        "
                      />
                    </div>
                  </div>
                  <RadioGroup
                    v-else
                    v-model="row.draft.correctIndex"
                    class="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                  >
                    <div
                      v-for="optIdx in row.draft.options.length"
                      :key="optIdx"
                      class="flex items-center gap-2.5"
                    >
                      <RadioGroupItem
                        v-if="row.draft.questionType !== 'survey'"
                        :id="`q-${row.key}-opt-${optIdx}`"
                        :value="String(optIdx - 1)"
                        :aria-label="
                          $t('quiz.selectCorrectOptionAria', { n: optIdx })
                        "
                      />
                      <Input
                        v-model="row.draft.options[optIdx - 1]"
                        class="min-h-10 flex-1"
                        :aria-label="
                          $t('quiz.optionPlaceholder', { n: optIdx })
                        "
                        :placeholder="
                          $t('quiz.optionPlaceholder', { n: optIdx })
                        "
                      />
                    </div>
                  </RadioGroup>
                  <Button
                    v-if="row.draft.options.length < 5"
                    type="button"
                    variant="ghost"
                    size="sm"
                    class="mt-1 h-8 self-start px-2 text-xs text-muted-foreground"
                    @click="addFifthOption(row)"
                  >
                    <Plus data-icon="inline-start" />
                    <span>{{ $t('quiz.addOption') }}</span>
                  </Button>
                </FieldSet>

                <Field>
                  <FieldLabel :for="`quiz-code-${row.key}`">
                    {{ $t('quiz.codeSnippetLabel') }}
                  </FieldLabel>
                  <Textarea
                    :id="`quiz-code-${row.key}`"
                    v-model="row.draft.mediaContent"
                    rows="2"
                    class="font-mono text-xs"
                  />
                </Field>

                <Field>
                  <FieldLabel :for="`quiz-exp-${row.key}`">
                    {{ $t('quiz.explanationLabel') }}
                  </FieldLabel>
                  <Input
                    :id="`quiz-exp-${row.key}`"
                    v-model="row.draft.explanation"
                    class="min-h-10"
                  />
                </Field>
              </FieldGroup>
            </CardContent>
          </Card>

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

        <Alert v-if="errMsg" variant="destructive" aria-live="polite">
          <XCircle />
          <AlertDescription>{{ errMsg }}</AlertDescription>
        </Alert>
      </div>

      <SheetFooter
        class="shrink-0 flex-row items-center justify-end gap-2 border-t border-border/70 bg-background px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6"
      >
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
      </SheetFooter>
    </SheetContent>
  </Sheet>
</template>
