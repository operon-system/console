<script lang="ts" setup>
import type { DraftQuestion } from '../draft-question';

import { nextTick, reactive, ref } from 'vue';

import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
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

import { Plus, Save, Trash2, XCircle } from '@lucide/vue';

import { buildDraftQuestions } from '../draft-question';
import { $t } from '../locales';
import { useQuizStore } from '../stores/quiz';

const emit = defineEmits<{
  created: [title: string, id: string];
}>();

const open = defineModel<boolean>('open', { default: false });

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
      explanation: '',
      mediaContent: '',
      options: ['', '', '', ''],
      question: '',
    },
    key,
  };
}

const store = useQuizStore();
const saving = ref(false);
const errMsg = ref<null | string>(null);
const scrollBodyRef = ref<HTMLElement | null>(null);

const meta = reactive({
  category: 'general',
  description: '',
  difficulty: 'medium',
  title: '',
});

const questions = ref<DraftQuestionRow[]>([createDraftRow()]);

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
    const created = await store.createQuiz({
      category: meta.category.trim() || 'general',
      description: meta.description.trim(),
      difficulty: meta.difficulty,
      questions: validQuestions,
      source: 'manual',
      title: meta.title.trim(),
    });
    if (created) {
      emit('created', created.title, created.id);
      meta.title = '';
      meta.description = '';
      questions.value = [createDraftRow()];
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
        <SheetTitle>{{ $t('quiz.createTitle') }}</SheetTitle>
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
          <Card
            v-for="(row, idx) in questions"
            :key="row.key"
            class="gap-4 py-4 shadow-none sm:py-5"
          >
            <CardHeader
              class="flex flex-row items-center justify-between gap-2 px-4 sm:px-5"
            >
              <CardTitle class="text-sm font-medium text-foreground">
                {{ $t('quiz.questionLabel') }} #{{ idx + 1 }}
              </CardTitle>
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
            </CardHeader>

            <CardContent class="px-4 sm:px-5">
              <FieldGroup class="gap-4">
                <Field>
                  <FieldLabel :for="`quiz-q-${row.key}`">
                    {{ $t('quiz.questionLabel') }}
                  </FieldLabel>
                  <Input
                    :id="`quiz-q-${row.key}`"
                    v-model="row.draft.question"
                    class="min-h-10"
                  />
                </Field>

                <FieldSet class="gap-2">
                  <FieldLegend variant="label" class="mb-1 text-sm">
                    {{ $t('quiz.correctAnswer') }}
                  </FieldLegend>
                  <RadioGroup
                    v-model="row.draft.correctIndex"
                    class="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                  >
                    <div
                      v-for="optIdx in 4"
                      :key="optIdx"
                      class="flex items-center gap-2.5"
                    >
                      <RadioGroupItem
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
