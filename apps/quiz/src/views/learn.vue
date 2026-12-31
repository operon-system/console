<script lang="ts" setup>
import type {
  QuizComparison,
  QuizDetailRecord,
  QuizLesson,
  QuizTermCard,
} from '@operon/quiz-core';

import { computed, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { EmptyState, Page } from '@operon/common-ui';
import { useKernelNotifications } from '@operon/kernel';

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Separator,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';

import { ArrowLeft, CloudDownload, Play } from '@lucide/vue';

import LearnCompareTab from '../components/learn/LearnCompareTab.vue';
import LearnPathTab from '../components/learn/LearnPathTab.vue';
import LearnQuizTab from '../components/learn/LearnQuizTab.vue';
import LearnTermsTab from '../components/learn/LearnTermsTab.vue';
import QuizNotificationBell from '../components/QuizNotificationBell.vue';
import {
  categoryLabel,
  difficultyLabel,
  resolvePackLogo,
} from '../components/table/quiz-filter-helpers';
import { $t } from '../locales';
import { getQuiz } from '../quiz-repo';
import { useQuizStore } from '../stores/quiz';

defineOptions({ name: 'QuizLearnView' });

type WorkspaceTab = 'compare' | 'lessons' | 'quiz' | 'terms';

const route = useRoute();
const router = useRouter();
const store = useQuizStore();
const kernelNotifications = useKernelNotifications();
const quizId = computed(() => String(route.params.id ?? ''));
const loading = ref(true);
const loadError = ref<null | string>(null);
watch(loadError, (message) => {
  if (!message) return;
  void kernelNotifications?.push?.({
    body: message,
    channels: ['in-app', 'toast'],
    id: 'quiz-learn-load-error',
    severity: 'error',
    title: $t('quiz.loadFailed'),
  });
});
const quiz = ref<null | QuizDetailRecord>(null);
const lessons = ref<QuizLesson[]>([]);
const terms = ref<QuizTermCard[]>([]);
const comparisons = ref<QuizComparison[]>([]);

function parseInitialTab(val: unknown): WorkspaceTab {
  if (
    val === 'quiz' ||
    val === 'lessons' ||
    val === 'terms' ||
    val === 'compare'
  ) {
    return val;
  }
  return 'quiz';
}

const activeTab = ref<WorkspaceTab>(parseInitialTab(route.query.tab));
const visitedTabs = reactive<Record<WorkspaceTab, boolean>>({
  compare: activeTab.value === 'compare',
  lessons: activeTab.value === 'lessons',
  quiz: activeTab.value === 'quiz',
  terms: activeTab.value === 'terms',
});
const termOrder = ref<string[]>([]);
const termIndex = ref(0);
const termTopicFilter = ref('all');
const quizTopicPrefill = ref('');

const packLogo = computed(() =>
  quiz.value ? resolvePackLogo(quiz.value) : null,
);

const lessonEntries = computed(() => {
  const detail = quiz.value;
  if (!detail) return [];
  const topicCounts = new Map<string, number>();
  for (const q of detail.questions) {
    if (q.topic) {
      topicCounts.set(q.topic, (topicCounts.get(q.topic) ?? 0) + 1);
    }
  }
  return lessons.value.map((lesson) => ({
    count: topicCounts.get(lesson.topic) ?? 0,
    lesson,
    packTitle: detail.title,
    quizId: detail.id,
  }));
});

const termEntries = computed(() => {
  const detail = quiz.value;
  if (!detail) return [];
  return terms.value.map((term, idx) => ({
    key: `${detail.id}::${idx}::${term.term}`,
    term,
  }));
});

const codeCount = computed(
  () => quiz.value?.questions.filter((q) => q.mediaType === 'code').length ?? 0,
);
const multiCount = computed(
  () =>
    quiz.value?.questions.filter((q) => q.questionType === 'multi').length ?? 0,
);

const tabCounts = computed<Record<WorkspaceTab, number>>(() => ({
  compare: comparisons.value.length,
  lessons: lessonEntries.value.length,
  quiz: quiz.value?.questions.length ?? 0,
  terms: termEntries.value.length,
}));

watch(
  quizId,
  async (id) => {
    loading.value = true;
    loadError.value = null;
    quiz.value = null;
    lessons.value = [];
    terms.value = [];
    comparisons.value = [];
    termIndex.value = 0;
    termOrder.value = [];
    termTopicFilter.value = 'all';
    quizTopicPrefill.value = '';
    if (!id) {
      loading.value = false;
      return;
    }
    try {
      const [detail, installed] = await Promise.all([
        getQuiz(id),
        store.loadInstalledPacks().catch(() => []),
      ]);
      if (quizId.value !== id) return;
      quiz.value = detail;
      const packMeta = installed.find((row) => row.quizId === id);
      lessons.value = Array.isArray(packMeta?.lessons)
        ? (packMeta.lessons as QuizLesson[])
        : [];
      terms.value = Array.isArray(packMeta?.terms)
        ? (packMeta.terms as QuizTermCard[])
        : [];
      comparisons.value = Array.isArray(packMeta?.comparisons)
        ? (packMeta.comparisons as QuizComparison[])
        : [];
    } catch (error) {
      if (quizId.value === id) {
        loadError.value =
          error instanceof Error ? error.message : String(error);
      }
    } finally {
      if (quizId.value === id) loading.value = false;
    }
  },
  { immediate: true },
);

watch(
  () => route.query.tab,
  (val) => {
    const next = parseInitialTab(val);
    visitedTabs[next] = true;
    activeTab.value = next;
  },
);

function handleTabChange(val: unknown) {
  const next = parseInitialTab(val);
  visitedTabs[next] = true;
  activeTab.value = next;
  if (route.query.tab !== next) {
    void router.replace({
      name: 'QuizLearn',
      params: { id: quizId.value },
      query: { ...route.query, tab: next },
    });
  }
}

function handleStartTopic(_packId: string, topic: string) {
  quizTopicPrefill.value = topic;
  handleTabChange('quiz');
}

function handleOpenTerm(termName: string) {
  termTopicFilter.value = 'all';
  termOrder.value = [];
  const idx = termEntries.value.findIndex((e) => e.term.term === termName);
  termIndex.value = Math.max(idx, 0);
  handleTabChange('terms');
}

function goBack() {
  void router.push({ name: 'QuizIndex' });
}

function goHub() {
  void router.push({ name: 'QuizHub' });
}

function startQuiz(filter?: { kind?: 'code' | 'multi'; topic?: string }) {
  if (!quizId.value) return;
  const query: Record<string, string> = {};
  if (filter?.topic) query.topic = filter.topic;
  if (filter?.kind) query.kind = filter.kind;
  void router.push({
    name: 'QuizPlay',
    params: { id: quizId.value },
    query: Object.keys(query).length > 0 ? query : undefined,
  });
}
</script>

<template>
  <Page
    content-class="flex min-h-0 flex-1 flex-col gap-3 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:p-4 sm:pb-[max(1rem,env(safe-area-inset-bottom))]"
    scrollable
  >
    <template #header-left>
      <div class="flex min-w-0 items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          class="size-8 shrink-0"
          :aria-label="$t('quiz.tabLibrary')"
          @click="goBack"
        >
          <ArrowLeft class="size-4" />
        </Button>
        <h1 class="truncate text-sm font-semibold sm:text-base">
          {{ quiz?.title || $t('quiz.tabLearn') }}
        </h1>
      </div>
    </template>

    <template #header-right>
      <div class="flex shrink-0 items-center gap-1.5">
        <QuizNotificationBell />
        <Button
          v-if="quizId"
          size="sm"
          class="h-8 shrink-0 px-3 text-xs"
          @click="startQuiz()"
        >
          <Play data-icon="inline-start" />
          <span>{{ $t('quiz.playSolo') }}</span>
        </Button>
      </div>
    </template>

    <div class="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4">
      <div v-if="loading" class="flex flex-col gap-3">
        <Skeleton class="h-32 w-full rounded-xl" />
        <Skeleton class="h-9 w-72" />
        <Skeleton class="h-64 w-full rounded-xl" />
      </div>

      <div
        v-else-if="loadError"
        class="flex min-h-56 items-center justify-center rounded-xl border border-dashed border-border bg-card p-6"
      >
        <EmptyState :description="loadError" :title="$t('quiz.loadFailed')">
          <Button size="sm" variant="outline" @click="goHub">
            <CloudDownload data-icon="inline-start" />
            <span>{{ $t('quiz.browseHub') }}</span>
          </Button>
        </EmptyState>
      </div>

      <div
        v-else-if="!quiz"
        class="flex min-h-56 items-center justify-center rounded-xl border border-dashed border-border bg-card p-6"
      >
        <EmptyState :title="$t('quiz.quizNotFound')">
          <Button size="sm" @click="goHub">
            <CloudDownload data-icon="inline-start" />
            <span>{{ $t('quiz.browseHub') }}</span>
          </Button>
        </EmptyState>
      </div>

      <template v-else>
        <Card class="gap-3 py-4">
          <CardHeader class="gap-2 px-4 sm:px-5">
            <div class="flex items-start gap-3">
              <img
                v-if="packLogo"
                :src="packLogo"
                alt=""
                aria-hidden="true"
                class="mt-0.5 size-10 shrink-0 rounded-lg object-contain"
                @error="
                  ($event.target as HTMLImageElement).style.display = 'none'
                "
              />
              <div class="flex min-w-0 flex-1 flex-col gap-1.5">
                <div class="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline" class="text-[11px] font-normal">
                    {{ categoryLabel(quiz.category) }}
                  </Badge>
                  <Badge variant="secondary" class="text-[11px] font-normal">
                    {{ difficultyLabel(quiz.difficulty) }}
                  </Badge>
                  <Badge
                    v-if="quiz.language"
                    variant="outline"
                    class="font-mono text-[11px] font-normal"
                  >
                    {{ quiz.language }}
                  </Badge>
                </div>
                <CardTitle class="text-base leading-snug sm:text-xl">
                  {{ quiz.title }}
                </CardTitle>
                <CardDescription
                  v-if="quiz.description"
                  class="text-xs leading-relaxed sm:text-sm"
                >
                  {{ quiz.description }}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <Separator />
          <CardContent class="px-4 py-0 sm:px-5">
            <div
              class="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground tabular-nums"
            >
              <span>
                <strong class="text-foreground">{{
                  quiz.questions.length
                }}</strong>
                {{ $t('quiz.colQuestions').toLowerCase() }}
              </span>
              <span v-if="codeCount > 0">
                <strong class="text-foreground">{{ codeCount }}</strong>
                {{ $t('quiz.learnFilterCode') }}
              </span>
              <span v-if="multiCount > 0">
                <strong class="text-foreground">{{ multiCount }}</strong>
                {{ $t('quiz.learnFilterMulti') }}
              </span>
              <span v-if="lessonEntries.length > 0">
                <strong class="text-foreground">{{
                  lessonEntries.length
                }}</strong>
                {{ $t('quiz.learnPath').toLowerCase() }}
              </span>
              <span v-if="termEntries.length > 0">
                <strong class="text-foreground">{{
                  termEntries.length
                }}</strong>
                {{ $t('quiz.learnTerms').toLowerCase() }}
              </span>
              <span v-if="comparisons.length > 0">
                <strong class="text-foreground">{{
                  comparisons.length
                }}</strong>
                {{ $t('quiz.learnCompare').toLowerCase() }}
              </span>
            </div>
          </CardContent>
        </Card>

        <div class="w-full overflow-x-auto border-b border-border">
          <Tabs :model-value="activeTab" @update:model-value="handleTabChange">
            <TabsList
              class="h-auto w-fit flex-nowrap justify-start gap-1 rounded-none bg-transparent p-0"
              data-testid="study-workspace-tabs"
            >
              <TabsTrigger
                v-for="tab in ['quiz', 'lessons', 'terms', 'compare'] as const"
                :key="tab"
                :value="tab"
                class="h-9 shrink-0 rounded-none border-0 border-b-2 border-transparent bg-transparent px-3 text-xs font-medium whitespace-nowrap text-muted-foreground shadow-none hover:text-foreground data-[state=active]:border-b-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none sm:text-sm dark:data-[state=active]:border-x-0 dark:data-[state=active]:border-t-0 dark:data-[state=active]:border-b-primary dark:data-[state=active]:bg-transparent"
                :data-testid="`study-tab-${tab}`"
                @click="handleTabChange(tab)"
              >
                {{
                  tab === 'quiz'
                    ? $t('quiz.tabQuizCheck')
                    : tab === 'lessons'
                      ? $t('quiz.learnPath')
                      : tab === 'terms'
                        ? $t('quiz.learnTerms')
                        : $t('quiz.learnCompare')
                }}
                ({{ tabCounts[tab] }})
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <LearnQuizTab
          v-if="visitedTabs.quiz"
          v-show="activeTab === 'quiz'"
          :active="activeTab === 'quiz'"
          :initial-topic="quizTopicPrefill"
          :questions="quiz.questions"
          :quiz-id="quiz.id"
          @open-play="startQuiz"
        />

        <div v-if="visitedTabs.lessons" v-show="activeTab === 'lessons'">
          <LearnPathTab
            v-if="lessonEntries.length > 0"
            :lessons="lessonEntries"
            @open-term="handleOpenTerm"
            @start-topic="handleStartTopic"
          />
          <div
            v-else
            class="rounded-xl border border-dashed border-border bg-card p-6"
          >
            <EmptyState
              :title="$t('quiz.learnNoContent')"
              :description="$t('quiz.learnNoContentDesc')"
            />
          </div>
        </div>

        <div v-if="visitedTabs.terms" v-show="activeTab === 'terms'">
          <LearnTermsTab
            v-if="termEntries.length > 0"
            v-model:term-index="termIndex"
            v-model:term-order="termOrder"
            v-model:topic-filter="termTopicFilter"
            :terms="termEntries"
          />
          <div
            v-else
            class="rounded-xl border border-dashed border-border bg-card p-6"
          >
            <EmptyState
              :title="$t('quiz.learnNoContent')"
              :description="$t('quiz.learnNoContentDesc')"
            />
          </div>
        </div>

        <div v-if="visitedTabs.compare" v-show="activeTab === 'compare'">
          <LearnCompareTab
            v-if="comparisons.length > 0"
            :comparisons="comparisons"
          />
          <div
            v-else
            class="rounded-xl border border-dashed border-border bg-card p-6"
          >
            <EmptyState
              :title="$t('quiz.learnNoContent')"
              :description="$t('quiz.learnNoContentDesc')"
            />
          </div>
        </div>
      </template>
    </div>
  </Page>
</template>
