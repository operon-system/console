<script lang="ts" setup>
import type { OperonVxeGridExpose, VxeTableDefines } from '@operon/common-ui';
import type { QuizDetailRecord, QuizSummaryRecord } from '@operon/quiz-core';

import { computed, onMounted, ref, toRef, watch } from 'vue';

import {
  createClientVxeFetcher,
  EmptyState,
  isInteractiveVxeCellTarget,
  OperonVxeCard,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  TableRowActions,
  useOperonVxeTable,
} from '@operon/common-ui';
import { useKernelNotifications } from '@operon/kernel';
import { preferences } from '@operon/preferences';
import { normalizeSearchText } from '@operon/quiz-core';

import {
  Badge,
  Button,
  CardDescription,
  CardTitle,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';

import {
  Archive,
  Bookmark,
  Clock,
  CloudDownload,
  Flame,
  GraduationCap,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from '@lucide/vue';

import { useLibraryActions } from '../../composables/useLibraryActions';
import { useQuizTableUrlSync } from '../../composables/useQuizTableUrlSync';
import { $t } from '../../locales';
import { useQuizStore } from '../../stores/quiz';
import { getStreakSummary } from '../../utils/streak';
import { LIBRARY_URL_FILTER_SCHEMA } from '../../utils/table-url-sync';
import QuizBackupDialog from '../QuizBackupDialog.vue';
import QuizPrintDialog from '../QuizPrintDialog.vue';
import QuizSessionDialog from '../QuizSessionDialog.vue';
import QuizShareDialog from '../QuizShareDialog.vue';
import {
  categoryLabel,
  difficultyLabel,
  difficultyVariant,
  extractContextualTags,
  formatShortDate,
  resolvePackLogo,
  tagLabel,
} from '../table/quiz-filter-helpers';
import {
  createLibraryFacetExtractors,
  createLibraryFilterFields,
  createLibraryGridOptions,
  createLibraryRowActionGroups,
  createLibrarySortExtractors,
  createLibraryToggleColumns,
  DEFAULT_LIBRARY_COLUMN_VISIBILITY,
  matchesLibraryQueryTokens,
} from './columns';
import LibraryTableMetrics from './library-table-metrics.vue';

defineOptions({ name: 'QuizLibraryPanel' });

const props = withDefaults(
  defineProps<{
    active?: boolean;
  }>(),
  {
    active: true,
  },
);

const emit = defineEmits<{
  browseHub: [];
  create: [];
  edit: [quiz: QuizDetailRecord];
  import: [];
  notify: [severity: 'error' | 'info' | 'success', title: string];
  queryChange: [query: Record<string, string>];
}>();

const store = useQuizStore();
const kernelNotifications = useKernelNotifications();
watch(
  () => store.error,
  (message) => {
    if (!message) return;
    void kernelNotifications?.push?.({
      channels: ['in-app', 'toast'],
      id: 'quiz-library-error',
      severity: 'error',
      title: message,
    });
  },
);
const gridRef = ref<null | OperonVxeGridExpose<QuizSummaryRecord>>(null);
const initialLoading = ref(true);
const learningIds = ref<Set<string>>(new Set());

async function refreshLearningIds() {
  try {
    const rows = await store.loadInstalledPacks();
    const next = new Set<string>();
    for (const row of rows) {
      const hasLessons = Array.isArray(row.lessons) && row.lessons.length > 0;
      const hasTerms = Array.isArray(row.terms) && row.terms.length > 0;
      const hasComparisons =
        Array.isArray(row.comparisons) && row.comparisons.length > 0;
      if (hasLessons || hasTerms || hasComparisons) {
        next.add(row.quizId);
      }
    }
    learningIds.value = next;
  } catch {
    learningIds.value = new Set();
  }
}

const {
  backupOpen,
  countOptionsMap,
  getSelectedCount,
  handleBulkDelete,
  inProgressMap,
  learnQuiz,
  playBookmarked,
  playDueToday,
  playQuiz,
  printOpen,
  printQuizDetail,
  refreshInProgressMap,
  resumeQuiz,
  rowCallbacks,
  sessionOpen,
  sessionQuizSummary,
  setSelectedCount,
  shareOpen,
  shareState,
  startCustomSession,
} = useLibraryActions({
  onEdit: (detail) => emit('edit', detail),
  onNotify: (severity, title) => emit('notify', severity, title),
});

const streak = computed(() => {
  void store.quizzes.length;
  void store.lastResult?.attempt.id;
  return getStreakSummary();
});

const logoMap = computed(() => {
  const map = new Map<string, null | string>();
  for (const quiz of store.quizzes) {
    map.set(quiz.id, resolvePackLogo(quiz));
  }
  return map;
});

const filterFields = computed(() => createLibraryFilterFields(store.quizzes));
const toggleColumns = computed(() => createLibraryToggleColumns());

const fetchPage = createClientVxeFetcher<QuizSummaryRecord>({
  facetExtractors: createLibraryFacetExtractors(),
  getCacheVersion: () => preferences.app.locale,
  getSource: () => store.quizzes,
  matchesTokens: matchesLibraryQueryTokens,
  normalizeKeyword: normalizeSearchText,
  sortExtractors: createLibrarySortExtractors(),
});

const {
  applyFacetPreset,
  bulkActions,
  clearAllFilters,
  clearFilterField,
  clearSelection,
  contextMenuEnabled,
  currentPage,
  density,
  explicitViewMode,
  facetCounts,
  gridOptions,
  hasCustomColumnOrder,
  hasMore,
  infiniteScroll,
  isFiltered,
  isRowSelected,
  loadedCount,
  loadingMore,
  loadMore,
  maximized,
  onCheckboxChange,
  onScrollBoundary,
  onSortChange,
  pageSize,
  reorderColumns,
  resetColumns,
  searchQuery,
  selectedFilters,
  selectedRows,
  setCurrentPage,
  setDensity,
  setPageSize,
  setSearchQuery,
  setViewMode,
  silentRefresh,
  sortField,
  sortOptions,
  sortOrder,
  toggleColumn,
  toggleColumnFixed,
  toggleContextMenu,
  toggleFilter,
  toggleInfiniteScroll,
  toggleMaximize,
  toggleRowSelection,
  toolbarColumns,
  totalRows,
} = useOperonVxeTable<QuizSummaryRecord>({
  autoFetch: false,
  bulkActions: ({ clearSelection: clearSel, selectedRows: picked }) => {
    if (picked.length === 0) return [];
    return [
      {
        id: 'library-bulk',
        items: [
          {
            icon: Trash2,
            id: 'bulk-delete',
            label: $t('quiz.deleteSelectedLabel', { count: picked.length }),
            onSelect: () => {
              void handleBulkDelete(picked, clearSel);
            },
            variant: 'destructive',
          },
        ],
      },
    ];
  },
  columns: toggleColumns,
  createGridOptions: (ctx) => createLibraryGridOptions(ctx),
  defaultColumnVisibility: DEFAULT_LIBRARY_COLUMN_VISIBILITY,
  defaultPageSize: 50,
  fetchPage,
  filterFields,
  gridRef,
  resolveRowActions: ({ row }) =>
    createLibraryRowActionGroups(
      row,
      rowCallbacks,
      learningIds.value.has(row.id),
    ),
  rowKey: 'id',
  storageKey: 'operon:quiz:library:table:vxe',
});

useQuizTableUrlSync({
  active: toRef(props, 'active'),
  matchRouteNames: ['QuizIndex'],
  onQueryChange: (query) => emit('queryChange', query),
  routeName: 'QuizIndex',
  schema: LIBRARY_URL_FILTER_SCHEMA,
  table: {
    currentPage,
    infiniteScroll,
    searchQuery,
    selectedFilters,
    silentRefresh,
    sortField,
    sortOrder,
  },
});

function handleCellDblclick(
  params: VxeTableDefines.CellDblclickEventParams<QuizSummaryRecord>,
) {
  if (isInteractiveVxeCellTarget(params)) return;
  resumeQuiz(params.row);
}

let isFetchingQuizzes = false;
let lastSyncedQuizzes: QuizSummaryRecord[] = store.quizzes;

async function refresh() {
  isFetchingQuizzes = true;
  try {
    await store.fetchQuizzes();
    lastSyncedQuizzes = store.quizzes;
    refreshInProgressMap();
    void refreshLearningIds();
    await silentRefresh();
  } finally {
    isFetchingQuizzes = false;
    initialLoading.value = false;
  }
}

watch(
  () => store.quizzes,
  (nextQuizzes) => {
    if (isFetchingQuizzes || nextQuizzes === lastSyncedQuizzes) return;
    lastSyncedQuizzes = nextQuizzes;
    refreshInProgressMap();
    void refreshLearningIds();
    void silentRefresh();
  },
);

onMounted(() => {
  void refresh();
});
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
    <OperonVxeGrid
      ref="gridRef"
      card-grid-class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
      class="min-h-0 flex-1"
      :has-more="infiniteScroll && hasMore"
      :initial-loading="initialLoading"
      :is-row-selected="isRowSelected"
      :loading-more="loadingMore"
      :maximized="maximized"
      :on-toggle-row-selection="toggleRowSelection"
      :options="gridOptions"
      :view-mode="explicitViewMode ?? undefined"
      @cell-dblclick="handleCellDblclick"
      @checkbox-change="onCheckboxChange"
      @load-more="loadMore"
      @scroll-boundary="onScrollBoundary"
      @sort-change="onSortChange"
    >
      <template #metrics>
        <div
          v-if="
            streak.streakDays > 0 ||
            streak.todayQuestions > 0 ||
            store.dueTotal > 0 ||
            store.bookmarkedCount > 0
          "
          class="flex flex-wrap items-center gap-2 lg:hidden"
        >
          <Badge
            v-if="streak.streakDays > 0 || streak.todayQuestions > 0"
            variant="secondary"
            class="gap-1.5 font-normal tabular-nums"
            data-testid="quiz-streak-badge"
          >
            <Flame class="size-3.5 text-warning" />
            <span>
              {{
                $t('quiz.streakBadge', {
                  days: streak.streakDays,
                  today: streak.todayQuestions,
                })
              }}
            </span>
          </Badge>
          <Button
            v-if="store.dueTotal > 0"
            type="button"
            variant="outline"
            size="sm"
            class="text-xs tabular-nums"
            @click="playDueToday"
          >
            <Clock data-icon="inline-start" class="text-warning" />
            <span>{{ $t('quiz.dueTodayBtn', { count: store.dueTotal }) }}</span>
          </Button>
          <Button
            v-if="store.bookmarkedCount > 0"
            type="button"
            variant="outline"
            size="sm"
            class="text-xs tabular-nums"
            @click="playBookmarked"
          >
            <Bookmark data-icon="inline-start" class="text-primary" />
            <span>
              {{ $t('quiz.bookmarkedBtn', { count: store.bookmarkedCount }) }}
            </span>
          </Button>
        </div>
      </template>

      <template #toolbar="{ viewMode: currentViewMode }">
        <OperonVxeToolbar
          :bulk-actions="bulkActions"
          :bulk-label="$t('common.actions')"
          :columns="toolbarColumns"
          :columns-customized="hasCustomColumnOrder"
          :context-menu-enabled="contextMenuEnabled"
          :density="density"
          :facet-counts="facetCounts"
          :filter-fields="filterFields"
          :infinite-scroll="infiniteScroll"
          :loading="store.loading && !initialLoading"
          :maximized="maximized"
          :on-clear-selection="clearSelection"
          :on-refresh="refresh"
          :on-sort-change="onSortChange"
          :on-toggle-context-menu="toggleContextMenu"
          :on-toggle-infinite-scroll="toggleInfiniteScroll"
          :on-toggle-maximize="toggleMaximize"
          :on-update-view-mode="setViewMode"
          :search-placeholder="$t('quiz.searchPlaceholder')"
          :search-value="searchQuery"
          :selected-count="selectedRows.length"
          :selected-filters="selectedFilters"
          :selected-label="
            $t('common.table.selectedCount', { count: selectedRows.length })
          "
          :sort-field="sortField"
          :sort-options="sortOptions"
          :sort-order="sortOrder"
          :view-mode="currentViewMode"
          @clear-all-filters="clearAllFilters"
          @clear-filter-field="clearFilterField"
          @reorder-columns="reorderColumns"
          @reset-columns="resetColumns"
          @toggle-column="toggleColumn"
          @toggle-column-fixed="toggleColumnFixed"
          @toggle-filter="toggleFilter"
          @update:density="setDensity"
          @update:search-value="setSearchQuery"
        >
          <template #filters-extra>
            <Button
              v-if="store.dueTotal > 0"
              type="button"
              variant="outline"
              size="sm"
              class="hidden text-xs tabular-nums lg:inline-flex"
              data-testid="quiz-due-today-btn"
              @click="playDueToday"
            >
              <Clock data-icon="inline-start" class="text-warning" />
              <span>{{
                $t('quiz.dueTodayBtn', { count: store.dueTotal })
              }}</span>
            </Button>
            <Button
              v-if="store.bookmarkedCount > 0"
              type="button"
              variant="outline"
              size="sm"
              class="hidden text-xs tabular-nums lg:inline-flex"
              data-testid="quiz-bookmarked-btn"
              @click="playBookmarked"
            >
              <Bookmark data-icon="inline-start" class="text-primary" />
              <span>
                {{ $t('quiz.bookmarkedBtn', { count: store.bookmarkedCount }) }}
              </span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              class="text-muted-foreground hover:text-foreground"
              :aria-label="$t('quiz.backupBtn')"
              :title="$t('quiz.backupBtn')"
              data-testid="quiz-backup-btn"
              @click="backupOpen = true"
            >
              <Archive />
            </Button>
          </template>
        </OperonVxeToolbar>
      </template>

      <template #title="{ row: quiz }">
        <div class="flex min-w-0 items-center gap-2.5 py-0.5">
          <img
            v-if="logoMap.get(quiz.id)"
            :src="logoMap.get(quiz.id) ?? undefined"
            alt=""
            aria-hidden="true"
            loading="lazy"
            referrerpolicy="no-referrer"
            class="size-7 shrink-0 rounded-md object-contain"
            @error="($event.target as HTMLImageElement).style.display = 'none'"
          />
          <div class="flex min-w-0 flex-1 flex-col gap-0.5">
            <div class="flex min-w-0 items-center gap-1.5">
              <Button
                type="button"
                variant="link"
                size="sm"
                :title="quiz.title"
                class="h-auto min-w-0 justify-start truncate p-0 text-left text-sm font-semibold text-foreground"
                @click.stop="resumeQuiz(quiz)"
              >
                <span class="truncate">{{ quiz.title }}</span>
              </Button>
              <Badge
                v-for="tag in extractContextualTags(quiz.tags)"
                :key="tag"
                as="button"
                type="button"
                variant="secondary"
                class="shrink-0 cursor-pointer px-1.5 py-0 text-[10px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                @click.stop="toggleFilter('tags', tag)"
              >
                {{ tagLabel(tag) }}
              </Badge>
              <Badge
                v-if="inProgressMap[quiz.id]"
                variant="secondary"
                class="shrink-0 px-1.5 py-0 text-[10px] font-medium tabular-nums"
              >
                {{
                  $t('quiz.inProgressBadge', {
                    current: (inProgressMap[quiz.id]?.currentIndex ?? 0) + 1,
                    total: inProgressMap[quiz.id]?.total ?? quiz.questionCount,
                  })
                }}
              </Badge>
            </div>
            <span
              v-if="quiz.description"
              :title="quiz.description"
              class="truncate text-xs text-muted-foreground"
            >
              {{ quiz.description }}
            </span>
          </div>
        </div>
      </template>

      <template #category="{ row: quiz }">
        <Badge
          as="button"
          type="button"
          variant="outline"
          class="max-w-full cursor-pointer truncate font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          :aria-label="`${$t('quiz.colCategory')}: ${categoryLabel(quiz.category)}`"
          @click.stop="toggleFilter('category', quiz.category || 'general')"
        >
          {{ categoryLabel(quiz.category) }}
        </Badge>
      </template>

      <template #difficulty="{ row: quiz }">
        <Badge
          as="button"
          type="button"
          :variant="difficultyVariant(quiz.difficulty)"
          class="cursor-pointer font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          :aria-label="`${$t('quiz.colDifficulty')}: ${difficultyLabel(quiz.difficulty)}`"
          @click.stop="toggleFilter('difficulty', quiz.difficulty || 'medium')"
        >
          {{ difficultyLabel(quiz.difficulty) }}
        </Badge>
      </template>

      <template #questionCount="{ row: quiz }">
        <span class="tabular-nums">{{ quiz.questionCount }}</span>
      </template>

      <template #mistakesCount="{ row: quiz }">
        <Button
          v-if="quiz.mistakesCount > 0"
          type="button"
          variant="link"
          size="sm"
          class="h-auto p-0 font-medium text-destructive tabular-nums"
          :aria-label="`${$t('quiz.statusDueReview')}: ${quiz.mistakesCount}`"
          @click.stop="toggleFilter('status', 'due_review')"
        >
          {{ quiz.mistakesCount }}
        </Button>
        <span v-else class="text-muted-foreground tabular-nums">0</span>
      </template>

      <template #lastScorePct="{ row: quiz }">
        <span class="tabular-nums">
          {{
            quiz.lastScorePct === null || quiz.lastScorePct === undefined
              ? '—'
              : `${quiz.lastScorePct}%`
          }}
        </span>
      </template>

      <template #source="{ row: quiz }">
        <Badge variant="outline" class="font-mono text-[11px] font-normal">
          {{ quiz.source.toUpperCase() }}
        </Badge>
      </template>

      <template #tags="{ row: quiz }">
        <div
          v-if="(quiz.tags ?? []).length > 0"
          class="flex flex-wrap items-center gap-1 overflow-hidden"
        >
          <Badge
            v-for="tag in (quiz.tags ?? []).slice(0, 2)"
            :key="tag"
            as="button"
            type="button"
            variant="secondary"
            class="max-w-[96px] cursor-pointer truncate px-1.5 py-0 text-[11px] font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            :aria-label="`${$t('quiz.colTags')}: ${tagLabel(tag)}`"
            @click.stop="toggleFilter('tags', tag.trim().toLowerCase())"
          >
            #{{ tagLabel(tag) }}
          </Badge>
          <Badge
            v-if="(quiz.tags ?? []).length > 2"
            variant="outline"
            class="px-1 py-0 text-[10px] font-normal tabular-nums"
          >
            +{{ (quiz.tags ?? []).length - 2 }}
          </Badge>
        </div>
        <span v-else class="text-muted-foreground">—</span>
      </template>

      <template #attemptCount="{ row: quiz }">
        <span class="tabular-nums">{{ quiz.attemptCount }}</span>
      </template>

      <template #updatedAt="{ row: quiz }">
        <span class="text-xs text-muted-foreground tabular-nums">
          {{ formatShortDate(quiz.updatedAt) }}
        </span>
      </template>

      <template #actions="{ row: quiz }">
        <TableRowActions
          justify="end"
          :resolve-groups="
            () =>
              createLibraryRowActionGroups(
                quiz,
                rowCallbacks,
                learningIds.has(quiz.id),
              )
          "
          :trigger-label="$t('common.actions')"
          trigger-size="icon-sm"
        >
          <template #leading>
            <Button
              v-if="learningIds.has(quiz.id)"
              size="sm"
              variant="outline"
              class="h-7 px-2.5 text-xs"
              @click.stop="learnQuiz(quiz)"
            >
              <GraduationCap data-icon="inline-start" />
              <span>{{ $t('quiz.tabLearn') }}</span>
            </Button>
            <Button
              size="sm"
              class="h-7 px-2.5 text-xs"
              @click.stop="resumeQuiz(quiz)"
            >
              <Play data-icon="inline-start" />
              <span>{{
                inProgressMap[quiz.id]
                  ? $t('quiz.continueQuiz')
                  : $t('quiz.playSolo')
              }}</span>
            </Button>
          </template>
        </TableRowActions>
      </template>

      <template #card-item="{ row: quiz, selected, toggleSelect }">
        <OperonVxeCard
          :on-toggle-select="toggleSelect"
          :select-label="quiz.title"
          :selected="selected"
        >
          <template #header>
            <div class="flex min-w-0 items-start gap-3">
              <img
                v-if="logoMap.get(quiz.id)"
                :src="logoMap.get(quiz.id) ?? undefined"
                alt=""
                aria-hidden="true"
                loading="lazy"
                referrerpolicy="no-referrer"
                class="mt-0.5 size-9 shrink-0 rounded-lg object-contain"
                @error="
                  ($event.target as HTMLImageElement).style.display = 'none'
                "
              />
              <div class="flex min-w-0 flex-1 flex-col gap-1">
                <CardTitle
                  class="min-w-0 break-words text-sm leading-snug font-semibold sm:text-base"
                >
                  {{ quiz.title }}
                </CardTitle>
                <CardDescription
                  v-if="quiz.description"
                  class="line-clamp-2 break-words text-xs"
                >
                  {{ quiz.description }}
                </CardDescription>
              </div>
            </div>
          </template>

          <template #content>
            <div class="flex flex-wrap items-center gap-1.5">
              <Badge
                as="button"
                type="button"
                variant="outline"
                class="max-w-full cursor-pointer truncate font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                :aria-label="`${$t('quiz.colCategory')}: ${categoryLabel(quiz.category)}`"
                @click="toggleFilter('category', quiz.category || 'general')"
              >
                {{ categoryLabel(quiz.category) }}
              </Badge>
              <Badge
                v-for="tag in extractContextualTags(quiz.tags)"
                :key="tag"
                as="button"
                type="button"
                variant="secondary"
                class="cursor-pointer font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                @click="toggleFilter('tags', tag)"
              >
                {{ tagLabel(tag) }}
              </Badge>
              <Badge
                as="button"
                type="button"
                :variant="difficultyVariant(quiz.difficulty)"
                class="cursor-pointer font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                :aria-label="`${$t('quiz.colDifficulty')}: ${difficultyLabel(quiz.difficulty)}`"
                @click="toggleFilter('difficulty', quiz.difficulty || 'medium')"
              >
                {{ difficultyLabel(quiz.difficulty) }}
              </Badge>
              <Badge
                v-if="inProgressMap[quiz.id]"
                variant="secondary"
                class="font-normal tabular-nums"
              >
                {{
                  $t('quiz.inProgressBadge', {
                    current: (inProgressMap[quiz.id]?.currentIndex ?? 0) + 1,
                    total: inProgressMap[quiz.id]?.total ?? quiz.questionCount,
                  })
                }}
              </Badge>
            </div>

            <div
              class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums"
            >
              <span>
                {{ $t('quiz.colQuestions') }}:
                <span class="font-medium text-foreground">{{
                  quiz.questionCount
                }}</span>
              </span>
              <span v-if="quiz.mistakesCount > 0" class="text-destructive">
                {{ $t('quiz.colMistakes') }}:
                <span class="font-medium">{{ quiz.mistakesCount }}</span>
              </span>
              <span
                v-if="
                  quiz.lastScorePct !== null && quiz.lastScorePct !== undefined
                "
              >
                {{ $t('quiz.colLastScore') }}:
                <span class="font-medium text-foreground"
                  >{{ quiz.lastScorePct }}%</span
                >
              </span>
            </div>

            <ToggleGroup
              v-if="(countOptionsMap.get(quiz.id)?.length ?? 0) > 0"
              type="single"
              variant="outline"
              size="sm"
              class="flex-wrap justify-start"
              :model-value="String(getSelectedCount(quiz))"
              @update:model-value="
                (val) => {
                  if (typeof val === 'string' && val !== '') {
                    setSelectedCount(quiz.id, Number(val));
                  }
                }
              "
            >
              <ToggleGroupItem
                v-for="opt in countOptionsMap.get(quiz.id)"
                :key="opt"
                :value="String(opt)"
                class="h-8 touch-manipulation whitespace-nowrap px-2.5 text-xs"
              >
                {{
                  opt === 0
                    ? $t('quiz.countAll')
                    : $t('quiz.questionCountOption', { count: opt })
                }}
              </ToggleGroupItem>
            </ToggleGroup>
          </template>

          <template #footer>
            <Button
              size="sm"
              class="h-9 min-w-0 flex-1 touch-manipulation"
              @click="resumeQuiz(quiz)"
            >
              <Play data-icon="inline-start" />
              <span class="truncate">{{
                inProgressMap[quiz.id]
                  ? $t('quiz.continueQuiz')
                  : $t('quiz.playSolo')
              }}</span>
            </Button>
            <Button
              v-if="learningIds.has(quiz.id)"
              size="sm"
              variant="outline"
              class="h-9 shrink-0 touch-manipulation"
              @click="learnQuiz(quiz)"
            >
              <GraduationCap data-icon="inline-start" />
              <span>{{ $t('quiz.tabLearn') }}</span>
            </Button>
            <Button
              v-if="quiz.mistakesCount > 0"
              size="sm"
              variant="outline"
              class="h-9 shrink-0 touch-manipulation"
              @click="playQuiz(quiz, 'review_mistakes')"
            >
              <RotateCcw data-icon="inline-start" />
              <span>{{ $t('quiz.reviewMistakes') }}</span>
            </Button>
            <TableRowActions
              :resolve-groups="
                () =>
                  createLibraryRowActionGroups(
                    quiz,
                    rowCallbacks,
                    learningIds.has(quiz.id),
                  )
              "
              trigger-class="size-9 shrink-0 touch-manipulation"
              trigger-size="icon"
              trigger-variant="outline"
            />
          </template>
        </OperonVxeCard>
      </template>

      <template #empty>
        <EmptyState
          :description="
            isFiltered ? $t('quiz.hubFilterEmptyDesc') : $t('quiz.emptyDesc')
          "
          :title="
            isFiltered ? $t('quiz.hubFilterEmptyTitle') : $t('quiz.emptyTitle')
          "
        >
          <Button
            v-if="isFiltered"
            size="sm"
            variant="outline"
            @click="clearAllFilters"
          >
            <X data-icon="inline-start" />
            <span>{{ $t('quiz.hubFilterClear') }}</span>
          </Button>
          <div v-else class="flex flex-wrap items-center justify-center gap-2">
            <Button size="sm" @click="emit('browseHub')">
              <CloudDownload data-icon="inline-start" />
              <span>{{ $t('quiz.browseHub') }}</span>
            </Button>
            <Button size="sm" variant="outline" @click="emit('import')">
              <Upload data-icon="inline-start" />
              <span>{{ $t('quiz.importBtn') }}</span>
            </Button>
            <Button size="sm" variant="outline" @click="emit('create')">
              <Plus data-icon="inline-start" />
              <span>{{ $t('quiz.newQuiz') }}</span>
            </Button>
          </div>
        </EmptyState>
      </template>

      <template #footer>
        <LibraryTableMetrics
          :initial-loading="initialLoading"
          :loaded="loadedCount"
          :loading="loadingMore"
          :quizzes="store.quizzes"
          :selected-filters="selectedFilters"
          :total="totalRows"
          @apply-preset="applyFacetPreset"
        />
      </template>

      <template #pagination>
        <OperonVxePagination
          v-if="!infiniteScroll"
          :current-page="currentPage"
          :page-size="pageSize"
          :page-sizes="[10, 20, 30, 50]"
          :total="totalRows"
          @update:current-page="setCurrentPage"
          @update:page-size="setPageSize"
        />
      </template>
    </OperonVxeGrid>
  </div>

  <QuizPrintDialog v-model:open="printOpen" :quiz="printQuizDetail" />
  <QuizSessionDialog
    v-model:open="sessionOpen"
    :quiz="sessionQuizSummary"
    @start="startCustomSession"
  />
  <QuizBackupDialog
    v-model:open="backupOpen"
    @notify="(sev, title) => emit('notify', sev, title)"
  />
  <QuizShareDialog
    v-model:open="shareOpen"
    :hint="shareState.hint"
    :show-qr="shareState.showQr"
    :title="shareState.title"
    :url="shareState.url"
  />
</template>
