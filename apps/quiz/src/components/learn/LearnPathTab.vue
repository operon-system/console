<script lang="ts" setup>
import type { QuizLesson } from '@operon/quiz-core';

import { computed, ref, watch } from 'vue';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Alert,
  AlertDescription,
  Badge,
  Button,
  CodeBlock,
  CodeBlockContent,
} from '@operon-core/shadcn-ui';

import { ArrowRight } from '@lucide/vue';

import { $t } from '../../locales';
import InlineCodeText from '../InlineCodeText.vue';

defineOptions({ name: 'LearnPathTab' });

const props = defineProps<{
  lessons: LearnLessonEntry[];
}>();

const emit = defineEmits<{
  openTerm: [termName: string, quizId: string];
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
const openItems = ref<string[]>([]);

function lessonKey(entry: LearnLessonEntry) {
  return `${entry.quizId}-${entry.lesson.id}`;
}

watch(
  () => props.lessons,
  (list) => {
    visibleLimit.value = PAGE_BATCH;
    if (openItems.value.length === 0 && list[0]) {
      openItems.value = [lessonKey(list[0])];
    }
  },
  { immediate: true },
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

    <Accordion
      v-model="openItems"
      type="multiple"
      class="flex flex-col gap-2.5"
    >
      <AccordionItem
        v-for="(entry, idx) in visibleLessons"
        :key="lessonKey(entry)"
        :value="lessonKey(entry)"
        class="overflow-hidden rounded-xl border border-border bg-card px-0 last:border-b"
      >
        <AccordionTrigger
          class="items-center px-4 py-3.5 hover:bg-muted/40 hover:no-underline"
        >
          <div class="flex min-w-0 flex-1 flex-col gap-1 text-left">
            <div
              class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-normal text-muted-foreground"
            >
              <span class="font-semibold text-primary">
                {{ $t('quiz.learnLessonBadge', { n: idx + 1 }) }}
              </span>
              <Badge
                variant="secondary"
                class="font-mono text-[11px] font-normal"
              >
                {{ entry.lesson.topic }}
              </Badge>
              <span>
                {{ $t('quiz.learnLessonQuestions', { n: entry.count }) }}
              </span>
            </div>
            <span
              class="text-sm leading-snug font-semibold text-foreground sm:text-base"
            >
              {{ entry.lesson.title }}
            </span>
          </div>
        </AccordionTrigger>
        <AccordionContent class="border-t border-border/60 px-4 pt-3 pb-4">
          <div class="flex flex-col gap-3">
            <p
              class="text-sm leading-relaxed whitespace-pre-line text-foreground"
            >
              <InlineCodeText :text="entry.lesson.summary" />
            </p>
            <Alert
              v-if="entry.lesson.analogy"
              class="border-dashed border-primary/40 bg-primary/5 py-2.5"
            >
              <AlertDescription
                class="text-xs leading-relaxed text-foreground sm:text-sm"
              >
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
            <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div
                v-if="entry.lesson.terms && entry.lesson.terms.length > 0"
                class="flex flex-wrap gap-1.5"
              >
                <Button
                  v-for="t in entry.lesson.terms"
                  :key="t"
                  type="button"
                  size="sm"
                  variant="outline"
                  class="h-7 px-2 text-xs font-normal text-primary hover:border-primary"
                  :data-testid="`learn-lesson-term-${t}`"
                  @click="emit('openTerm', t, entry.quizId)"
                >
                  {{ t }}
                </Button>
              </div>
              <Button
                v-if="entry.count > 0"
                size="sm"
                class="ml-auto h-8"
                :data-testid="`learn-start-${entry.lesson.id}`"
                @click="emit('startTopic', entry.quizId, entry.lesson.topic)"
              >
                <span>{{ $t('quiz.learnStartTopic') }}</span>
                <ArrowRight data-icon="inline-end" />
              </Button>
            </div>
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>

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
