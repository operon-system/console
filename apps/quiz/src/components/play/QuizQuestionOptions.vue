<script lang="ts" setup>
import type { PlayQuestionItem } from '../../utils/session';

import { computed } from 'vue';

import { Badge, Button } from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { Check } from '@lucide/vue';

import { $t } from '../../locales';
import { optionLetter } from '../../utils/constants';
import InlineCodeText from '../InlineCodeText.vue';

defineOptions({ name: 'QuizQuestionOptions' });

const props = withDefaults(
  defineProps<{
    isChecked: boolean;
    isMultiSelect: boolean;
    item: PlayQuestionItem;
    selected: number[];
    selectionHint: string;
    showInlineExplanations?: boolean;
  }>(),
  {
    showInlineExplanations: false,
  },
);

const emit = defineEmits<{
  select: [index: number];
}>();

const renderedOptions = computed(() => {
  const selectedSet = new Set(props.selected);
  const correctSet = new Set(props.item.question.correctIndices);
  const explanationMap = props.item.question.optionExplanations ?? {};
  const checked = props.isChecked;
  const multi = props.isMultiSelect;
  return props.item.optionOrder.map((origIdx, displayIdx) => {
    const isSelected = selectedSet.has(displayIdx);
    const isCorrect = correctSet.has(origIdx);
    const isCorrectRevealed = checked && isCorrect;
    const isWrongSelected = checked && isSelected && !isCorrect;
    const wrongNote =
      props.showInlineExplanations && checked && !isCorrect
        ? (explanationMap[String(origIdx)] ?? '')
        : '';

    let stateButtonClass = '';
    if (isCorrectRevealed) {
      stateButtonClass =
        'cursor-default border-emerald-500 bg-emerald-500/10 text-foreground ring-1 ring-emerald-500/30 hover:bg-emerald-500/10';
    } else if (isWrongSelected) {
      stateButtonClass =
        'cursor-default border-destructive bg-destructive/10 text-foreground ring-1 ring-destructive/30 hover:bg-destructive/10';
    } else if (checked) {
      stateButtonClass = 'cursor-default opacity-85 hover:bg-transparent';
    } else if (isSelected) {
      stateButtonClass =
        'border-primary bg-primary/10 text-foreground ring-2 ring-primary/30 hover:bg-primary/10';
    }

    let stateBadgeClass = '';
    if (isCorrectRevealed) {
      stateBadgeClass = 'border-emerald-600 bg-emerald-600 text-white';
    } else if (isWrongSelected) {
      stateBadgeClass = 'border-destructive bg-destructive text-white';
    } else if (isSelected && !checked) {
      stateBadgeClass = 'border-primary bg-primary text-primary-foreground';
    }

    return {
      badgeClass: cn(
        'size-7 shrink-0 justify-center font-mono text-xs font-semibold',
        multi ? 'rounded-md' : 'rounded-md',
        stateBadgeClass,
      ),
      buttonClass: cn(
        'h-auto min-h-12 w-full touch-manipulation flex-col items-stretch justify-start gap-2 px-3.5 py-3 text-left whitespace-normal active:scale-[0.99] sm:px-4',
        stateButtonClass,
      ),
      displayIdx,
      isCorrectRevealed,
      isSelected,
      isWrongSelected,
      letter: optionLetter(displayIdx),
      text: props.item.question.options[origIdx] ?? '',
      wrongNote,
    };
  });
});

const useTwoColumns = computed(() => {
  const opts = renderedOptions.value;
  return (
    !props.isChecked &&
    opts.length >= 3 &&
    opts.every((opt) => opt.text.length <= 24)
  );
});
</script>

<template>
  <div
    :role="isMultiSelect ? 'group' : 'radiogroup'"
    :aria-label="selectionHint"
    :class="
      useTwoColumns
        ? 'grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3'
        : 'flex flex-col gap-2 sm:gap-2.5'
    "
  >
    <Button
      v-for="opt in renderedOptions"
      :key="`${item.question.id}-${opt.displayIdx}`"
      type="button"
      variant="outline"
      :role="isMultiSelect ? 'checkbox' : 'radio'"
      :aria-checked="opt.isSelected"
      :aria-disabled="isChecked"
      :class="opt.buttonClass"
      @click="!isChecked && emit('select', opt.displayIdx)"
    >
      <div class="flex w-full min-w-0 items-start gap-3">
        <Badge variant="outline" :class="opt.badgeClass">
          <Check
            v-if="
              (isMultiSelect && opt.isSelected && !isChecked) ||
              opt.isCorrectRevealed
            "
            class="size-3.5 stroke-[3]"
          />
          <template v-else>{{ opt.letter }}</template>
        </Badge>
        <div class="flex min-w-0 flex-1 items-start justify-between gap-2">
          <span
            class="min-w-0 flex-1 text-sm leading-relaxed break-words [overflow-wrap:anywhere] sm:text-base"
          >
            <InlineCodeText :text="opt.text" />
            <span v-if="opt.isCorrectRevealed" class="sr-only">
              — {{ $t('quiz.correctBadge') }}
            </span>
            <span v-else-if="opt.isWrongSelected" class="sr-only">
              — {{ $t('quiz.wrongBadge') }}
            </span>
          </span>
          <span
            v-if="opt.isCorrectRevealed"
            class="shrink-0 text-xs font-medium text-emerald-700 dark:text-emerald-300"
          >
            {{ $t('quiz.correctAnswerLabel') }}
          </span>
          <span
            v-else-if="opt.isWrongSelected"
            class="shrink-0 text-xs font-medium text-destructive"
          >
            {{ $t('quiz.wrongChoiceLabel') }}
          </span>
        </div>
      </div>
      <div
        v-if="opt.wrongNote"
        class="ml-10 border-t border-border/60 pt-2 text-xs leading-relaxed font-normal text-muted-foreground"
        data-testid="quiz-inline-wrong-note"
      >
        <span class="font-medium text-foreground">
          {{ $t('quiz.wrongReasonPrefix') }}:
        </span>
        <InlineCodeText :text="opt.wrongNote" />
      </div>
    </Button>
  </div>
</template>
