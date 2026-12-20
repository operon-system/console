<script lang="ts" setup>
import type { QuizSummaryRecord } from '@operon/quiz-core';

import type { PlaySessionOptions, PlaySourceMode } from '../utils/session';

import { reactive, watch } from 'vue';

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
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';

import { Play } from '@lucide/vue';

import { $t } from '../locales';

defineOptions({ name: 'QuizSessionDialog' });

const props = defineProps<{
  quiz: null | QuizSummaryRecord;
}>();

const emit = defineEmits<{
  start: [quiz: QuizSummaryRecord, options: PlaySessionOptions];
}>();

const open = defineModel<boolean>('open', { default: false });

const PRESETS = [10, 20, 30, 40, 50] as const;

const form = reactive<{
  count: number;
  examMode: boolean;
  limitMinutes: string;
  seed: string;
  shuffleOptions: boolean;
  shuffleQuestions: boolean;
  source: PlaySourceMode;
}>({
  count: 0,
  examMode: false,
  limitMinutes: '0',
  seed: '',
  shuffleOptions: true,
  shuffleQuestions: true,
  source: 'all',
});

watch(open, (isOpen) => {
  if (!isOpen || !props.quiz) return;
  form.count = props.quiz.questionCount >= 60 ? 20 : 0;
  form.source = 'all';
  form.examMode = false;
  form.seed = '';
  form.limitMinutes = '0';
  form.shuffleQuestions = true;
  form.shuffleOptions = true;
});

function handleStart() {
  if (!props.quiz) return;
  const limit = Number.parseInt(form.limitMinutes, 10);
  emit('start', props.quiz, {
    count: form.count > 0 ? form.count : undefined,
    examMode: form.examMode || undefined,
    limitMinutes: limit > 0 ? limit : undefined,
    seed: form.seed.trim() || undefined,
    shuffleOptions: form.shuffleOptions,
    shuffleQuestions: form.shuffleQuestions,
    source: form.source,
  });
  open.value = false;
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="gap-4 sm:max-w-md">
      <DialogHeader class="pr-8 text-left">
        <DialogTitle>{{ $t('quiz.customSessionTitle') }}</DialogTitle>
        <DialogDescription v-if="quiz">
          {{ quiz.title }} ({{
            $t('quiz.hubQuestions', { count: quiz.questionCount })
          }})
        </DialogDescription>
      </DialogHeader>

      <FieldGroup class="gap-3.5">
        <Field>
          <FieldLabel for="session-count">
            {{ $t('quiz.importAiCount') }}
          </FieldLabel>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            class="flex flex-wrap justify-start pb-1.5"
            :model-value="String(form.count)"
            @update:model-value="
              (val) => {
                if (val !== undefined && val !== '') form.count = Number(val);
              }
            "
          >
            <ToggleGroupItem
              v-for="n in PRESETS.filter((p) => p < (quiz?.questionCount ?? 0))"
              :key="n"
              :value="String(n)"
              class="h-8 px-2.5 text-xs tabular-nums"
            >
              {{ n }}
            </ToggleGroupItem>
            <ToggleGroupItem value="0" class="h-8 px-2.5 text-xs">
              {{ $t('quiz.countAll') }}
            </ToggleGroupItem>
          </ToggleGroup>
          <Input
            id="session-count"
            v-model.number="form.count"
            type="number"
            min="0"
            :max="quiz?.questionCount ?? 500"
            class="min-h-10"
            :placeholder="$t('quiz.countAll')"
          />
        </Field>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field>
            <FieldLabel for="session-source">
              {{ $t('quiz.sessionSourceLabel') }}
            </FieldLabel>
            <Select v-model="form.source">
              <SelectTrigger id="session-source" class="min-h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="all">
                    {{ $t('quiz.sessionSourceAll') }}
                  </SelectItem>
                  <SelectItem value="unseen">
                    {{ $t('quiz.sessionSourceUnseen') }}
                  </SelectItem>
                  <SelectItem value="mistakes">
                    {{ $t('quiz.sessionSourceMistakes') }}
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>

          <Field>
            <FieldLabel for="session-limit">
              {{ $t('quiz.timerModeLabel') }}
            </FieldLabel>
            <Select v-model="form.limitMinutes">
              <SelectTrigger id="session-limit" class="min-h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="0">
                    {{ $t('quiz.timerStopwatch') }}
                  </SelectItem>
                  <SelectItem value="5">
                    {{ $t('quiz.timerMinutes', { minutes: 5 }) }}
                  </SelectItem>
                  <SelectItem value="10">
                    {{ $t('quiz.timerMinutes', { minutes: 10 }) }}
                  </SelectItem>
                  <SelectItem value="15">
                    {{ $t('quiz.timerMinutes', { minutes: 15 }) }}
                  </SelectItem>
                  <SelectItem value="30">
                    {{ $t('quiz.timerMinutes', { minutes: 30 }) }}
                  </SelectItem>
                  <SelectItem value="45">
                    {{ $t('quiz.timerMinutes', { minutes: 45 }) }}
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
        </div>

        <Field>
          <FieldLabel for="session-seed">
            {{ $t('quiz.sessionSeedLabel') }}
          </FieldLabel>
          <Input
            id="session-seed"
            v-model="form.seed"
            class="min-h-10 font-mono text-xs"
            :placeholder="$t('quiz.sessionSeedPlaceholder')"
          />
        </Field>

        <div class="flex flex-col gap-3 rounded-lg border border-border/70 p-3">
          <Field orientation="horizontal" class="items-center justify-between">
            <FieldLabel for="session-shuffle-q" class="font-normal">
              {{ $t('quiz.shuffleQuestions') }}
            </FieldLabel>
            <Switch id="session-shuffle-q" v-model="form.shuffleQuestions" />
          </Field>
          <Field orientation="horizontal" class="items-center justify-between">
            <FieldLabel for="session-shuffle-o" class="font-normal">
              {{ $t('quiz.shuffleOptions') }}
            </FieldLabel>
            <Switch id="session-shuffle-o" v-model="form.shuffleOptions" />
          </Field>
          <Field orientation="horizontal" class="items-center justify-between">
            <FieldLabel for="session-exam-mode" class="font-normal">
              {{ $t('quiz.examModeLabel') }}
            </FieldLabel>
            <Switch id="session-exam-mode" v-model="form.examMode" />
          </Field>
        </div>
      </FieldGroup>

      <DialogFooter class="flex-row justify-end gap-2">
        <Button type="button" variant="outline" @click="open = false">
          {{ $t('common.cancel') }}
        </Button>
        <Button type="button" :disabled="!quiz" @click="handleStart">
          <Play data-icon="inline-start" />
          <span>{{ $t('quiz.playSolo') }}</span>
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
