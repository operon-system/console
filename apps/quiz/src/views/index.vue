<script lang="ts" setup>
import type { QuizSummaryRecord } from '@operon/sdk';

import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';

import { confirm, EmptyState, Page } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import {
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
} from '@operon-core/shadcn-ui';

import {
  BarChart3,
  BookOpenCheck,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from '@lucide/vue';

import QuizAiSheet from '../components/QuizAiSheet.vue';
import QuizCreateSheet from '../components/QuizCreateSheet.vue';
import QuizImportDialog from '../components/QuizImportDialog.vue';
import { $t } from '../locales';
import { useQuizStore } from '../stores/quiz';

defineOptions({ name: 'QuizIndexView' });

const router = useRouter();
const store = useQuizStore();
const kernel = useKernel();

const search = ref('');
const importOpen = ref(false);
const createOpen = ref(false);
const aiOpen = ref(false);

const filteredQuizzes = computed(() => {
  const q = search.value.trim().toLowerCase();
  if (!q) return store.quizzes;
  return store.quizzes.filter(
    (item) =>
      item.title.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q),
  );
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
  void router.push({
    name: 'QuizPlay',
    params: { id: quiz.id },
    query: mode === 'review_mistakes' ? { mode: 'review_mistakes' } : undefined,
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
  store.subscribeEvents();
  void refresh();
});

onBeforeUnmount(() => {
  store.unsubscribeEvents();
});
</script>

<template>
  <Page content-class="flex min-h-0 flex-1 flex-col gap-4" scrollable>
    <template #header-left>
      <div class="flex items-center gap-2">
        <BookOpenCheck class="size-4 text-primary" />
        <span class="text-sm font-semibold">{{ $t('quiz.title') }}</span>
      </div>
    </template>

    <template #header-actions>
      <Button
        variant="outline"
        size="sm"
        :disabled="store.loading"
        @click="refresh"
      >
        <RefreshCw
          data-icon="inline-start"
          :class="{ 'animate-spin': store.loading }"
        />
        <span>{{ $t('quiz.refresh') }}</span>
      </Button>
      <Button variant="outline" size="sm" @click="aiOpen = true">
        <Sparkles data-icon="inline-start" />
        <span>{{ $t('quiz.aiBtn') }}</span>
      </Button>
      <Button variant="outline" size="sm" @click="importOpen = true">
        <Upload data-icon="inline-start" />
        <span>{{ $t('quiz.importBtn') }}</span>
      </Button>
      <Button size="sm" @click="createOpen = true">
        <Plus data-icon="inline-start" />
        <span>{{ $t('quiz.newQuiz') }}</span>
      </Button>
    </template>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Card>
        <CardHeader class="pb-2">
          <CardDescription>{{ $t('quiz.kpiTotalQuizzes') }}</CardDescription>
          <CardTitle class="text-2xl">{{ store.stats.totalQuizzes }}</CardTitle>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader class="pb-2">
          <CardDescription>{{ $t('quiz.kpiTotalQuestions') }}</CardDescription>
          <CardTitle class="text-2xl">
            {{ store.stats.totalQuestions }}
          </CardTitle>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader class="pb-2">
          <CardDescription>{{ $t('quiz.kpiDueReview') }}</CardDescription>
          <CardTitle class="text-2xl text-primary">
            {{ store.stats.dueReview }}
          </CardTitle>
        </CardHeader>
      </Card>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <Input
        v-model="search"
        class="max-w-sm"
        :placeholder="$t('quiz.searchPlaceholder')"
      />
    </div>

    <p v-if="store.error" class="text-destructive text-xs">{{ store.error }}</p>

    <div
      v-if="filteredQuizzes.length === 0"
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

    <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      <Card
        v-for="quiz in filteredQuizzes"
        :key="quiz.id"
        class="flex flex-col justify-between"
      >
        <CardHeader class="gap-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="outline">{{ quiz.category }}</Badge>
            <div class="flex items-center gap-1.5">
              <Badge variant="secondary">{{ quiz.difficulty }}</Badge>
              <Badge variant="outline">{{ quiz.source.toUpperCase() }}</Badge>
            </div>
          </div>
          <CardTitle class="text-base">{{ quiz.title }}</CardTitle>
          <CardDescription v-if="quiz.description" class="line-clamp-2 text-xs">
            {{ quiz.description }}
          </CardDescription>
        </CardHeader>

        <CardContent class="flex flex-col gap-3">
          <Separator />
          <div class="grid grid-cols-3 gap-2 text-xs">
            <div>
              <div class="text-muted-foreground">
                {{ $t('quiz.colQuestions') }}
              </div>
              <div class="font-medium">{{ quiz.questionCount }}</div>
            </div>
            <div>
              <div class="text-muted-foreground">
                {{ $t('quiz.colMistakes') }}
              </div>
              <div
                class="font-medium"
                :class="quiz.mistakesCount > 0 ? 'text-destructive' : ''"
              >
                {{ quiz.mistakesCount }}
              </div>
            </div>
            <div>
              <div class="text-muted-foreground">
                {{ $t('quiz.colLastScore') }}
              </div>
              <div class="font-medium">
                {{
                  quiz.lastScorePct === null || quiz.lastScorePct === undefined
                    ? '—'
                    : `${quiz.lastScorePct}%`
                }}
              </div>
            </div>
          </div>
        </CardContent>

        <CardFooter class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <Button size="sm" @click="playQuiz(quiz, 'solo')">
              <Play data-icon="inline-start" />
              <span>{{ $t('quiz.playSolo') }}</span>
            </Button>
            <Button
              v-if="quiz.mistakesCount > 0"
              size="sm"
              variant="outline"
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
              :title="$t('quiz.viewResults')"
              :aria-label="$t('quiz.viewResults')"
              @click="viewResults(quiz)"
            >
              <BarChart3 />
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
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
    <QuizAiSheet
      v-model:open="aiOpen"
      @generated="
        (_title, count) =>
          notify('success', $t('quiz.quizGenerated', { count }))
      "
    />
  </Page>
</template>
