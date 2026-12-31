<script lang="ts" setup>
import type {
  QuizComparison,
  QuizLesson,
  QuizQuestionRecord,
  QuizTermCard,
} from '@operon/quiz-core';

import {
  computed,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from 'vue';
import { useRouter } from 'vue-router';

import { EmptyState } from '@operon/common-ui';
import { useKernelNotifications } from '@operon/kernel';

import {
  Button,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';

import { CloudDownload } from '@lucide/vue';

import { $t } from '../../locales';
import { getQuiz } from '../../quiz-repo';
import { useQuizStore } from '../../stores/quiz';
import LearnCompareTab from './LearnCompareTab.vue';
import LearnPathTab from './LearnPathTab.vue';
import LearnTermsTab from './LearnTermsTab.vue';

defineOptions({ name: 'LearnPanel' });

const props = withDefaults(
  defineProps<{
    active?: boolean;
    initialMode?: 'compare' | 'path' | 'terms';
    quizId?: string;
  }>(),
  {
    active: true,
    initialMode: 'path',
    quizId: undefined,
  },
);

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
const kernelNotifications = useKernelNotifications();
const loading = ref(true);
const loadError = ref<null | string>(null);
watch(loadError, (message) => {
  if (!message) return;
  void kernelNotifications?.push?.({
    body: message,
    channels: ['in-app', 'toast'],
    id: 'quiz-learn-panel-error',
    severity: 'error',
    title: $t('quiz.loadFailed'),
  });
});
const packs = ref<LearnPack[]>([]);
const selectedPackId = ref('all');
const mode = ref<'compare' | 'path' | 'terms'>(props.initialMode);
const visitedModes = reactive({
  compare: props.initialMode === 'compare',
  path: props.initialMode === 'path',
  terms: props.initialMode === 'terms',
});
const termOrder = ref<string[]>([]);
const termIndex = ref(0);
const termTopicFilter = ref('all');
let unmounted = false;
let dirty = false;
let hasLoadedOnce = false;

const activePacks = computed(() =>
  props.quizId || selectedPackId.value === 'all'
    ? packs.value
    : packs.value.filter((pack) => pack.quizId === selectedPackId.value),
);

const lessons = computed(() =>
  activePacks.value.flatMap((pack) => {
    const topicCounts = new Map<string, number>();
    for (const q of pack.questions) {
      if (q.topic) {
        topicCounts.set(q.topic, (topicCounts.get(q.topic) ?? 0) + 1);
      }
    }
    return pack.lessons.map((lesson) => ({
      count: topicCounts.get(lesson.topic) ?? 0,
      lesson,
      packTitle: pack.title,
      quizId: pack.quizId,
    }));
  }),
);

const terms = computed(() =>
  activePacks.value.flatMap((pack) =>
    pack.terms.map((term, idx) => ({
      key: `${pack.quizId}::${idx}::${term.term}`,
      term,
    })),
  ),
);

const comparisons = computed(() =>
  activePacks.value.flatMap((pack) => pack.comparisons),
);

const hasAny = computed(
  () =>
    lessons.value.length > 0 ||
    terms.value.length > 0 ||
    comparisons.value.length > 0,
);

const modeCounts = computed(() => ({
  compare: comparisons.value.length,
  path: lessons.value.length,
  terms: terms.value.length,
}));

function startTopic(quizId: string, topic: string) {
  void router.push({
    name: 'QuizPlay',
    params: { id: quizId },
    query: { topic },
  });
}

function handleOpenTerm(termName: string, quizId: string) {
  if (
    !props.quizId &&
    selectedPackId.value === 'all' &&
    packs.value.length > 1
  ) {
    selectedPackId.value = quizId;
  }
  termTopicFilter.value = 'all';
  termOrder.value = [];
  const targetIdx = terms.value.findIndex(
    (entry) => entry.term.term === termName,
  );
  termIndex.value = Math.max(targetIdx, 0);
  visitedModes.terms = true;
  mode.value = 'terms';
}

function handleModeChange(val: unknown) {
  if (val === 'path' || val === 'terms' || val === 'compare') {
    visitedModes[val] = true;
    mode.value = val;
  }
}

async function loadPacks() {
  loading.value = true;
  loadError.value = null;
  try {
    const rows = await store.loadInstalledPacks();
    const candidates = rows
      .map((row) => ({
        comparisons: Array.isArray(row.comparisons)
          ? (row.comparisons as QuizComparison[])
          : [],
        lessons: Array.isArray(row.lessons)
          ? (row.lessons as QuizLesson[])
          : [],
        quizId: row.quizId,
        terms: Array.isArray(row.terms) ? (row.terms as QuizTermCard[]) : [],
      }))
      .filter(
        (row) =>
          (!props.quizId || row.quizId === props.quizId) &&
          (row.lessons.length > 0 ||
            row.terms.length > 0 ||
            row.comparisons.length > 0),
      );
    const details = await Promise.all(
      candidates.map((row) => getQuiz(row.quizId)),
    );
    if (unmounted) return;
    const result: LearnPack[] = [];
    for (const [idx, row] of candidates.entries()) {
      const detail = details[idx];
      if (!detail) continue;
      result.push({
        comparisons: row.comparisons,
        lessons: row.lessons,
        questions: detail.questions,
        quizId: row.quizId,
        terms: row.terms,
        title: detail.title,
      });
    }
    packs.value = result;
    dirty = false;
    hasLoadedOnce = true;
  } catch (error) {
    if (!unmounted) {
      loadError.value = error instanceof Error ? error.message : String(error);
    }
  } finally {
    if (!unmounted) loading.value = false;
  }
}

watch(
  () => store.quizzes,
  () => {
    if (!hasLoadedOnce) return;
    if (props.active) {
      void loadPacks();
    } else {
      dirty = true;
    }
  },
);

watch(
  () => props.active,
  (isActive) => {
    if (isActive && dirty) {
      void loadPacks();
    }
  },
);

watch(
  () => props.quizId,
  () => {
    termIndex.value = 0;
    termOrder.value = [];
    void loadPacks();
  },
);

onMounted(() => {
  void loadPacks();
});

onBeforeUnmount(() => {
  unmounted = true;
});
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
    <div v-if="loading" class="flex flex-col gap-3">
      <Skeleton class="h-8 w-56" />
      <Skeleton v-for="i in 2" :key="i" class="h-36 w-full rounded-xl" />
    </div>

    <div
      v-else-if="loadError"
      class="flex min-h-[220px] items-center justify-center rounded-xl border border-dashed border-border bg-card p-6"
    >
      <EmptyState :description="loadError" :title="$t('quiz.loadFailed')">
        <Button size="sm" variant="outline" @click="emit('browseHub')">
          <CloudDownload data-icon="inline-start" />
          <span>{{ $t('quiz.browseHub') }}</span>
        </Button>
      </EmptyState>
    </div>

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
      <div
        class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border pb-0"
      >
        <div class="w-full shrink-0 overflow-x-auto sm:w-auto">
          <Tabs
            class="shrink-0"
            :model-value="mode"
            @update:model-value="handleModeChange"
          >
            <TabsList
              class="h-auto w-fit flex-nowrap justify-start gap-1 rounded-none bg-transparent p-0"
              data-testid="learn-mode-tabs"
              :aria-label="$t('quiz.tabLearn')"
            >
              <TabsTrigger
                v-for="m in ['path', 'terms', 'compare'] as const"
                :key="m"
                :value="m"
                class="h-9 shrink-0 rounded-none border-0 border-b-2 border-transparent bg-transparent px-3 text-xs font-medium whitespace-nowrap text-muted-foreground shadow-none hover:text-foreground data-[state=active]:border-b-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none sm:text-sm dark:data-[state=active]:border-x-0 dark:data-[state=active]:border-t-0 dark:data-[state=active]:border-b-primary dark:data-[state=active]:bg-transparent"
                :data-testid="`learn-mode-${m}`"
                @click="handleModeChange(m)"
              >
                {{
                  m === 'path'
                    ? $t('quiz.learnPath')
                    : m === 'terms'
                      ? $t('quiz.learnTerms')
                      : $t('quiz.learnCompare')
                }}
                ({{ modeCounts[m] }})
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <Select v-if="!quizId && packs.length > 1" v-model="selectedPackId">
          <SelectTrigger class="mb-1.5 h-8 max-w-60 bg-card text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="all">
                {{ $t('quiz.learnAllPacks') }} ({{ packs.length }})
              </SelectItem>
              <SelectItem
                v-for="pack in packs"
                :key="pack.quizId"
                :value="pack.quizId"
              >
                {{ pack.title }}
              </SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pb-2">
        <LearnPathTab
          v-if="visitedModes.path"
          v-show="mode === 'path'"
          :lessons="lessons"
          @open-term="handleOpenTerm"
          @start-topic="startTopic"
        />
        <LearnTermsTab
          v-if="visitedModes.terms"
          v-show="mode === 'terms'"
          v-model:term-index="termIndex"
          v-model:term-order="termOrder"
          v-model:topic-filter="termTopicFilter"
          :terms="terms"
        />
        <LearnCompareTab
          v-if="visitedModes.compare"
          v-show="mode === 'compare'"
          :comparisons="comparisons"
        />
      </div>
    </template>
  </div>
</template>
