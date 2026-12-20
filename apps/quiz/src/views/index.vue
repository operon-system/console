<script lang="ts" setup>
import type { QuizSummaryRecord } from '@operon/quiz-core';

import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';

import { confirm, EmptyState, Page } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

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
  Input,
  Separator,
  Skeleton,
} from '@operon-core/shadcn-ui';

import {
  BarChart3,
  BookOpenCheck,
  CloudDownload,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  XCircle,
} from '@lucide/vue';

import QuizCreateSheet from '../components/QuizCreateSheet.vue';
import QuizImportDialog from '../components/QuizImportDialog.vue';
import QuizMenuDrawer from '../components/QuizMenuDrawer.vue';
import { $t } from '../locales';
import { useQuizStore } from '../stores/quiz';
import { normalizeSearchText } from '../utils/hub-filter';
import { defaultQuizCount, QUICK_SESSION_COUNTS } from '../utils/session';

defineOptions({ name: 'QuizIndexView' });

const router = useRouter();
const store = useQuizStore();
const kernel = useKernel();

const search = ref('');
const importOpen = ref(false);
const createOpen = ref(false);
const selectedCounts = ref<Record<string, number>>({});

function availableCountOptions(totalQuestions: number): number[] {
  const presets = QUICK_SESSION_COUNTS.filter((n) => n < totalQuestions);
  return presets.length > 0 ? [...presets, 0] : [];
}

function getSelectedCount(quiz: QuizSummaryRecord): number {
  return selectedCounts.value[quiz.id] ?? defaultQuizCount(quiz.questionCount);
}

function setSelectedCount(quizId: string, count: number) {
  selectedCounts.value = { ...selectedCounts.value, [quizId]: count };
}

function difficultyLabel(difficulty: string): string {
  if (difficulty === 'easy') return $t('quiz.aiEasy');
  if (difficulty === 'medium') return $t('quiz.aiMedium');
  if (difficulty === 'hard') return $t('quiz.aiHard');
  return difficulty;
}

const filteredQuizzes = computed(() => {
  const tokens = normalizeSearchText(search.value).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return store.quizzes;
  return store.quizzes.filter((item) => {
    const haystack = normalizeSearchText(
      [item.title, item.category, item.description, ...(item.tags ?? [])].join(
        ' ',
      ),
    );
    return tokens.every((token) => haystack.includes(token));
  });
});

function notify(severity: 'error' | 'info' | 'success', title: string) {
  if (kernel.notifications?.push) {
    void kernel.notifications.push({
      channels: ['toast'],
      severity,
      title,
    });
    return;
  }
  kernel.events?.notify(severity, title);
}

function playQuiz(quiz: QuizSummaryRecord, mode: 'review_mistakes' | 'solo') {
  if (mode === 'review_mistakes') {
    void router.push({
      name: 'QuizPlay',
      params: { id: quiz.id },
      query: { mode: 'review_mistakes' },
    });
    return;
  }
  const count = getSelectedCount(quiz);
  const query: Record<string, string> = {};
  if (count > 0) {
    query.count = String(count);
    query.shuffle = '1';
  } else if (quiz.questionCount > 20) {
    query.shuffle = '1';
  }
  void router.push({
    name: 'QuizPlay',
    params: { id: quiz.id },
    query: Object.keys(query).length > 0 ? query : undefined,
  });
}

function viewResults(quiz: QuizSummaryRecord) {
  void router.push({
    name: 'QuizResults',
    params: { id: quiz.id },
  });
}

async function handleDelete(quiz: QuizSummaryRecord) {
  await confirm({
    beforeClose: async ({ isConfirm }) => {
      if (!isConfirm) return true;
      try {
        await store.deleteQuiz(quiz.id);
      } catch (error) {
        notify('error', error instanceof Error ? error.message : String(error));
        return false;
      }
      notify('success', $t('quiz.quizDeleted'));
      return true;
    },
    cancelText: $t('common.cancel'),
    confirmText: $t('quiz.deleteQuiz'),
    content: $t('quiz.confirmDeleteDesc'),
    icon: 'warning',
    title: $t('quiz.confirmDeleteTitle'),
  }).catch(() => {});
}

async function refresh() {
  await store.fetchQuizzes().catch(() => {});
}

onMounted(() => {
  void refresh();
});
</script>

