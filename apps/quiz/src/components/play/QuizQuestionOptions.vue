<script lang="ts" setup>
import type { PlayQuestionItem } from '../../utils/session';

import { computed } from 'vue';

import { Badge, Button } from '@operon-core/shadcn-ui';

import { Check } from '@lucide/vue';

import { $t } from '../../locales';
import { optionLetter } from '../../utils/constants';
import InlineCodeText from '../InlineCodeText.vue';

defineOptions({ name: 'QuizQuestionOptions' });

const props = defineProps<{
  isChecked: boolean;
  isMultiSelect: boolean;
  item: PlayQuestionItem;
  selected: number[];
  selectionHint: string;
}>();

const emit = defineEmits<{
  select: [index: number];
}>();

const renderedOptions = computed(() => {
  const selectedSet = new Set(props.selected);
  const correctSet = new Set(props.item.question.correctIndices);
  const checked = props.isChecked;
  const multi = props.isMultiSelect;
  return props.item.optionOrder.map((origIdx, displayIdx) => {
    const isSelected = selectedSet.has(displayIdx);
    const isCorrect = correctSet.has(origIdx);
    const isCorrectRevealed = checked && isCorrect;
    const isWrongSelected = checked && isSelected && !isCorrect;
    let stateButtonClass = '';
    if (isCorrectRevealed) {
      stateButtonClass =
        'cursor-default border-emerald-500 bg-emerald-500/10 text-foreground ring-1 ring-emerald-500/30 hover:bg-emerald-500/10';
    } else if (isWrongSelected) {
      stateButtonClass =
        'cursor-default border-destructive bg-destructive/10 text-foreground ring-1 ring-destructive/30 hover:bg-destructive/10';
    } else if (checked) {
      stateButtonClass = 'cursor-default hover:bg-transparent';
    } else if (isSelected) {
      stateButtonClass =
        'border-primary bg-primary/10 text-foreground ring-2 ring-primary/30 hover:bg-primary/10';
    }

    let stateIndicatorClass = 'border-muted-foreground/40 bg-background';
    if (isCorrectRevealed) {
      stateIndicatorClass = 'border-emerald-600 bg-emerald-600 text-white';
    } else if (isWrongSelected) {
      stateIndicatorClass = 'border-destructive bg-destructive text-white';
    } else if (isSelected) {
      stateIndicatorClass = 'border-primary bg-primary text-primary-foreground';
    }

    let stateBadgeClass = '';
    if (isCorrectRevealed) {
      stateBadgeClass =
        'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
    } else if (isSelected && !checked) {
      stateBadgeClass = 'border-primary/60 bg-primary/15 text-primary';
    }

    return {
      badgeClass: [
        'size-7 shrink-0 justify-center font-mono text-xs font-semibold sm:size-8 sm:text-sm',
        stateBadgeClass,
      ],
      buttonClass: [
        'h-auto min-h-13 w-full justify-start gap-3 px-3.5 py-3 text-left whitespace-normal touch-manipulation active:scale-[0.99] sm:min-h-14 sm:px-4 sm:py-3.5',
        stateButtonClass,
      ],
      displayIdx,
      indicatorClass: [
        'flex size-5 shrink-0 items-center justify-center border-2 transition-colors',
        multi ? 'rounded-md' : 'rounded-full',
        stateIndicatorClass,
      ],
      isCorrectRevealed,
      isSelected,
      isWrongSelected,
      letter: optionLetter(displayIdx),
      text: props.item.question.options[origIdx] ?? '',
    };
  });
});

const useTwoColumns = computed(() => {
  const opts = renderedOptions.value;
  return opts.length >= 3 && opts.every((opt) => opt.text.length <= 24);
});
</script>

<template>
  <div
    :role="isMultiSelect ? 'group' : 'radiogroup'"
    :aria-label="selectionHint"
    :class="
      useTwoColumns
        ? 'grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3'
        : 'flex flex-col gap-2.5 sm:gap-3'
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
      <span aria-hidden="true" :class="opt.indicatorClass">
        <Check
          v-if="(isMultiSelect && opt.isSelected) || opt.isCorrectRevealed"
          class="size-3.5 stroke-[3]"
        />
        <span
          v-else-if="!isMultiSelect && opt.isSelected"
          class="size-2 rounded-full bg-current"
        ></span>
      </span>
      <Badge variant="outline" :class="opt.badgeClass">
        {{ opt.letter }}
      </Badge>
      <span
        class="min-w-0 flex-1 text-base leading-snug break-words [overflow-wrap:anywhere] sm:text-lg"
      >
        <InlineCodeText :text="opt.text" />
        <span v-if="opt.isCorrectRevealed" class="sr-only">
          — {{ $t('quiz.correctBadge') }}
        </span>
        <span v-else-if="opt.isWrongSelected" class="sr-only">
          — {{ $t('quiz.wrongBadge') }}
        </span>
      </span>
    </Button>
  </div>
</template>
