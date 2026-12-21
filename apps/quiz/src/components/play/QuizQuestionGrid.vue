<script lang="ts" setup>
import type { PlayQuestionItem } from '../../utils/session';

import { computed } from 'vue';

import { isAnswerCorrect } from '@operon/quiz-core';

import { cn } from '@operon-core/shared/utils';

import { Check, Flag, X } from '@lucide/vue';

import { $t } from '../../locales';

defineOptions({ name: 'QuizQuestionGrid' });

const props = defineProps<{
  checkedCorrectMap?: Record<string, boolean>;
  checkedMap: Record<string, boolean>;
  currentIndex: number;
  flaggedMap: Record<string, boolean>;
  isExamMode: boolean;
  items: PlayQuestionItem[];
  selectedMap: Record<string, number[]>;
}>();

const emit = defineEmits<{
  jump: [index: number];
}>();

interface GridCell {
  ariaLabel: string;
  buttonClass: string;
  id: string;
  index: number;
  isActive: boolean;
  isFlagged: boolean;
  status: 'answered' | 'correct' | 'unanswered' | 'wrong';
}

const cells = computed<GridCell[]>(() => {
  const total = props.items.length;
  return props.items.map((item, idx) => {
    const qid = item.question.id;
    const isActive = idx === props.currentIndex;
    const isFlagged = Boolean(props.flaggedMap[qid]);
    const isDone = Boolean(props.checkedMap[qid]);
    const selected = props.selectedMap[qid] ?? [];
    const hasAnswer = selected.length > 0;

    let status: GridCell['status'] = 'unanswered';
    let stateClass =
      'bg-background border-border hover:bg-accent text-muted-foreground';

    if (!props.isExamMode && isDone) {
      let isOk = props.checkedCorrectMap?.[qid];
      if (isOk === undefined) {
        const origSelected: number[] = [];
        for (const displayIdx of selected) {
          const origIdx = item.optionOrder[displayIdx];
          if (origIdx !== undefined) origSelected.push(origIdx);
        }
        isOk = isAnswerCorrect(item.question, origSelected);
      }
      if (isOk) {
        status = 'correct';
        stateClass =
          'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
      } else {
        status = 'wrong';
        stateClass = 'bg-destructive/15 border-destructive/60 text-destructive';
      }
    } else if (hasAnswer) {
      status = 'answered';
      stateClass = 'bg-primary/15 border-primary/50 text-primary';
    }

    const labelParts = [
      $t('quiz.questionProgress', { current: idx + 1, total }),
    ];
    if (status === 'correct') labelParts.push($t('quiz.correctBadge'));
    if (status === 'wrong') labelParts.push($t('quiz.wrongBadge'));
    if (isFlagged) labelParts.push($t('quiz.flagQuestion'));

    return {
      ariaLabel: labelParts.join(', '),
      buttonClass: cn(
        'relative flex h-8 min-w-8 items-center justify-center gap-0.5 rounded-md border px-1.5 text-xs font-medium tabular-nums transition-colors',
        isActive && 'ring-offset-background ring-primary ring-2 ring-offset-1',
        stateClass,
        isFlagged && 'border-amber-500/80',
      ),
      id: qid,
      index: idx,
      isActive,
      isFlagged,
      status,
    };
  });
});
</script>

<template>
  <div
    role="navigation"
    :aria-label="$t('quiz.questionGridToggle')"
    class="flex flex-wrap gap-1.5 rounded-lg border border-border/70 bg-muted/20 p-2"
    data-testid="quiz-question-grid"
  >
    <button
      v-for="cell in cells"
      :key="cell.id"
      type="button"
      :class="cell.buttonClass"
      :aria-label="cell.ariaLabel"
      :aria-current="cell.isActive ? 'step' : undefined"
      @click="emit('jump', cell.index)"
    >
      <span>{{ cell.index + 1 }}</span>
      <Check
        v-if="cell.status === 'correct'"
        aria-hidden="true"
        class="size-2.5 shrink-0 stroke-[3]"
      />
      <X
        v-else-if="cell.status === 'wrong'"
        aria-hidden="true"
        class="size-2.5 shrink-0 stroke-[3]"
      />
      <Flag
        v-if="cell.isFlagged"
        aria-hidden="true"
        class="absolute -top-1.5 -right-1.5 size-2.5 fill-amber-500 text-amber-600 dark:text-amber-400"
      />
    </button>
  </div>
</template>
