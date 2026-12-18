<script lang="ts" setup>
import type { DraftQuestion } from '../draft-question';

import { reactive, ref } from 'vue';

import {
  Alert,
  AlertDescription,
  Button,
  Field,
  FieldGroup,
  FieldLabel,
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
  created: [title: string];
}>();

const open = defineModel<boolean>('open', { default: false });

function emptyDraftQuestion(): DraftQuestion {
  return {
    correctIndex: '0',
    explanation: '',
    mediaContent: '',
    options: ['', '', '', ''],
    question: '',
  };
}

const store = useQuizStore();
const saving = ref(false);
const errMsg = ref<null | string>(null);

const meta = reactive({
  category: 'general',
  description: '',
  difficulty: 'medium',
  title: '',
});

const questions = ref<DraftQuestion[]>([emptyDraftQuestion()]);

function addQuestion() {
  questions.value.push(emptyDraftQuestion());
}

function removeQuestion(index: number) {
  if (questions.value.length <= 1) return;
  questions.value.splice(index, 1);
}

async function handleSave() {
  if (!meta.title.trim()) return;
  const { emptyCorrect, questions: validQuestions } = buildDraftQuestions(
    questions.value,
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
      emit('created', created.title);
      meta.title = '';
      meta.description = '';
      questions.value = [emptyDraftQuestion()];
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
    <SheetContent
      class="flex w-full flex-col gap-4 overflow-y-auto sm:max-w-2xl"
    >
      <SheetHeader>
        <SheetTitle>{{ $t('quiz.createTitle') }}</SheetTitle>
        <SheetDescription>{{ $t('quiz.createDesc') }}</SheetDescription>
      </SheetHeader>

      <FieldGroup>
        <Field>
          <FieldLabel for="quiz-create-title">
            {{ $t('quiz.importQuizTitle') }}
          </FieldLabel>
          <Input id="quiz-create-title" v-model="meta.title" />
        </Field>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field>
            <FieldLabel for="quiz-create-cat">
              {{ $t('quiz.importQuizCategory') }}
            </FieldLabel>
            <Input id="quiz-create-cat" v-model="meta.category" />
          </Field>
          <Field>
            <FieldLabel>{{ $t('quiz.aiDifficulty') }}</FieldLabel>
            <Select v-model="meta.difficulty">
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="easy">{{ $t('quiz.aiEasy') }}</SelectItem>
                  <SelectItem value="medium">
                    {{ $t('quiz.aiMedium') }}
                  </SelectItem>
                  <SelectItem value="hard">{{ $t('quiz.aiHard') }}</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
        </div>
      </FieldGroup>

      <Separator />

      <div class="flex flex-col gap-5">
        <div
          v-for="(item, idx) in questions"
          :key="idx"
          class="flex flex-col gap-3 rounded-lg border border-border/70 p-4"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-medium text-muted-foreground">
              #{{ idx + 1 }}
            </span>
            <Button
              v-if="questions.length > 1"
              type="button"
              size="sm"
              variant="ghost"
              @click="removeQuestion(idx)"
            >
              <Trash2 data-icon="inline-start" />
              <span>{{ $t('quiz.removeQuestion') }}</span>
            </Button>
          </div>

          <FieldGroup>
            <Field>
              <FieldLabel>{{ $t('quiz.questionLabel') }}</FieldLabel>
              <Input v-model="item.question" />
            </Field>

            <RadioGroup
              v-model="item.correctIndex"
              class="grid grid-cols-1 gap-2 sm:grid-cols-2"
            >
              <Field v-for="optIdx in 4" :key="optIdx">
                <div class="flex items-center gap-2">
                  <RadioGroupItem
                    :id="`q-${idx}-opt-${optIdx}`"
                    :value="String(optIdx - 1)"
                  />
                  <Input
                    v-model="item.options[optIdx - 1]"
                    :placeholder="$t('quiz.optionPlaceholder', { n: optIdx })"
                  />
                </div>
              </Field>
            </RadioGroup>

            <Field>
              <FieldLabel>{{ $t('quiz.codeSnippetLabel') }}</FieldLabel>
              <Textarea
                v-model="item.mediaContent"
                rows="2"
                class="font-mono text-xs"
              />
            </Field>

            <Field>
              <FieldLabel>{{ $t('quiz.explanationLabel') }}</FieldLabel>
              <Input v-model="item.explanation" />
            </Field>
          </FieldGroup>
        </div>

        <Button type="button" variant="outline" size="sm" @click="addQuestion">
          <Plus data-icon="inline-start" />
          <span>{{ $t('quiz.addQuestion') }}</span>
        </Button>
      </div>

      <Alert v-if="errMsg" variant="destructive">
        <XCircle />
        <AlertDescription>{{ errMsg }}</AlertDescription>
      </Alert>

      <SheetFooter>
        <Button type="button" variant="outline" @click="open = false">
          {{ $t('common.cancel') }}
        </Button>
        <Button
          type="button"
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
