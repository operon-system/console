<script lang="ts" setup>
import type { QuizLesson } from '@operon/quiz-core';

import { computed, ref, watch } from 'vue';

import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  CodeBlock,
  CodeBlockContent,
} from '@operon-core/shadcn-ui';

import { $t } from '../../locales';
import InlineCodeText from '../InlineCodeText.vue';

defineOptions({ name: 'LearnPathTab' });

const props = defineProps<{
  lessons: LearnLessonEntry[];
}>();

const emit = defineEmits<{
  startTopic: [quizId: string, topic: string];
}>();

interface LearnLessonEntry {
  count: number;
  lesson: QuizLesson;
  packTitle: string;
  quizId: string;
}

const PAGE_BATCH = 15;
const visibleLimit = ref(PAGE_BATCH);

watch(
  () => props.lessons.length,
  () => {
    visibleLimit.value = PAGE_BATCH;
  },
);

const visibleLessons = computed(() =>
  props.lessons.slice(0, visibleLimit.value),
);
const remainingCount = computed(() =>
  Math.max(0, props.lessons.length - visibleLessons.value.length),
);
</script>

<template>
  <div class="flex flex-col gap-3" data-testid="learn-path">
    <p v-if="lessons.length > 0" class="text-xs text-muted-foreground">
      {{ $t('quiz.learnPathDesc') }}
    </p>
    <Card
      v-for="entry in visibleLessons"
      :key="`${entry.quizId}-${entry.lesson.id}`"
      class="gap-3 py-4"
    >
      <CardHeader class="gap-1 px-4">
        <CardDescription class="text-xs">
          {{ entry.packTitle }}
        </CardDescription>
        <CardTitle class="text-base sm:text-lg">
          {{ entry.lesson.title }}
        </CardTitle>
      </CardHeader>
      <CardContent class="flex flex-col gap-2.5 px-4">
        <p class="text-sm leading-relaxed whitespace-pre-line">
          <InlineCodeText :text="entry.lesson.summary" />
        </p>
        <Alert
          v-if="entry.lesson.analogy"
          class="border-dashed border-primary/40 bg-primary/5 py-2.5"
        >
          <AlertDescription class="text-sm leading-relaxed text-foreground">
            <span class="font-semibold">
              {{ $t('quiz.learnAnalogyLabel') }}:
            </span>
            <InlineCodeText :text="entry.lesson.analogy" />
          </AlertDescription>
        </Alert>
        <CodeBlock v-if="entry.lesson.code" size="sm">
          <CodeBlockContent wrap class="text-xs">
            {{ entry.lesson.code }}
          </CodeBlockContent>
        </CodeBlock>
        <div
          v-if="entry.lesson.terms && entry.lesson.terms.length > 0"
          class="flex flex-wrap gap-1.5"
        >
          <Badge
            v-for="t in entry.lesson.terms"
            :key="t"
            variant="secondary"
            class="text-xs font-normal"
          >
            {{ t }}
          </Badge>
        </div>
      </CardContent>
      <CardFooter class="flex items-center justify-between gap-2 px-4">
        <span class="text-xs text-muted-foreground">
          {{ $t('quiz.learnLessonQuestions', { n: entry.count }) }}
        </span>
        <Button
          v-if="entry.count > 0"
          size="sm"
          class="h-8"
          :data-testid="`learn-start-${entry.lesson.id}`"
          @click="emit('startTopic', entry.quizId, entry.lesson.topic)"
        >
          {{ $t('quiz.learnStartTopic') }}
        </Button>
      </CardFooter>
    </Card>
    <Button
      v-if="remainingCount > 0"
      type="button"
      variant="outline"
      size="sm"
      class="self-center"
      @click="visibleLimit += PAGE_BATCH"
    >
      {{ $t('common.more') }} ({{ remainingCount }})
    </Button>
  </div>
</template>
