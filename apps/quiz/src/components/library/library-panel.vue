<script lang="ts" setup>
import type { OperonVxeGridExpose, VxeTableDefines } from '@operon/common-ui';
import type { QuizDetailRecord, QuizSummaryRecord } from '@operon/quiz-core';

import type {
  InProgressSessionSummary,
  PlaySessionOptions,
} from '../../utils/session';

import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import {
  confirm,
  createClientVxeFetcher,
  EmptyState,
  isInteractiveVxeCellTarget,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  TableRowActions,
  useOperonVxeTable,
} from '@operon/common-ui';
import { preferences } from '@operon/preferences';
import { normalizeSearchText } from '@operon/quiz-core';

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
  Skeleton,
} from '@operon-core/shadcn-ui';

import {
  Archive,
  Bookmark,
  Clock,
  CloudDownload,
  Flame,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  X,
  XCircle,
} from '@lucide/vue';

import { $t } from '../../locales';
import { BOOKMARKED_DECK_ID, DUE_DECK_ID } from '../../quiz-repo';
import { useQuizStore } from '../../stores/quiz';
import { exportQuizFile } from '../../utils/export';
import {
  buildPlayQueryParams,
  clearQuizSessions,
  collectInProgressSessions,
  defaultQuizCount,
  QUICK_SESSION_COUNTS,
} from '../../utils/session';
import { buildSharedQuizUrl } from '../../utils/share-link';
import { getStreakSummary } from '../../utils/streak';
import QuizBackupDialog from '../QuizBackupDialog.vue';
import QuizPrintDialog from '../QuizPrintDialog.vue';
import QuizSessionDialog from '../QuizSessionDialog.vue';
import QuizShareDialog from '../QuizShareDialog.vue';
import {
  categoryLabel,
  difficultyLabel,
  difficultyVariant,
  formatShortDate,
  resolvePackLogo,
  tagLabel,
  useIsDesktopOrTablet,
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

const emit = defineEmits<{
  browseHub: [];
  create: [];
  edit: [quiz: QuizDetailRecord];
  import: [];
  notify: [severity: 'error' | 'info' | 'success', title: string];
}>();

const router = useRouter();
const store = useQuizStore();
const isDesktopOrTablet = useIsDesktopOrTablet();
const gridRef = ref<null | OperonVxeGridExpose<QuizSummaryRecord>>(null);
const selectedCounts = ref<Record<string, number>>({});
const inProgressMap = ref<Record<string, InProgressSessionSummary | null>>({});
const initialLoading = ref(true);
const printOpen = ref(false);
const printQuizDetail = ref<null | QuizDetailRecord>(null);
const sessionOpen = ref(false);
const sessionQuizSummary = ref<null | QuizSummaryRecord>(null);
const backupOpen = ref(false);
const shareOpen = ref(false);
const shareState = ref<{
  hint: string;
  showQr: boolean;
  title: string;
  url: string;
}>({ hint: '', showQr: true, title: '', url: '' });
const streak = computed(() => {
  // Re-evaluate whenever quiz attempts refresh store.quizzes.
  void store.quizzes.length;
  void store.lastResult?.attempt.id;
  return getStreakSummary();
});

async function handleShare(quiz: QuizSummaryRecord) {
  try {
    const detail = await store.openQuiz(quiz.id);
    if (!detail) return;
    const encoded = await buildSharedQuizUrl(detail);
    shareState.value = {
      hint: encoded.qrSafe ? '' : $t('quiz.shareLinkTooDenseQr'),
      showQr: encoded.qrSafe,
      title: detail.title,
      url: encoded.url,
    };
    shareOpen.value = true;
  } catch (error) {
    emit(
      'notify',
      'error',
      error instanceof Error ? error.message : String(error),
    );
  }
}

function playDueToday() {
  void router.push({ name: 'QuizPlay', params: { id: DUE_DECK_ID } });
}

function playBookmarked() {
  void router.push({ name: 'QuizPlay', params: { id: BOOKMARKED_DECK_ID } });
}

function openCustomSession(quiz: QuizSummaryRecord) {
  sessionQuizSummary.value = quiz;
  sessionOpen.value = true;
}

function startCustomSession(
  quiz: QuizSummaryRecord,
  options: PlaySessionOptions,
) {
  const query = buildPlayQueryParams(options);
  void router.push({
    name: 'QuizPlay',
    params: { id: quiz.id },
    query: Object.keys(query).length > 0 ? query : undefined,
  });
}

async function handlePrint(quiz: QuizSummaryRecord) {
  try {
    const detail = await store.openQuiz(quiz.id);
    if (!detail) return;
    printQuizDetail.value = detail;
    printOpen.value = true;
  } catch (error) {
    emit(
      'notify',
      'error',
      error instanceof Error ? error.message : String(error),
    );
  }
}

function refreshInProgressMap() {
  inProgressMap.value = collectInProgressSessions();
}

function parseSessionOptionsFromSummary(
  quizId: string,
  session: InProgressSessionSummary,
): PlaySessionOptions {
  const options: PlaySessionOptions = {
    count: session.count,
  };
  const prefix = `operon-quiz-play-session:v1:${encodeURIComponent(quizId)}:`;
  if (!session.storageKey.startsWith(prefix)) {
    if (session.shuffle) {
      options.shuffleQuestions = true;
      options.shuffleOptions = true;
    }
    return options;
  }
  const parts = session.storageKey.slice(prefix.length).split(':');
  const shufflePart = parts[2] ?? '';
  if (/^[01]{2}$/.test(shufflePart)) {
    options.shuffleQuestions = shufflePart[0] === '1';
    options.shuffleOptions = shufflePart[1] === '1';
  } else if (session.shuffle) {
    options.shuffleQuestions = true;
    options.shuffleOptions = true;
  } else {
    options.shuffleQuestions = false;
    options.shuffleOptions = false;
  }

  let rest = parts.slice(3).join(':');
  if (rest === 'ex1' || rest.startsWith('ex1-')) {
    options.examMode = true;
    rest = rest.slice(3).replace(/^-/, '');
  }
  if (rest === 'mistakes' || rest.startsWith('mistakes-')) {
    options.source = 'mistakes';
    rest = rest.slice('mistakes'.length).replace(/^-/, '');
  } else if (rest === 'unseen' || rest.startsWith('unseen-')) {
    options.source = 'unseen';
    rest = rest.slice('unseen'.length).replace(/^-/, '');
  }
  const limitMatch = /^lm(\d+)(?:-|$)/.exec(rest);
  if (limitMatch?.[1]) {
    const limit = Number.parseInt(limitMatch[1], 10);
    if (Number.isInteger(limit) && limit > 0) options.limitMinutes = limit;
    rest = rest.slice(limitMatch[0].length);
  }
  if (rest.startsWith('s') && rest.length > 1) {
    const rawSeed = rest.slice(1);
    try {
      options.seed = decodeURIComponent(rawSeed);
    } catch {
      options.seed = rawSeed;
    }
  }
  return options;
}

function resumeQuiz(quiz: QuizSummaryRecord) {
  const session = inProgressMap.value[quiz.id];
  if (!session) {
    playQuiz(quiz, 'solo');
    return;
  }
  const query = buildPlayQueryParams(
    parseSessionOptionsFromSummary(quiz.id, session),
  );
  if (session.mode === 'review_mistakes') {
    query.mode = 'review_mistakes';
  }
  void router.push({
    name: 'QuizPlay',
    params: { id: quiz.id },
    query: Object.keys(query).length > 0 ? query : undefined,
  });
}

async function handleEdit(quiz: QuizSummaryRecord) {
  try {
    const detail = await store.openQuiz(quiz.id);
    if (detail) emit('edit', detail);
  } catch (error) {
    emit(
      'notify',
      'error',
      error instanceof Error ? error.message : String(error),
    );
  }
}

async function handleExport(quiz: QuizSummaryRecord, format: 'csv' | 'json') {
  try {
    const detail = await store.openQuiz(quiz.id);
    if (!detail) return;
    exportQuizFile(detail, format);
    emit('notify', 'success', $t('quiz.exportSuccess', { title: quiz.title }));
  } catch (error) {
    emit(
      'notify',
      'error',
      error instanceof Error ? error.message : String(error),
    );
  }
}

function availableCountOptions(totalQuestions: number): number[] {
  const presets = QUICK_SESSION_COUNTS.filter((n) => n < totalQuestions);
  return presets.length > 0 ? [...presets, 0] : [];
}

const logoMap = computed(() => {
  const map = new Map<string, null | string>();
  for (const quiz of store.quizzes) {
    map.set(quiz.id, resolvePackLogo(quiz));
  }
  return map;
});

const countOptionsMap = computed(() => {
  const map = new Map<string, number[]>();
  for (const quiz of store.quizzes) {
    map.set(quiz.id, availableCountOptions(quiz.questionCount));
  }
  return map;
});

function getSelectedCount(quiz: QuizSummaryRecord): number {
  return selectedCounts.value[quiz.id] ?? defaultQuizCount(quiz.questionCount);
}

function setSelectedCount(quizId: string, count: number) {
  selectedCounts.value = { ...selectedCounts.value, [quizId]: count };
}

function playQuiz(
  quiz: QuizSummaryRecord,
  mode: 'review_mistakes' | 'solo',
  explicitCount?: number,
) {
  if (mode === 'review_mistakes') {
    void router.push({
      name: 'QuizPlay',
      params: { id: quiz.id },
      query: { mode: 'review_mistakes' },
    });
    return;
  }
  const count = explicitCount ?? getSelectedCount(quiz);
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
  void router.push({ name: 'QuizResults', params: { id: quiz.id } });
}

async function handleDelete(quiz: QuizSummaryRecord) {
  await confirm({
    beforeClose: async ({ isConfirm }) => {
      if (!isConfirm) return true;
      try {
        await store.deleteQuiz(quiz.id);
        clearQuizSessions(quiz.id);
        refreshInProgressMap();
      } catch (error) {
        emit(
          'notify',
          'error',
          error instanceof Error ? error.message : String(error),
        );
        return false;
      }
      emit('notify', 'success', $t('quiz.quizDeleted'));
      return true;
    },
    cancelText: $t('common.cancel'),
    confirmText: $t('quiz.deleteQuiz'),
    content: $t('quiz.confirmDeleteDesc'),
    icon: 'warning',
    title: $t('quiz.confirmDeleteTitle'),
  }).catch(() => {});
}

async function handleBulkDelete(
  picked: QuizSummaryRecord[],
  onDone: () => void,
) {
  if (picked.length === 0) return;
  await confirm({
    beforeClose: async ({ isConfirm }) => {
      if (!isConfirm) return true;
      const { deletedIds, results } = await store.deleteQuizzes(
        picked.map((quiz) => quiz.id),
      );
      for (const id of deletedIds) {
        clearQuizSessions(id);
      }
      const deleted = deletedIds.size;
      if (deleted > 0) {
        refreshInProgressMap();
        emit(
          'notify',
          'success',
          $t('quiz.bulkDeletedMsg', { count: deleted }),
        );
      }
      const failed = results.find((r) => r.status === 'rejected');
      if (failed && failed.status === 'rejected') {
        emit(
          'notify',
          'error',
          failed.reason instanceof Error
            ? failed.reason.message
            : String(failed.reason),
        );
      }
      onDone();
      return true;
    },
    cancelText: $t('common.cancel'),
    confirmText: $t('quiz.deleteQuiz'),
    content: $t('quiz.bulkDeleteConfirmDesc'),
    icon: 'warning',
    title: $t('quiz.bulkDeleteConfirmTitle', { count: picked.length }),
  }).catch(() => {});
}

const rowCallbacks = {
  onCustomSession: openCustomSession,
  onDelete: handleDelete,
  onEdit: (quiz: QuizSummaryRecord) => void handleEdit(quiz),
  onExport: (quiz: QuizSummaryRecord, format: 'csv' | 'json') =>
    void handleExport(quiz, format),
  onPlay: playQuiz,
  onPrint: (quiz: QuizSummaryRecord) => void handlePrint(quiz),
  onResults: viewResults,
  onShare: (quiz: QuizSummaryRecord) => void handleShare(quiz),
};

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
  facetCounts,
  gridOptions,
  hasCustomColumnOrder,
  infiniteScroll,
  isFiltered,
  loadedCount,
  loadingMore,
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
  silentRefresh,
  toggleColumn,
  toggleColumnFixed,
  toggleContextMenu,
  toggleFilter,
  toggleInfiniteScroll,
  toggleMaximize,
  toolbarColumns,
  totalRows,
} = useOperonVxeTable<QuizSummaryRecord>({
  autoFetch: false,
  bulkActions: ({ clearSelection: clearSel, selectedRows: picked }) => [
    {
      id: 'library-bulk',
      items: [
        {
          destructive: true,
          icon: Trash2,
          id: 'delete-selected',
          label: $t('quiz.deleteSelectedLabel', { count: picked.length }),
          onSelect: () => {
            void handleBulkDelete(picked, () => {
              void clearSel();
            });
          },
        },
      ],
    },
  ],
  columns: toggleColumns,
  createGridOptions: (ctx) => createLibraryGridOptions(ctx),
  defaultColumnVisibility: DEFAULT_LIBRARY_COLUMN_VISIBILITY,
  defaultPageSize: 20,
  fetchPage,
  filterFields,
  gridRef,
  resolveRowActions: ({ row }) =>
    createLibraryRowActionGroups(row, rowCallbacks),
  rowKey: 'id',
  storageKey: 'operon:quiz:library:table:vxe',
});

