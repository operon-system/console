<script lang="ts" setup>
import type { QuizDetailRecord } from '@operon/quiz-core';

import { reactive, ref } from 'vue';

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldGroup,
  FieldLabel,
  Input,
  Switch,
} from '@operon-core/shadcn-ui';

import { Printer } from '@lucide/vue';

import { $t } from '../locales';
import { openPrintWorksheet } from '../utils/print';

defineOptions({ name: 'QuizPrintDialog' });

const props = defineProps<{
  quiz: null | QuizDetailRecord;
}>();

const open = defineModel<boolean>('open', { default: false });

const form = reactive({
  codeCount: 1,
  count: 0,
  includeAnswerKey: true,
  includeExplanations: false,
  shuffleOptions: true,
  shuffleQuestions: true,
  startingCode: 101,
});
const printing = ref(false);

function handlePrint() {
  if (!props.quiz) return;
  printing.value = true;
  try {
    openPrintWorksheet(props.quiz, {
      codeCount: form.codeCount,
      count: form.count > 0 ? form.count : undefined,
      includeAnswerKey: form.includeAnswerKey,
      includeExplanations: form.includeExplanations,
      labels: {
        answerKey: $t('quiz.printAnswerKey'),
        className: $t('quiz.printClass'),
        date: $t('quiz.printDate'),
        examCode: $t('quiz.printExamCode'),
        explanation: $t('quiz.explanationHeading'),
        fullName: $t('quiz.printFullName'),
        score: $t('quiz.scoreLabel'),
      },
      lang: props.quiz.language,
      shuffleOptions: form.shuffleOptions,
      shuffleQuestions: form.shuffleQuestions,
      startingCode: form.startingCode,
    });
    open.value = false;
  } finally {
    printing.value = false;
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="gap-4 sm:max-w-md">
      <DialogHeader class="pr-8 text-left">
        <DialogTitle>{{ $t('quiz.printTitle') }}</DialogTitle>
        <DialogDescription>
          {{ quiz?.title }} — {{ $t('quiz.printDesc') }}
        </DialogDescription>
      </DialogHeader>

      <FieldGroup class="gap-3.5">
        <div class="grid grid-cols-2 gap-3">
          <Field>
            <FieldLabel for="print-code-count">
              {{ $t('quiz.printCodeCount') }}
            </FieldLabel>
            <Input
              id="print-code-count"
              v-model.number="form.codeCount"
              type="number"
              min="1"
              max="4"
              class="min-h-10"
            />
          </Field>
          <Field>
            <FieldLabel for="print-start-code">
              {{ $t('quiz.printStartCode') }}
            </FieldLabel>
            <Input
              id="print-start-code"
              v-model.number="form.startingCode"
              type="number"
              min="1"
              class="min-h-10"
            />
          </Field>
        </div>

        <Field>
          <FieldLabel for="print-q-count">
            {{ $t('quiz.printQuestionLimit') }}
          </FieldLabel>
          <Input
            id="print-q-count"
            v-model.number="form.count"
            type="number"
            min="0"
            :max="quiz?.questions.length ?? 200"
            class="min-h-10"
          />
        </Field>

        <div class="flex flex-col gap-3 rounded-lg border border-border/70 p-3">
          <Field orientation="horizontal" class="items-center justify-between">
            <FieldLabel for="print-shuffle-q" class="font-normal">
              {{ $t('quiz.shuffleQuestions') }}
            </FieldLabel>
            <Switch id="print-shuffle-q" v-model="form.shuffleQuestions" />
          </Field>
          <Field orientation="horizontal" class="items-center justify-between">
            <FieldLabel for="print-shuffle-o" class="font-normal">
              {{ $t('quiz.shuffleOptions') }}
            </FieldLabel>
            <Switch id="print-shuffle-o" v-model="form.shuffleOptions" />
          </Field>
          <Field orientation="horizontal" class="items-center justify-between">
            <FieldLabel for="print-include-key" class="font-normal">
              {{ $t('quiz.printIncludeKey') }}
            </FieldLabel>
            <Switch id="print-include-key" v-model="form.includeAnswerKey" />
          </Field>
          <Field
            v-if="form.includeAnswerKey"
            orientation="horizontal"
            class="items-center justify-between"
          >
            <FieldLabel for="print-include-exp" class="font-normal">
              {{ $t('quiz.printIncludeExplanations') }}
            </FieldLabel>
            <Switch id="print-include-exp" v-model="form.includeExplanations" />
          </Field>
        </div>
      </FieldGroup>

      <DialogFooter class="flex-row justify-end gap-2">
        <Button type="button" variant="outline" @click="open = false">
          {{ $t('common.cancel') }}
        </Button>
        <Button
          type="button"
          :disabled="!quiz || printing"
          @click="handlePrint"
        >
          <Printer data-icon="inline-start" />
          <span>{{ $t('quiz.printAction') }}</span>
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
