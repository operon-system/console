<script lang="ts" setup>
import type {
  QuizComparison,
  QuizDetailRecord,
  QuizLesson,
  QuizQuestionRecord,
  QuizTermCard,
} from '@operon/quiz-core';

import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';

import { EmptyState } from '@operon/common-ui';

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
  Skeleton,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';

import { CloudDownload, XCircle } from '@lucide/vue';

import { $t } from '../../locales';
import { useQuizStore } from '../../stores/quiz';
import InlineCodeText from '../InlineCodeText.vue';

const emit = defineEmits<{
  browseHub: [];
}>();

interface LearnPack {
  comparisons: QuizComparison[];
  lessons: QuizLesson[];
  questions: QuizQuestionRecord[];
  quizId: string;
  terms: QuizTermCard[];
  title: string;
}

const router = useRouter();
const store = useQuizStore();
const loading = ref(true);
const loadError = ref<null | string>(null);
const packs = ref<LearnPack[]>([]);
const mode = ref<'compare' | 'path' | 'terms'>('path');

const lessons = computed(() =>
  packs.value.flatMap((pack) =>
    pack.lessons.map((lesson) => ({
      lesson,
      pack,
      count: pack.questions.filter((q) => q.topic === lesson.topic).length,
    })),
  ),
);
const terms = computed(() =>
  packs.value.flatMap((pack) =>
    pack.terms.map((term) => ({
      key: `${pack.quizId}::${term.term}`,
      term,
    })),
  ),
);
const comparisons = computed(() =>
  packs.value.flatMap((pack) => pack.comparisons),
);
const hasAny = computed(
  () =>
    lessons.value.length > 0 ||
    terms.value.length > 0 ||
    comparisons.value.length > 0,
);

const termOrder = ref<string[]>([]);
const orderedTerms = computed(() => {
  if (termOrder.value.length === 0) return terms.value;
  return termOrder.value
    .map((key) => terms.value.find((t) => t.key === key))
    .filter((t): t is (typeof terms.value)[number] => Boolean(t));
});
const termIndex = ref(0);
const termFlipped = ref(false);
const KNOWN_STORAGE_KEY = 'operon-quiz-learn-known-v1';