<template>
  <Page content-class="flex min-h-0 flex-1 flex-col gap-4" scrollable>
    <template #header-left>
      <QuizMenuDrawer
        current="index"
        @create="createOpen = true"
        @import="importOpen = true"
        @refresh="refresh"
      />
      <div class="flex min-w-0 items-center gap-2">
        <BookOpenCheck class="size-4 shrink-0 text-primary" />
        <span class="truncate text-sm font-semibold">
          {{ $t('quiz.title') }}
        </span>
      </div>
    </template>

    <template #header-right>
      <Button
        variant="outline"
        size="sm"
        class="hidden min-h-9 sm:inline-flex"
        @click="router.push({ name: 'QuizHub' })"
      >
        <CloudDownload data-icon="inline-start" />
        <span>{{ $t('quiz.hubTitle') }}</span>
      </Button>
      <Button
        variant="outline"
        size="sm"
        class="hidden min-h-9 sm:inline-flex"
        :disabled="store.loading"
        :aria-label="$t('quiz.refresh')"
        @click="refresh"
      >
        <RefreshCw
          data-icon="inline-start"
          :class="{ 'animate-spin': store.loading }"
        />
        <span>{{ $t('quiz.refresh') }}</span>
      </Button>
      <Button
        variant="outline"
        size="sm"
        class="hidden min-h-9 sm:inline-flex"
        :aria-label="$t('quiz.importBtn')"
        @click="importOpen = true"
      >
        <Upload data-icon="inline-start" />
        <span>{{ $t('quiz.importBtn') }}</span>
      </Button>
      <Button
        size="sm"
        class="size-9 px-0 sm:h-9 sm:w-auto sm:px-3"
        :aria-label="$t('quiz.newQuiz')"
        @click="createOpen = true"
      >
        <Plus />
        <span class="hidden sm:inline">{{ $t('quiz.newQuiz') }}</span>
      </Button>
    </template>

    <div class="grid grid-cols-3 gap-2 sm:gap-3">
      <Card class="gap-0 py-0">
        <CardHeader class="gap-1 p-3 sm:p-5">
          <CardDescription class="text-xs">
            {{ $t('quiz.kpiTotalQuizzes') }}
          </CardDescription>
          <CardTitle class="text-lg tabular-nums sm:text-2xl">
            {{ store.stats.totalQuizzes }}
          </CardTitle>
        </CardHeader>
      </Card>
      <Card class="gap-0 py-0">
        <CardHeader class="gap-1 p-3 sm:p-5">
          <CardDescription class="text-xs">
            {{ $t('quiz.kpiTotalQuestions') }}
          </CardDescription>
          <CardTitle class="text-lg tabular-nums sm:text-2xl">
            {{ store.stats.totalQuestions }}
          </CardTitle>
        </CardHeader>
      </Card>
      <Card class="gap-0 py-0">
        <CardHeader class="gap-1 p-3 sm:p-5">
          <CardDescription class="text-xs">
            {{ $t('quiz.kpiDueReview') }}
          </CardDescription>
          <CardTitle class="text-lg text-primary tabular-nums sm:text-2xl">
            {{ store.stats.dueReview }}
          </CardTitle>
        </CardHeader>
      </Card>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <Input
        v-model="search"
        class="w-full sm:max-w-sm"
        :placeholder="$t('quiz.searchPlaceholder')"
      />
    </div>

    <Alert v-if="store.error" variant="destructive" aria-live="polite">
      <XCircle />
      <AlertDescription>{{ store.error }}</AlertDescription>
    </Alert>

    <div
      v-if="store.loading && store.quizzes.length === 0"
      class="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3"
    >
      <Card v-for="i in 3" :key="i" class="gap-4 py-4 sm:py-5">
        <CardHeader class="gap-2 px-4 sm:px-5">
          <Skeleton class="h-5 w-24" />
          <Skeleton class="h-5 w-4/5" />
          <Skeleton class="h-4 w-full" />
        </CardHeader>
        <CardContent class="flex flex-col gap-3 px-4 sm:px-5">
          <Separator />
          <Skeleton class="h-9 w-full" />
        </CardContent>
        <CardFooter class="px-4 sm:px-5">
          <Skeleton class="h-9 w-28" />
        </CardFooter>
      </Card>
    </div>

    <div
      v-else-if="filteredQuizzes.length === 0"
      class="flex flex-1 items-center justify-center rounded-xl border border-border/70 bg-card p-6"
    >
      <EmptyState
        :title="$t('quiz.emptyTitle')"
        :description="$t('quiz.emptyDesc')"
      >
        <div class="flex flex-wrap items-center justify-center gap-2">
          <Button size="sm" variant="outline" @click="importOpen = true">
            <Upload data-icon="inline-start" />
            <span>{{ $t('quiz.importBtn') }}</span>
          </Button>
          <Button size="sm" @click="createOpen = true">
            <Plus data-icon="inline-start" />
            <span>{{ $t('quiz.newQuiz') }}</span>
          </Button>
        </div>
      </EmptyState>
    </div>

    <div
      v-else
      class="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3"
    >
      <Card
        v-for="quiz in filteredQuizzes"
        :key="quiz.id"
        class="flex flex-col justify-between gap-4 py-4 sm:py-5"
      >
        <CardHeader class="gap-2 px-4 sm:px-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="outline">{{ quiz.category }}</Badge>
            <div class="flex items-center gap-1.5">
              <Badge variant="secondary">
                {{ difficultyLabel(quiz.difficulty) }}
              </Badge>
              <Badge variant="outline">{{ quiz.source.toUpperCase() }}</Badge>
            </div>
          </div>
          <CardTitle class="text-base">{{ quiz.title }}</CardTitle>
          <CardDescription v-if="quiz.description" class="line-clamp-2 text-xs">
            {{ quiz.description }}
          </CardDescription>
        </CardHeader>

        <CardContent class="flex flex-col gap-3 px-4 sm:px-5">
          <Separator />
          <div class="grid grid-cols-3 gap-2 text-xs">
            <div>
              <div class="text-muted-foreground">
                {{ $t('quiz.colQuestions') }}
              </div>
              <div class="font-medium tabular-nums">
                {{ quiz.questionCount }}
              </div>
            </div>
            <div>
              <div class="text-muted-foreground">
                {{ $t('quiz.colMistakes') }}
              </div>
              <div
                class="font-medium tabular-nums"
                :class="quiz.mistakesCount > 0 ? 'text-destructive' : ''"
              >
                {{ quiz.mistakesCount }}
              </div>
            </div>
            <div>
              <div class="text-muted-foreground">
                {{ $t('quiz.colLastScore') }}
              </div>
              <div class="font-medium tabular-nums">
                {{
                  quiz.lastScorePct === null || quiz.lastScorePct === undefined
                    ? '—'
                    : `${quiz.lastScorePct}%`
                }}
              </div>
            </div>
          </div>
          <div
            v-if="availableCountOptions(quiz.questionCount).length > 0"
            class="flex flex-wrap items-center gap-1.5 pt-1"
          >
            <Button
              v-for="opt in availableCountOptions(quiz.questionCount)"
              :key="opt"
              type="button"
              size="sm"
              :variant="getSelectedCount(quiz) === opt ? 'default' : 'outline'"
              class="min-h-9 touch-manipulation px-2.5 text-xs sm:min-h-8"
              @click="setSelectedCount(quiz.id, opt)"
            >
              {{
                opt === 0
                  ? $t('quiz.countAll')
                  : $t('quiz.questionCountOption', { count: opt })
              }}
            </Button>
          </div>
        </CardContent>

        <CardFooter
          class="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5"
        >
          <div class="flex flex-1 flex-wrap items-center gap-2 sm:flex-initial">
            <Button
              size="sm"
              class="min-h-11 flex-1 touch-manipulation sm:min-h-9 sm:flex-initial"
              @click="playQuiz(quiz, 'solo')"
            >
              <Play data-icon="inline-start" />
              <span>{{ $t('quiz.playSolo') }}</span>
            </Button>
            <Button
              v-if="quiz.mistakesCount > 0"
              size="sm"
              variant="outline"
              class="min-h-11 flex-1 touch-manipulation sm:min-h-9 sm:flex-initial"
              @click="playQuiz(quiz, 'review_mistakes')"
            >
              <RotateCcw data-icon="inline-start" />
              <span>{{ $t('quiz.reviewMistakes') }}</span>
            </Button>
          </div>
          <div class="flex items-center gap-1">
            <Button
              size="icon-sm"
              variant="ghost"
              class="size-10 sm:size-8"
              :title="$t('quiz.viewResults')"
              :aria-label="$t('quiz.viewResults')"
              @click="viewResults(quiz)"
            >
              <BarChart3 />
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              class="size-10 text-muted-foreground hover:text-destructive sm:size-8"
              :title="$t('quiz.deleteQuiz')"
              :aria-label="$t('quiz.deleteQuiz')"
              @click="handleDelete(quiz)"
            >
              <Trash2 />
            </Button>
          </div>
        </CardFooter>
      </Card>
    </div>

    <QuizImportDialog
      v-model:open="importOpen"
      @imported="
        (_title, count) => notify('success', $t('quiz.quizImported', { count }))
      "
    />
    <QuizCreateSheet
      v-model:open="createOpen"
      @created="() => notify('success', $t('quiz.quizCreated'))"
    />
  </Page>
</template>