const displayedRows = computed(() => gridOptions.value.data ?? []);

function handleCellDblclick(
  params: VxeTableDefines.CellDblclickEventParams<QuizSummaryRecord>,
) {
  if (isInteractiveVxeCellTarget(params)) return;
  playQuiz(params.row, 'solo');
}

let isFetchingQuizzes = false;
let lastSyncedQuizzes: QuizSummaryRecord[] = store.quizzes;

async function refresh() {
  isFetchingQuizzes = true;
  void store.fetchBookmarkedIds();
  try {
    await store.fetchQuizzes();
    lastSyncedQuizzes = store.quizzes;
    refreshInProgressMap();
    await silentRefresh();
  } catch {
    // Store error renders inline.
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
    void silentRefresh();
  },
);

onMounted(() => {
  void refresh();
});
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
    <Alert v-if="store.error" variant="destructive" aria-live="polite">
      <XCircle />
      <AlertDescription class="break-words">{{ store.error }}</AlertDescription>
    </Alert>

    <!-- Desktop / iPad (>= 1024px): unified OperonVxeGrid matching Browser page -->
    <OperonVxeGrid
      v-if="isDesktopOrTablet"
      ref="gridRef"
      class="min-h-0 flex-1"
      :initial-loading="initialLoading"
      :maximized="maximized"
      :options="gridOptions"
      @cell-dblclick="handleCellDblclick"
      @checkbox-change="onCheckboxChange"
      @scroll-boundary="onScrollBoundary"
      @sort-change="onSortChange"
    >
      <template #toolbar>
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
          :on-toggle-context-menu="toggleContextMenu"
          :on-toggle-infinite-scroll="toggleInfiniteScroll"
          :on-toggle-maximize="toggleMaximize"
          :search-placeholder="$t('quiz.searchPlaceholder')"
          :search-value="searchQuery"
          :selected-count="selectedRows.length"
          :selected-filters="selectedFilters"
          :selected-label="
            $t('common.table.selectedCount', { count: selectedRows.length })
          "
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
              class="h-8 gap-1.5 text-xs tabular-nums"
              data-testid="quiz-due-today-btn"
              @click="playDueToday"
            >
              <Clock class="size-3.5 text-amber-500" />
              <span>{{
                $t('quiz.dueTodayBtn', { count: store.dueTotal })
              }}</span>
            </Button>
            <Button
              v-if="store.bookmarkedCount > 0"
              type="button"
              variant="outline"
              size="sm"
              class="h-8 gap-1.5 text-xs tabular-nums"
              data-testid="quiz-bookmarked-btn"
              @click="playBookmarked"
            >
              <Bookmark class="size-3.5 text-primary" />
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
            class="size-7 shrink-0 rounded-md object-contain"
          />
          <div class="flex min-w-0 flex-1 flex-col gap-0.5">
            <div class="flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                :title="quiz.title"
                class="cursor-pointer truncate text-left text-sm font-semibold hover:underline"
                @click.stop="resumeQuiz(quiz)"
              >
                {{ quiz.title }}
              </button>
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
        <button
          type="button"
          class="inline-flex max-w-full cursor-pointer items-center"
          :aria-label="`${$t('quiz.colCategory')}: ${categoryLabel(quiz.category)}`"
          @click.stop="toggleFilter('category', quiz.category || 'general')"
        >
          <Badge variant="outline" class="max-w-full truncate font-normal">
            {{ categoryLabel(quiz.category) }}
          </Badge>
        </button>
      </template>

      <template #difficulty="{ row: quiz }">
        <button
          type="button"
          class="inline-flex max-w-full cursor-pointer items-center"
          :aria-label="`${$t('quiz.colDifficulty')}: ${difficultyLabel(quiz.difficulty)}`"
          @click.stop="toggleFilter('difficulty', quiz.difficulty || 'medium')"
        >
          <Badge
            :variant="difficultyVariant(quiz.difficulty)"
            class="font-normal"
          >
            {{ difficultyLabel(quiz.difficulty) }}
          </Badge>
        </button>
      </template>

      <template #questionCount="{ row: quiz }">
        <span class="tabular-nums">{{ quiz.questionCount }}</span>
      </template>

      <template #mistakesCount="{ row: quiz }">
        <button
          v-if="quiz.mistakesCount > 0"
          type="button"
          class="cursor-pointer font-medium text-destructive tabular-nums hover:underline"
          :aria-label="`${$t('quiz.statusDueReview')}: ${quiz.mistakesCount}`"
          @click.stop="toggleFilter('status', 'due_review')"
        >
          {{ quiz.mistakesCount }}
        </button>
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
          <button
            v-for="tag in (quiz.tags ?? []).slice(0, 2)"
            :key="tag"
            type="button"
            class="inline-flex max-w-[96px] cursor-pointer items-center"
            :aria-label="`${$t('quiz.colTags')}: ${tagLabel(tag)}`"
            @click.stop="toggleFilter('tags', tag.trim().toLowerCase())"
          >
            <Badge
              variant="secondary"
              class="max-w-full truncate px-1.5 py-0 text-[11px] font-normal"
            >
              #{{ tagLabel(tag) }}
            </Badge>
          </button>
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
            () => createLibraryRowActionGroups(quiz, rowCallbacks)
          "
          :trigger-label="$t('common.actions')"
          trigger-size="icon-sm"
        >
          <template #leading>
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

      <template #empty>
        <EmptyState
          class="min-h-[220px]"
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

    <!-- Mobile & iPad portrait (< 1024px): 1-col / 2-col Card grid sharing the same toolbar/filter state -->
    <div v-else class="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
      <div class="shrink-0">
        <OperonVxeToolbar
          :columns="[]"
          :facet-counts="facetCounts"
          :filter-fields="filterFields"
          :loading="store.loading && !initialLoading"
          :search-placeholder="$t('quiz.searchPlaceholder')"
          :search-value="searchQuery"
          :selected-filters="selectedFilters"
          :show-density="false"
          @clear-all-filters="clearAllFilters"
          @clear-filter-field="clearFilterField"
          @toggle-filter="toggleFilter"
          @update:search-value="setSearchQuery"
        >
          <template #filters-extra>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              class="text-muted-foreground hover:text-foreground"
              :aria-label="$t('quiz.backupBtn')"
              :title="$t('quiz.backupBtn')"
              @click="backupOpen = true"
            >
              <Archive />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              class="text-muted-foreground hover:text-foreground"
              :aria-label="$t('quiz.refresh')"
              :title="$t('quiz.refresh')"
              :disabled="store.loading"
              @click="refresh"
            >
              <RefreshCw :class="store.loading && 'animate-spin'" />
            </Button>
          </template>
        </OperonVxeToolbar>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto pb-1">
        <div
          v-if="
            streak.streakDays > 0 ||
            streak.todayQuestions > 0 ||
            store.dueTotal > 0 ||
            store.bookmarkedCount > 0
          "
          class="mb-2 flex flex-wrap items-center gap-2"
        >
          <Badge
            v-if="streak.streakDays > 0 || streak.todayQuestions > 0"
            variant="secondary"
            class="gap-1.5 font-normal tabular-nums"
            data-testid="quiz-streak-badge"
          >
            <Flame class="size-3.5 text-amber-500" />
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
            class="h-8 gap-1.5 text-xs tabular-nums"
            @click="playDueToday"
          >
            <Clock class="size-3.5 text-amber-500" />
            <span>{{ $t('quiz.dueTodayBtn', { count: store.dueTotal }) }}</span>
          </Button>
          <Button
            v-if="store.bookmarkedCount > 0"
            type="button"
            variant="outline"
            size="sm"
            class="h-8 gap-1.5 text-xs tabular-nums"
            @click="playBookmarked"
          >
            <Bookmark class="size-3.5 text-primary" />
            <span>
              {{ $t('quiz.bookmarkedBtn', { count: store.bookmarkedCount }) }}
            </span>
          </Button>
        </div>

        <div
          v-if="initialLoading && displayedRows.length === 0"
          class="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          <Card v-for="i in 3" :key="i" class="gap-3 py-4">
            <CardHeader class="gap-2 px-4">
              <Skeleton class="h-5 w-28" />
              <Skeleton class="h-5 w-4/5" />
            </CardHeader>
            <CardContent class="px-4">
              <Skeleton class="h-9 w-full" />
            </CardContent>
          </Card>
        </div>

        <div
          v-else-if="displayedRows.length === 0"
          class="flex h-full min-h-[240px] items-center justify-center rounded-xl border border-border/70 bg-card p-5"
        >
          <EmptyState
            :description="
              isFiltered ? $t('quiz.hubFilterEmptyDesc') : $t('quiz.emptyDesc')
            "
            :title="
              isFiltered
                ? $t('quiz.hubFilterEmptyTitle')
                : $t('quiz.emptyTitle')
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
            <div
              v-else
              class="flex flex-wrap items-center justify-center gap-2"
            >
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
        </div>

        <div v-else class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Card
            v-for="quiz in displayedRows"
            :key="quiz.id"
            class="flex min-w-0 flex-col justify-between gap-3 overflow-hidden py-3.5"
          >
            <CardHeader class="min-w-0 gap-1.5 px-4">
              <div class="flex min-w-0 items-start gap-3">
                <img
                  v-if="logoMap.get(quiz.id)"
                  :src="logoMap.get(quiz.id) ?? undefined"
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  class="mt-0.5 size-9 shrink-0 rounded-lg object-contain"
                />
                <div class="flex min-w-0 flex-1 flex-col gap-1">
                  <CardTitle class="break-words text-base leading-snug">
                    {{ quiz.title }}
                  </CardTitle>
                  <div
                    class="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground"
                  >
                    <button
                      type="button"
                      class="max-w-full cursor-pointer truncate transition-colors hover:text-foreground hover:underline"
                      :aria-label="`${$t('quiz.colCategory')}: ${categoryLabel(quiz.category)}`"
                      @click="
                        toggleFilter('category', quiz.category || 'general')
                      "
                    >
                      {{ categoryLabel(quiz.category) }}
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      class="cursor-pointer transition-colors hover:text-foreground hover:underline"
                      :aria-label="`${$t('quiz.colDifficulty')}: ${difficultyLabel(quiz.difficulty)}`"
                      @click="
                        toggleFilter('difficulty', quiz.difficulty || 'medium')
                      "
                    >
                      {{ difficultyLabel(quiz.difficulty) }}
                    </button>
                    <Badge
                      v-if="inProgressMap[quiz.id]"
                      variant="secondary"
                      class="px-1.5 py-0 text-[10px] font-medium tabular-nums"
                    >
                      {{
                        $t('quiz.inProgressBadge', {
                          current:
                            (inProgressMap[quiz.id]?.currentIndex ?? 0) + 1,
                          total:
                            inProgressMap[quiz.id]?.total ?? quiz.questionCount,
                        })
                      }}
                    </Badge>
                  </div>
                </div>
              </div>
              <CardDescription
                v-if="quiz.description"
                class="line-clamp-2 break-words pt-0.5 text-xs"
              >
                {{ quiz.description }}
              </CardDescription>
            </CardHeader>

            <CardContent class="flex min-w-0 flex-col gap-2.5 px-4">
              <div
                class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums"
              >
                <span>
                  {{ $t('quiz.colQuestions') }}:
                  <strong class="font-medium text-foreground">{{
                    quiz.questionCount
                  }}</strong>
                </span>
                <span v-if="quiz.mistakesCount > 0" class="text-destructive">
                  {{ $t('quiz.colMistakes') }}:
                  <strong class="font-medium">{{ quiz.mistakesCount }}</strong>
                </span>
                <span
                  v-if="
                    quiz.lastScorePct !== null &&
                    quiz.lastScorePct !== undefined
                  "
                >
                  {{ $t('quiz.colLastScore') }}:
                  <strong class="font-medium text-foreground"
                    >{{ quiz.lastScorePct }}%</strong
                  >
                </span>
              </div>

              <div
                v-if="(countOptionsMap.get(quiz.id)?.length ?? 0) > 0"
                class="flex flex-wrap items-center gap-1.5"
              >
                <Button
                  v-for="opt in countOptionsMap.get(quiz.id)"
                  :key="opt"
                  type="button"
                  size="sm"
                  :variant="
                    getSelectedCount(quiz) === opt ? 'default' : 'outline'
                  "
                  class="min-h-9 touch-manipulation px-2.5 text-xs"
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

            <CardFooter class="flex min-w-0 items-center gap-2 px-4">
              <Button
                size="sm"
                class="min-h-11 min-w-0 flex-1 touch-manipulation"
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
                v-if="quiz.mistakesCount > 0"
                size="sm"
                variant="outline"
                class="min-h-11 shrink-0 touch-manipulation"
                @click="playQuiz(quiz, 'review_mistakes')"
              >
                <RotateCcw data-icon="inline-start" />
                <span>{{ $t('quiz.reviewMistakes') }}</span>
              </Button>
              <TableRowActions
                :resolve-groups="
                  () => createLibraryRowActionGroups(quiz, rowCallbacks)
                "
                trigger-class="size-11 shrink-0 touch-manipulation"
                trigger-size="icon"
                trigger-variant="outline"
              />
            </CardFooter>
          </Card>
        </div>
      </div>

      <div
        class="flex shrink-0 flex-col gap-2 rounded-lg border border-border/70 bg-card px-3 py-2"
      >
        <LibraryTableMetrics
          :initial-loading="initialLoading"
          :loaded="loadedCount"
          :loading="loadingMore"
          :quizzes="store.quizzes"
          :selected-filters="selectedFilters"
          :total="totalRows"
          @apply-preset="applyFacetPreset"
        />
        <OperonVxePagination
          v-if="totalRows > pageSize"
          :current-page="currentPage"
          :page-size="pageSize"
          :page-sizes="[10, 20, 30, 50]"
          :total="totalRows"
          @update:current-page="setCurrentPage"
          @update:page-size="setPageSize"
        />
      </div>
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
  </div>
</template>