function loadKnownKeys(): Set<string> {
  try {
    const raw = localStorage.getItem(KNOWN_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(
      Array.isArray(parsed)
        ? parsed.filter((v): v is string => typeof v === 'string')
        : [],
    );
  } catch {
    return new Set();
  }
}

function saveKnownKeys(keys: Set<string>) {
  try {
    localStorage.setItem(KNOWN_STORAGE_KEY, JSON.stringify([...keys]));
  } catch {
    // ignore storage failures (private mode, quota)
  }
}

const knownSet = ref<Set<string>>(loadKnownKeys());
const currentTermEntry = computed(
  () => orderedTerms.value[termIndex.value] ?? null,
);
const currentTerm = computed(() => currentTermEntry.value?.term ?? null);
const knownCount = computed(
  () => orderedTerms.value.filter((t) => knownSet.value.has(t.key)).length,
);

function startTopic(quizId: string, topic: string) {
  void router.push({
    name: 'QuizPlay',
    params: { id: quizId },
    query: { topic },
  });
}

function prevTerm() {
  if (terms.value.length === 0) return;
  termIndex.value =
    (termIndex.value - 1 + terms.value.length) % terms.value.length;
  termFlipped.value = false;
}

function nextTerm() {
  if (terms.value.length === 0) return;
  termIndex.value = (termIndex.value + 1) % terms.value.length;
  termFlipped.value = false;
}

function shuffleTerms() {
  if (terms.value.length <= 1) return;
  const keys = terms.value.map((t) => t.key);
  for (let i = keys.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [keys[i], keys[j]] = [keys[j] ?? '', keys[i] ?? ''];
  }
  termOrder.value = keys;
  termIndex.value = 0;
  termFlipped.value = false;
}

function gotoTerm(idx: number) {
  termIndex.value = idx;
  termFlipped.value = false;
}

function markKnown() {
  const entry = orderedTerms.value[termIndex.value];
  if (!entry) return;
  const next = new Set([...knownSet.value, entry.key]);
  knownSet.value = next;
  saveKnownKeys(next);
  if (knownCount.value >= orderedTerms.value.length) return;
  nextTerm();
}

onMounted(async () => {
  loading.value = true;
  loadError.value = null;
  try {
    await store.fetchQuizzes();
    const rows = await store.loadInstalledPacks();
    const result: LearnPack[] = [];
    for (const row of rows) {
      const rawLessons = Array.isArray(row.lessons)
        ? (row.lessons as QuizLesson[])
        : [];
      const rawTerms = Array.isArray(row.terms)
        ? (row.terms as QuizTermCard[])
        : [];
      const rawComparisons = Array.isArray(row.comparisons)
        ? (row.comparisons as QuizComparison[])
        : [];
      if (
        rawLessons.length === 0 &&
        rawTerms.length === 0 &&
        rawComparisons.length === 0
      ) {
        continue;
      }
      const detail: null | QuizDetailRecord = await store.openQuiz(row.quizId);
      if (!detail) continue;
      result.push({
        comparisons: rawComparisons,
        lessons: rawLessons,
        questions: detail.questions,
        quizId: row.quizId,
        terms: rawTerms,
        title: detail.title,
      });
    }
    packs.value = result;
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : String(error);
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
    <div v-if="loading" class="flex flex-col gap-3">
      <Skeleton class="h-8 w-56" />
      <Skeleton v-for="i in 2" :key="i" class="h-36 w-full rounded-xl" />
    </div>

    <Alert v-else-if="loadError" variant="destructive">
      <XCircle />
      <AlertDescription>{{ loadError }}</AlertDescription>
    </Alert>

    <div
      v-else-if="!hasAny"
      class="flex min-h-[220px] items-center justify-center rounded-xl border border-dashed border-border bg-card p-6"
    >
      <EmptyState
        :description="$t('quiz.learnNoContentDesc')"
        :title="$t('quiz.learnNoContent')"
      >
        <Button size="sm" @click="emit('browseHub')">
          <CloudDownload data-icon="inline-start" />
          <span>{{ $t('quiz.browseHub') }}</span>
        </Button>
      </EmptyState>
    </div>

    <template v-else>
      <div class="w-full shrink-0 overflow-x-auto">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          class="w-fit flex-nowrap"
          data-testid="learn-mode-tabs"
          :model-value="mode"
          @update:model-value="
            (val) => {
              if (val === 'path' || val === 'terms' || val === 'compare') {
                mode = val;
              }
            }
          "
        >
          <ToggleGroupItem
            v-for="m in ['path', 'terms', 'compare'] as const"
            :key="m"
            :value="m"
            class="h-8 shrink-0 px-3 text-xs whitespace-nowrap"
            :data-testid="`learn-mode-${m}`"
          >
            {{
              m === 'path'
                ? $t('quiz.learnPath')
                : m === 'terms'
                  ? $t('quiz.learnTerms')
                  : $t('quiz.learnCompare')
            }}
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pb-2">
        <div
          v-if="mode === 'path'"
          class="flex flex-col gap-3"
          data-testid="learn-path"
        >
          <p v-if="lessons.length > 0" class="text-xs text-muted-foreground">
            {{ $t('quiz.learnPathDesc') }}
          </p>
          <Card
            v-for="entry in lessons"
            :key="`${entry.pack.quizId}-${entry.lesson.id}`"
            class="gap-3 py-4"
          >
            <CardHeader class="gap-1 px-4">
              <CardDescription class="text-xs">
                {{ entry.pack.title }}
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
                <AlertDescription
                  class="text-sm leading-relaxed text-foreground"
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
                @click="startTopic(entry.pack.quizId, entry.lesson.topic)"
              >
                {{ $t('quiz.learnStartTopic') }}
              </Button>
            </CardFooter>
          </Card>
        </div>

        <div
          v-if="mode === 'terms'"
          class="flex flex-col gap-3"
          data-testid="learn-terms"
        >
          <template v-if="orderedTerms.length > 0">
            <div
              class="flex items-center justify-between text-xs text-muted-foreground"
            >
              <span>{{
                $t('quiz.learnCards', {
                  done: knownCount,
                  total: orderedTerms.length,
                })
              }}</span>
              <Button
                size="sm"
                variant="ghost"
                class="h-7 px-2 text-xs"
                data-testid="learn-shuffle"
                @click="shuffleTerms"
              >
                {{ $t('quiz.learnShuffle') }}
              </Button>
            </div>
            <button
              v-if="currentTerm && currentTermEntry"
              type="button"
              class="flex min-h-56 w-full flex-col items-center justify-center gap-2 rounded-xl border border-border bg-card p-5 text-center transition-colors active:scale-[0.99]"
              data-testid="learn-term-card"
              @click="termFlipped = !termFlipped"
            >
              <template v-if="!termFlipped">
                <div
                  class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
                >
                  {{ $t('quiz.learnTerms') }}
                </div>
                <div class="text-xl font-bold break-words sm:text-2xl">
                  {{ currentTerm.term }}
                </div>
                <div class="mt-2 text-xs text-muted-foreground">
                  {{ $t('quiz.learnFlip') }}
                </div>
              </template>
              <template v-else>
                <div class="text-base font-semibold">
                  {{ currentTerm.term }}
                </div>
                <p class="text-sm leading-relaxed">
                  <InlineCodeText :text="currentTerm.definition" />
                </p>
                <Alert
                  v-if="currentTerm.analogy"
                  class="border-dashed border-primary/40 bg-primary/5 py-2 text-left"
                >
                  <AlertDescription
                    class="text-sm leading-relaxed text-foreground"
                  >
                    <span class="font-semibold">
                      {{ $t('quiz.learnAnalogyLabel') }}:
                    </span>
                    <span>{{ currentTerm.analogy }}</span>
                  </AlertDescription>
                </Alert>
                <div
                  v-if="currentTerm.confuseWith"
                  class="text-left text-xs text-muted-foreground"
                >
                  <span class="font-semibold"
                    >{{ $t('quiz.learnConfuseLabel') }}:
                  </span>
                  <span>{{ currentTerm.confuseWith }}</span>
                </div>
                <code
                  v-if="currentTerm.example"
                  class="max-w-full overflow-x-auto rounded bg-muted px-2 py-1 text-left font-mono text-xs whitespace-pre"
                  >{{ currentTerm.example }}</code
                >
                <div class="mt-1 text-xs text-muted-foreground">
                  {{ $t('quiz.learnFlip') }}
                </div>
              </template>
            </button>
            <div class="flex items-center justify-between gap-2">
              <Button
                size="sm"
                variant="outline"
                class="h-9"
                data-testid="learn-prev"
                @click="prevTerm"
              >
                {{ $t('quiz.learnPrevTerm') }}
              </Button>
              <Button
                size="sm"
                class="h-9"
                data-testid="learn-known"
                @click="markKnown"
              >
                {{ $t('quiz.learnKnown') }}
              </Button>
              <Button
                size="sm"
                variant="outline"
                class="h-9"
                data-testid="learn-next"
                @click="nextTerm"
              >
                {{ $t('quiz.learnNextTerm') }}
              </Button>
            </div>
            <div
              v-if="termIndex > 0 || orderedTerms.length > 1"
              class="flex flex-wrap justify-center gap-1.5"
            >
              <button
                v-for="(entry, idx) in orderedTerms"
                :key="entry.key"
                type="button"
                class="size-2.5 rounded-full transition-colors"
                :class="[
                  idx === termIndex ? 'bg-primary' : 'bg-muted-foreground/30',
                  knownSet.has(entry.key) && idx !== termIndex
                    ? 'bg-emerald-500'
                    : '',
                ]"
                :aria-label="entry.term.term"
                @click="gotoTerm(idx)"
              ></button>
            </div>
          </template>
        </div>

        <div
          v-if="mode === 'compare'"
          class="flex flex-col gap-3"
          data-testid="learn-compare"
        >
          <Card
            v-for="(cmp, ci) in comparisons"
            :key="cmp.id ?? `${ci}`"
            class="gap-3 py-4"
          >
            <CardHeader class="px-4">
              <CardTitle class="text-base">{{ cmp.title }}</CardTitle>
            </CardHeader>
            <CardContent class="flex flex-col gap-3 px-4">
              <Alert
                v-if="cmp.analogy"
                class="border-dashed border-primary/40 bg-primary/5 py-2"
              >
                <AlertDescription
                  class="text-sm leading-relaxed text-foreground"
                >
                  {{ cmp.analogy }}
                </AlertDescription>
              </Alert>
              <div class="overflow-x-auto">
                <table class="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr class="border-b border-border">
                      <th
                        class="py-1.5 pr-2 text-xs font-medium text-muted-foreground"
                      >
                        —
                      </th>
                      <th class="py-1.5 pr-2 font-semibold">
                        {{ cmp.columns[0] }}
                      </th>
                      <th class="py-1.5 font-semibold">{{ cmp.columns[1] }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="(row, ri) in cmp.rows"
                      :key="ri"
                      class="border-b border-border/50 align-top last:border-0"
                    >
                      <td
                        class="py-2 pr-2 text-xs font-medium text-muted-foreground"
                      >
                        {{ row.aspect }}
                      </td>
                      <td class="py-2 pr-2 leading-snug">{{ row.a }}</td>
                      <td class="py-2 leading-snug">{{ row.b }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </template>
  </div>
</template>
