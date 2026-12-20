<script lang="ts" setup>
import type { FooterMetricItem } from '@operon/common-ui';
import type { QuizSummaryRecord } from '@operon/quiz-core';

import { computed } from 'vue';

import { OperonVxeFooterMetrics } from '@operon/common-ui';

import { BookOpenCheck, Clock, ListChecks, RotateCcw } from '@lucide/vue';

import { $t } from '../../locales';
import { quizLibraryStatus } from './columns';

const props = withDefaults(
  defineProps<{
    initialLoading?: boolean;
    loaded?: number;
    loading?: boolean;
    quizzes: readonly QuizSummaryRecord[];
    selectedFilters: Record<string, string[]>;
    total?: number;
  }>(),
  {
    initialLoading: false,
    loaded: undefined,
    loading: false,
    total: undefined,
  },
);

const emit = defineEmits<{
  applyPreset: [columnId?: string, value?: string];
}>();

const stats = computed(() => {
  let dueReviewQuizzes = 0;
  let unattemptedQuizzes = 0;
  let totalQuestions = 0;
  for (const quiz of props.quizzes) {
    totalQuestions += quiz.questionCount;
    const status = quizLibraryStatus(quiz);
    if (status === 'due_review') dueReviewQuizzes += 1;
    else if (status === 'unattempted') unattemptedQuizzes += 1;
  }
  return {
    dueReviewQuizzes,
    totalQuestions,
    totalQuizzes: props.quizzes.length,
    unattemptedQuizzes,
  };
});

const items = computed<FooterMetricItem[]>(() => [
  {
    icon: BookOpenCheck,
    key: 'all',
    label: $t('quiz.allLabel'),
    value: stats.value.totalQuizzes,
  },
  {
    columnId: 'status',
    filterValue: 'due_review',
    icon: RotateCcw,
    iconClass: 'text-destructive',
    key: 'due_review',
    label: $t('quiz.statusDueReview'),
    value: stats.value.dueReviewQuizzes,
  },
  {
    columnId: 'status',
    filterValue: 'unattempted',
    icon: Clock,
    iconClass: 'text-muted-foreground',
    key: 'unattempted',
    label: $t('quiz.statusUnattempted'),
    value: stats.value.unattemptedQuizzes,
  },
  {
    clickable: false,
    icon: ListChecks,
    iconClass: 'text-primary',
    key: 'questions',
    label: $t('quiz.kpiTotalQuestions'),
    value: stats.value.totalQuestions,
  },
]);
</script>

<template>
  <OperonVxeFooterMetrics
    :initial-loading="initialLoading"
    :items="items"
    :loaded="loaded"
    :loading="loading"
    :selected-filters="selectedFilters"
    :total="total"
    data-testid="quiz-library-footer-metrics"
    @apply-preset="(col, val) => emit('applyPreset', col, val)"
  />
</template>
