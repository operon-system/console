<script lang="ts" setup>
import type { PlayQuestionItem } from '../../utils/session';

import { computed } from 'vue';

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
} from '@operon-core/shadcn-ui';

import { CheckCircle2, Volume2, VolumeX, XCircle } from '@lucide/vue';

import { $t } from '../../locales';
import { optionLetter } from '../../utils/constants';
import InlineCodeText from '../InlineCodeText.vue';

defineOptions({ name: 'QuizFeedbackPanel' });

const props = withDefaults(
  defineProps<{
    inlineOptionNotes?: boolean;
    inlineTrace?: boolean;
    isChecked: boolean;
    isCurrentCorrect: boolean;
    item: PlayQuestionItem;
    selected: number[];
    showSpeakButton?: boolean;
    speakingFeedback?: boolean;
    submitError: null | string;
  }>(),
  {
    inlineOptionNotes: false,
    inlineTrace: false,
    showSpeakButton: false,
    speakingFeedback: false,
  },
);

const emit = defineEmits<{
  toggleSpeak: [];
}>();

const currentAnalogy = computed(() => props.item.question.analogy ?? '');
const currentTrace = computed(() => props.item.question.trace ?? []);

const wrongOptionNotes = computed(() => {
  if (props.inlineOptionNotes) return [];
  const map = props.item.question.optionExplanations ?? {};
  const correctSet = new Set(props.item.question.correctIndices);
  return props.selected
    .filter((displayIdx) => {
      const origIdx = props.item.optionOrder[displayIdx];
      return origIdx !== undefined && !correctSet.has(origIdx);
    })
    .map((displayIdx) => {
      const origIdx = props.item.optionOrder[displayIdx];
      const note = origIdx === undefined ? undefined : map[String(origIdx)];
      return note ? { idx: displayIdx, note } : null;
    })
    .filter((v): v is { idx: number; note: string } => v !== null);
});
</script>

<template>
  <div aria-live="polite" class="flex flex-col">
    <Alert
      v-if="isChecked"
      :variant="isCurrentCorrect ? 'default' : 'destructive'"
      :class="
        isCurrentCorrect
          ? 'mt-3.5 border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 *:data-[slot=alert-description]:text-emerald-800/90 dark:*:data-[slot=alert-description]:text-emerald-200/90 sm:mt-4'
          : 'mt-3.5 sm:mt-4'
      "
    >
      <CheckCircle2 v-if="isCurrentCorrect" />
      <XCircle v-else />
      <AlertTitle class="flex items-center justify-between gap-2">
        <span>{{
          isCurrentCorrect ? $t('quiz.correctBadge') : $t('quiz.wrongBadge')
        }}</span>
        <Button
          v-if="showSpeakButton"
          type="button"
          variant="ghost"
          size="icon-sm"
          class="-my-1 -mr-1 size-7 shrink-0"
          :aria-label="
            speakingFeedback ? $t('quiz.stopReading') : $t('quiz.readFeedback')
          "
          :title="
            speakingFeedback ? $t('quiz.stopReading') : $t('quiz.readFeedback')
          "
          data-testid="quiz-read-feedback-btn"
          @click="emit('toggleSpeak')"
        >
          <VolumeX v-if="speakingFeedback" class="size-3.5" />
          <Volume2 v-else class="size-3.5 opacity-80" />
        </Button>
      </AlertTitle>
      <AlertDescription v-if="item.question.explanation">
        <div>
          <InlineCodeText :text="item.question.explanation" />
        </div>
        <ul
          v-if="wrongOptionNotes.length > 0"
          class="mt-2 flex list-disc flex-col gap-1 pl-4 text-sm"
          data-testid="quiz-wrong-notes"
        >
          <li v-for="noteItem in wrongOptionNotes" :key="noteItem.idx">
            <strong>{{ optionLetter(noteItem.idx) }}.</strong>{{ ' ' }}
            <InlineCodeText :text="noteItem.note" />
          </li>
        </ul>
      </AlertDescription>
    </Alert>

    <div
      v-if="isChecked && currentAnalogy"
      class="mt-3.5 rounded-lg border border-border/70 bg-muted/40 px-3 py-2.5 text-sm leading-relaxed text-foreground sm:mt-4"
      data-testid="quiz-analogy"
    >
      <span class="font-semibold">{{ $t('quiz.analogyLabel') }}: </span>
      <InlineCodeText :text="currentAnalogy" />
    </div>

    <div
      v-if="isChecked && !inlineTrace && currentTrace.length > 0"
      class="mt-3.5 rounded-lg border border-border/70 bg-muted/40 px-3 py-2.5 text-sm text-foreground sm:mt-4"
      data-testid="quiz-trace"
    >
      <div class="mb-1 font-semibold">{{ $t('quiz.traceLabel') }}</div>
      <ul class="flex flex-col gap-1">
        <li v-for="(step, idx) in currentTrace" :key="`${step.line}-${idx}`">
          <Badge variant="outline" class="mr-1.5 font-mono text-[11px]">
            {{ $t('quiz.traceLine', { line: step.line }) }}
          </Badge>
          <InlineCodeText :text="step.note" />
        </li>
      </ul>
    </div>

    <Alert v-if="submitError" variant="destructive" class="mt-3.5 sm:mt-4">
      <XCircle />
      <AlertTitle>{{ $t('quiz.submitFailed') }}</AlertTitle>
      <AlertDescription>{{ submitError }}</AlertDescription>
    </Alert>
  </div>
</template>
