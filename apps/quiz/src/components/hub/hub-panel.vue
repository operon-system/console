<script lang="ts" setup>
import type { OperonVxeGridExpose, VxeTableDefines } from '@operon/common-ui';

import type { HubDownloadPeriod, HubPackSummary } from '../../quiz-repo';
import type { QuizToastOptions } from '../../types/toast';

import { computed, ref, toRef, watch } from 'vue';

import {
  createClientVxeFetcher,
  EmptyState,
  isInteractiveVxeCellTarget,
  OperonVxeCard,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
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
  Popover,
  PopoverContent,
  PopoverTrigger,
  Separator,
  Spinner,
} from '@operon-core/shadcn-ui';

import {
  Check,
  ChevronDown,
  CloudDownload,
  Download,
  Eye,
  GraduationCap,
  Play,
  QrCode,
  RefreshCw,
  Trophy,
  X,
} from '@lucide/vue';

import { useHubCatalog } from '../../composables/useHubCatalog';
import { useQuizTableUrlSync } from '../../composables/useQuizTableUrlSync';
import { $t } from '../../locales';
import { HUB_URL_FILTER_SCHEMA } from '../../utils/table-url-sync';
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
  createHubFacetExtractors,
  createHubFilterFields,
  createHubGridOptions,
  createHubRowActionGroups,
  createHubSortExtractors,
  createHubToggleColumns,
  DEFAULT_HUB_COLUMN_VISIBILITY,
  DOWNLOAD_PERIODS,
  downloadPeriodLabel,
  formatDownloadCount,
  getPackDownloads,
  matchesHubQueryTokens,
} from './columns';
import HubTableMetrics from './hub-table-metrics.vue';
import HubPackPreviewDialog from './HubPackPreviewDialog.vue';

defineOptions({ name: 'QuizHubPanel' });

const props = withDefaults(
  defineProps<{
    active?: boolean;
  }>(),
  {
    active: true,
  },
);

const emit = defineEmits<{
  browseLibrary: [];
  notify: [
    severity: 'error' | 'info' | 'success',
    title: string,
    options?: QuizToastOptions,
  ];
  queryChange: [query: Record<string, string>];
}>();

const gridRef = ref<null | OperonVxeGridExpose<HubPackSummary>>(null);
const downloadPeriod = ref<HubDownloadPeriod>('week');
const rankOpen = ref(false);

let triggerSilentRefresh: () => Promise<void> = async () => {};

const {
  actionLabel,
  configured,
  error,
  handleRefresh,
  initialLoading,
  install,
  installAndPlay,
  installed,
  installMany,
  isInstalling,
  isStarting,
  loading,
  openPreview,
  openShareDialog,
  packs,
  packState,
  previewDetail,
  previewError,
  previewLoading,
  previewOpen,
  previewSummary,
  shareOpen,
  shareTarget,
} = useHubCatalog({
  onBrowseLibrary: () => emit('browseLibrary'),
  onDataUpdated: () => triggerSilentRefresh(),
  onNotify: (severity, title, opts) => emit('notify', severity, title, opts),
});

const kernelNotifications = useKernelNotifications();
watch(error, (message) => {
  if (!message) return;
  void kernelNotifications?.push?.({
    body: message,
    channels: ['in-app', 'toast'],
    id: 'quiz-hub-error',
    severity: 'error',
    title: $t('quiz.hubErrorTitle'),
  });
});

const logoMap = computed(() => {
  const map = new Map<string, null | string>();
  for (const pack of packs.value) {
    map.set(pack.id, resolvePackLogo(pack));
  }
  return map;
});

const topRankMap = computed(() => {
  const period = downloadPeriod.value;
  const ranked = packs.value
    .map((pack) => ({
      count: getPackDownloads(pack, period),
      id: pack.id,
      title: pack.title,
    }))
    .filter((entry) => entry.count > 0)
    .toSorted((a, b) => b.count - a.count || a.title.localeCompare(b.title))
    .slice(0, 3);
  const map = new Map<string, number>();
  for (const [idx, entry] of ranked.entries()) {
    map.set(entry.id, idx + 1);
  }
  return map;
});

function downloadsTooltip(pack: HubPackSummary): string {
  const d = pack.downloads;
  return $t('quiz.hubDownloadsBreakdown', {
    day: d?.day ?? 0,
    month: d?.month ?? 0,
    total: d?.total ?? 0,
    week: d?.week ?? 0,
    year: d?.year ?? 0,
  });
}

const filterFields = computed(() => createHubFilterFields(packs.value));
const toggleColumns = computed(() => createHubToggleColumns());

const fetchPage = createClientVxeFetcher<HubPackSummary>({
  facetExtractors: createHubFacetExtractors(() => installed.value),
  getCacheVersion: () => `${preferences.app.locale}:${downloadPeriod.value}`,
  getSource: () => packs.value,
  matchesTokens: matchesHubQueryTokens,
  normalizeKeyword: normalizeSearchText,
  sortExtractors: createHubSortExtractors(
    () => installed.value,
    () => downloadPeriod.value,
  ),
});

const rowActionCallbacks = {
  onInstall: (row: HubPackSummary) => void install(row),
  onPlay: (row: HubPackSummary) => void installAndPlay(row),
  onPreview: (row: HubPackSummary) => void openPreview(row),
  onShare: openShareDialog,
};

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
} = useOperonVxeTable<HubPackSummary>({
  autoFetch: false,
  bulkActions: ({ clearSelection: clearSel, selectedRows: picked }) => {
    const downloadable = picked.filter((p) => packState(p) !== 'installed');
    if (downloadable.length === 0) return [];
    return [
      {
        id: 'hub-bulk',
        items: [
          {
            icon: CloudDownload,
            id: 'bulk-download',
            label: $t('quiz.bulkDownloadLabel', { count: downloadable.length }),
            onSelect: () => {
              void installMany(downloadable).then(() => clearSel());
            },
          },
        ],
      },
    ];
  },
  columns: toggleColumns,
  createGridOptions: (ctx) => createHubGridOptions(ctx),
  defaultColumnVisibility: DEFAULT_HUB_COLUMN_VISIBILITY,
  defaultPageSize: 50,
  fetchPage,
  filterFields,
  gridRef,
  resolveRowActions: ({ row }) =>
    createHubRowActionGroups(
      row,
      packState(row),
      isInstalling(row.id),
      Boolean(installed.value[row.id]),
      actionLabel(row),
      rowActionCallbacks,
    ),
  rowKey: 'id',
  storageKey: 'operon:quiz:hub:table:vxe',
});

triggerSilentRefresh = silentRefresh;

useQuizTableUrlSync({
  active: toRef(props, 'active'),
  downloadPeriod,
  matchRouteNames: ['QuizHub', 'QuizPack'],
  onQueryChange: (query) => emit('queryChange', query),
  routeName: 'QuizHub',
  schema: HUB_URL_FILTER_SCHEMA,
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

function selectDownloadPeriod(period: HubDownloadPeriod) {
  downloadPeriod.value = period;
  onSortChange({ field: 'downloads', order: 'desc' });
  rankOpen.value = false;
}

function resetRankSort() {
  onSortChange({ field: undefined, order: null });
  rankOpen.value = false;
}

function handleCellDblclick(
  params: VxeTableDefines.CellDblclickEventParams<HubPackSummary>,
) {
  if (isInteractiveVxeCellTarget(params)) return;
  void installAndPlay(params.row);
}
</script>

<template>
  <EmptyState
    v-if="!configured"
    :title="$t('quiz.hubUnavailable')"
    :description="$t('quiz.hubDesc')"
  />

  <template v-else>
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
            :loading="loading && !initialLoading"
            :maximized="maximized"
            :on-clear-selection="clearSelection"
            :on-refresh="handleRefresh"
            :on-sort-change="onSortChange"
            :on-toggle-context-menu="toggleContextMenu"
            :on-toggle-infinite-scroll="toggleInfiniteScroll"
            :on-toggle-maximize="toggleMaximize"
            :on-update-view-mode="setViewMode"
            :search-placeholder="$t('quiz.hubSearchPlaceholder')"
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
              <Popover v-model:open="rankOpen">
                <PopoverTrigger as-child>
                  <Button
                    variant="outline"
                    size="sm"
                    class="h-8 shrink-0 gap-1.5 px-2.5 text-xs whitespace-nowrap"
                    :class="
                      sortField === 'downloads'
                        ? 'border-primary/40 bg-primary/5 font-medium text-foreground'
                        : 'font-normal text-muted-foreground hover:text-foreground'
                    "
                    data-testid="hub-rank-trigger"
                    :aria-label="$t('quiz.hubRankLabel')"
                  >
                    <Trophy data-icon="inline-start" />
                    <span>{{
                      sortField === 'downloads'
                        ? downloadPeriodLabel(downloadPeriod)
                        : $t('quiz.hubRankLabel')
                    }}</span>
                    <ChevronDown data-icon="inline-end" class="opacity-60" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  class="w-48 p-1.5"
                  data-testid="hub-rank-strip"
                >
                  <div
                    class="flex items-center justify-between px-2 py-1 text-xs font-medium text-muted-foreground"
                  >
                    <span>{{ $t('quiz.hubRankLabel') }}</span>
                    <Button
                      v-if="sortField === 'downloads'"
                      type="button"
                      variant="ghost"
                      size="sm"
                      class="h-auto px-1.5 py-0.5 text-[11px] font-normal text-muted-foreground hover:text-foreground"
                      @click="resetRankSort"
                    >
                      {{ $t('common.table.sortDefault') }}
                    </Button>
                  </div>
                  <Separator class="my-1" />
                  <div class="flex flex-col gap-0.5">
                    <Button
                      v-for="period in DOWNLOAD_PERIODS"
                      :key="period"
                      type="button"
                      variant="ghost"
                      size="sm"
                      class="h-8 w-full justify-between px-2 text-xs font-normal"
                      :class="
                        sortField === 'downloads' &&
                        downloadPeriod === period &&
                        'bg-accent font-medium text-foreground'
                      "
                      :aria-pressed="
                        sortField === 'downloads' && downloadPeriod === period
                      "
                      :data-testid="`hub-rank-${period}`"
                      @click="selectDownloadPeriod(period)"
                    >
                      <span>{{ downloadPeriodLabel(period) }}</span>
                      <Check
                        v-if="
                          sortField === 'downloads' && downloadPeriod === period
                        "
                        class="text-primary"
                      />
                    </Button>
                  </div>
                </PopoverContent>
              </Popover>
            </template>
          </OperonVxeToolbar>
        </template>

        <template #title="{ row }">
          <div class="flex min-w-0 items-center gap-2.5 py-0.5">
            <Badge
              v-if="sortField === 'downloads' && topRankMap.has(row.id)"
              variant="secondary"
              class="shrink-0 px-1.5 py-0 font-mono text-[10px] font-semibold tabular-nums"
              :data-testid="`hub-rank-badge-${topRankMap.get(row.id)}`"
            >
              #{{ topRankMap.get(row.id) }}
            </Badge>
            <img
              v-if="logoMap.get(row.id)"
              :src="logoMap.get(row.id) ?? undefined"
              alt=""
              aria-hidden="true"
              loading="lazy"
              referrerpolicy="no-referrer"
              class="size-7 shrink-0 rounded-md object-contain"
              @error="
                ($event.target as HTMLImageElement).style.display = 'none'
              "
            />
            <div class="flex min-w-0 flex-1 flex-col gap-0.5">
              <div class="flex min-w-0 items-center gap-1.5">
                <span :title="row.title" class="truncate text-sm font-semibold">
                  {{ row.title }}
                </span>
                <Badge
                  v-for="tag in extractContextualTags(row.tags)"
                  :key="tag"
                  as="button"
                  type="button"
                  variant="secondary"
                  class="shrink-0 cursor-pointer px-1.5 py-0 text-[10px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  @click.stop="toggleFilter('tags', tag)"
                >
                  {{ tagLabel(tag) }}
                </Badge>
              </div>
              <span
                v-if="row.description"
                :title="row.description"
                class="truncate text-xs text-muted-foreground"
              >
                {{ row.description }}
              </span>
            </div>
          </div>
        </template>

        <template #category="{ row }">
          <Badge
            as="button"
            type="button"
            variant="outline"
            class="max-w-full cursor-pointer truncate font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            @click.stop="toggleFilter('category', row.category || 'general')"
          >
            {{ categoryLabel(row.category) }}
          </Badge>
        </template>

        <template #difficulty="{ row }">
          <Badge
            as="button"
            type="button"
            :variant="difficultyVariant(row.difficulty)"
            class="cursor-pointer font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            @click.stop="toggleFilter('difficulty', row.difficulty || 'medium')"
          >
            {{ difficultyLabel(row.difficulty) }}
          </Badge>
        </template>

        <template #questionCount="{ row }">
          <span class="tabular-nums">{{ row.questionCount }}</span>
        </template>

        <template #downloads="{ row }">
          <span
            class="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums"
            :title="downloadsTooltip(row)"
          >
            <Download class="size-3 shrink-0" />
            <span>{{
              formatDownloadCount(getPackDownloads(row, downloadPeriod))
            }}</span>
          </span>
        </template>

        <template #state="{ row }">
          <Badge
            v-if="packState(row) === 'update'"
            variant="default"
            class="text-[11px] font-normal"
          >
            {{ $t('quiz.statusUpdateAvailable') }}
          </Badge>
          <Badge
            v-else-if="packState(row) === 'installed'"
            variant="secondary"
            class="text-[11px] font-normal"
          >
            {{ $t('quiz.hubInstalled') }}
          </Badge>
          <span v-else class="text-xs text-muted-foreground tabular-nums">
            {{ $t('quiz.hubVersion', { version: row.version }) }}
          </span>
        </template>

        <template #tags="{ row }">
          <div
            v-if="row.tags.length > 0"
            class="flex flex-wrap items-center gap-1 overflow-hidden"
          >
            <Badge
              v-for="tag in row.tags.slice(0, 2)"
              :key="tag"
              as="button"
              type="button"
              variant="outline"
              class="max-w-[96px] cursor-pointer truncate px-1.5 py-0 text-[11px] font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              @click.stop="toggleFilter('tags', tag.trim().toLowerCase())"
            >
              #{{ tagLabel(tag) }}
            </Badge>
            <Badge
              v-if="row.tags.length > 2"
              variant="outline"
              class="px-1 py-0 text-[10px] font-normal tabular-nums"
            >
              +{{ row.tags.length - 2 }}
            </Badge>
          </div>
          <span v-else class="text-muted-foreground">—</span>
        </template>

        <template #language="{ row }">
          <Badge variant="outline" class="font-mono text-[11px] uppercase">
            {{ row.language || 'vi' }}
          </Badge>
        </template>

        <template #version="{ row }">
          <span class="font-mono text-xs text-muted-foreground tabular-nums">
            v{{ row.version }}
          </span>
        </template>

        <template #updatedAt="{ row }">
          <span class="text-xs text-muted-foreground tabular-nums">
            {{ formatShortDate(row.updatedAt) }}
          </span>
        </template>

        <template #actions="{ row }">
          <div class="flex items-center justify-end gap-1">
            <Button
              size="icon-sm"
              variant="ghost"
              class="size-7 text-muted-foreground hover:text-foreground"
              :aria-label="$t('quiz.previewQuiz')"
              :title="$t('quiz.previewQuiz')"
              @click.stop="openPreview(row)"
            >
              <Eye class="size-3.5" />
            </Button>
            <Button
              v-if="packState(row) !== 'installed'"
              size="icon-sm"
              variant="outline"
              class="size-7"
              :aria-label="actionLabel(row)"
              :disabled="isInstalling(row.id)"
              :title="actionLabel(row)"
              :data-testid="
                packState(row) === 'update'
                  ? 'hub-row-update'
                  : 'hub-row-download'
              "
              @click.stop="install(row)"
            >
              <Spinner
                v-if="isInstalling(row.id) && !isStarting(row.id)"
                class="size-3.5"
              />
              <RefreshCw
                v-else-if="packState(row) === 'update'"
                class="size-3.5"
              />
              <CloudDownload v-else class="size-3.5" />
            </Button>
            <Button
              v-if="row.hasLearning"
              size="icon-sm"
              variant="outline"
              class="size-7"
              :aria-label="$t('quiz.tabLearn')"
              :disabled="isInstalling(row.id)"
              :title="$t('quiz.tabLearn')"
              data-testid="hub-row-learn"
              @click.stop="installAndPlay(row, 'QuizLearn')"
            >
              <GraduationCap class="size-3.5" />
            </Button>
            <Button
              size="sm"
              variant="default"
              class="h-7 px-2.5 text-xs"
              :disabled="isInstalling(row.id)"
              data-testid="hub-row-play"
              @click.stop="installAndPlay(row)"
            >
              <Spinner v-if="isStarting(row.id)" data-icon="inline-start" />
              <Play v-else data-icon="inline-start" />
              <span>{{ $t('quiz.playSolo') }}</span>
            </Button>
          </div>
        </template>

        <template #card-item="{ row, selected, toggleSelect }">
          <OperonVxeCard
            :on-toggle-select="toggleSelect"
            :select-label="row.title"
            :selected="selected"
          >
            <template #header>
              <div class="flex min-w-0 items-start gap-3">
                <img
                  v-if="logoMap.get(row.id)"
                  :src="logoMap.get(row.id) ?? undefined"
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
                  <div class="flex min-w-0 items-center gap-1.5">
                    <Badge
                      v-if="sortField === 'downloads' && topRankMap.has(row.id)"
                      variant="secondary"
                      class="shrink-0 px-1.5 py-0 font-mono text-[10px] font-semibold tabular-nums"
                    >
                      #{{ topRankMap.get(row.id) }}
                    </Badge>
                    <CardTitle
                      class="min-w-0 break-words text-sm leading-snug font-semibold sm:text-base"
                    >
                      {{ row.title }}
                    </CardTitle>
                  </div>
                  <CardDescription
                    v-if="row.description"
                    class="line-clamp-2 break-words text-xs"
                  >
                    {{ row.description }}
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
                  @click.stop="
                    toggleFilter('category', row.category || 'general')
                  "
                >
                  {{ categoryLabel(row.category) }}
                </Badge>
                <Badge
                  v-for="tag in extractContextualTags(row.tags)"
                  :key="tag"
                  as="button"
                  type="button"
                  variant="secondary"
                  class="cursor-pointer font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  @click.stop="toggleFilter('tags', tag)"
                >
                  {{ tagLabel(tag) }}
                </Badge>
                <Badge
                  as="button"
                  type="button"
                  :variant="difficultyVariant(row.difficulty)"
                  class="cursor-pointer font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  @click.stop="
                    toggleFilter('difficulty', row.difficulty || 'medium')
                  "
                >
                  {{ difficultyLabel(row.difficulty) }}
                </Badge>
                <Badge
                  v-if="row.hasLearning"
                  variant="secondary"
                  class="gap-1 font-normal"
                >
                  <GraduationCap class="size-3" aria-hidden="true" />
                  <span>{{ $t('quiz.filterHasLessons') }}</span>
                </Badge>
              </div>
              <div
                class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums"
              >
                <span>
                  {{ $t('quiz.hubQuestions', { count: row.questionCount }) }}
                </span>
                <span
                  v-if="getPackDownloads(row, downloadPeriod) > 0"
                  class="inline-flex items-center gap-1"
                  :title="downloadsTooltip(row)"
                >
                  <Download class="size-3" aria-hidden="true" />
                  <span>{{
                    formatDownloadCount(getPackDownloads(row, downloadPeriod))
                  }}</span>
                </span>
                <span class="font-mono text-[11px]">v{{ row.version }}</span>
                <span
                  v-if="packState(row) === 'installed'"
                  class="text-muted-foreground/80"
                >
                  · {{ $t('quiz.hubInstalled') }}
                </span>
              </div>
            </template>

            <template #footer>
              <div class="flex shrink-0 items-center gap-1.5">
                <Button
                  size="icon"
                  variant="outline"
                  class="size-8 shrink-0 touch-manipulation"
                  :aria-label="$t('quiz.previewQuiz')"
                  :title="$t('quiz.previewQuiz')"
                  @click="openPreview(row)"
                >
                  <Eye class="size-4" />
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  class="size-8 shrink-0 touch-manipulation"
                  :aria-label="$t('quiz.shareQrBtn')"
                  :title="$t('quiz.shareQrBtn')"
                  data-testid="hub-card-share-qr"
                  @click="openShareDialog(row)"
                >
                  <QrCode class="size-4" />
                </Button>
                <Button
                  v-if="packState(row) !== 'installed'"
                  size="icon"
                  variant="outline"
                  class="size-8 shrink-0 touch-manipulation"
                  :aria-label="actionLabel(row)"
                  :disabled="isInstalling(row.id)"
                  :title="actionLabel(row)"
                  :data-testid="
                    packState(row) === 'update'
                      ? 'hub-card-update'
                      : 'hub-card-download'
                  "
                  @click="install(row)"
                >
                  <Spinner
                    v-if="isInstalling(row.id) && !isStarting(row.id)"
                    class="size-4"
                  />
                  <RefreshCw
                    v-else-if="packState(row) === 'update'"
                    class="size-4"
                  />
                  <CloudDownload v-else class="size-4" />
                </Button>
                <Button
                  v-else
                  size="icon"
                  variant="outline"
                  disabled
                  class="size-8 shrink-0 cursor-default border-success/40 text-success disabled:opacity-100"
                  :aria-label="$t('quiz.hubInstalled')"
                  :title="$t('quiz.hubInstalled')"
                  data-testid="hub-card-installed"
                >
                  <Check class="size-4" />
                </Button>
              </div>
              <div class="ml-auto flex shrink-0 items-center gap-1.5">
                <Button
                  v-if="row.hasLearning"
                  size="sm"
                  variant="outline"
                  class="h-8 shrink-0 touch-manipulation px-2.5 text-xs"
                  :disabled="isInstalling(row.id)"
                  data-testid="hub-card-learn"
                  @click="installAndPlay(row, 'QuizLearn')"
                >
                  <GraduationCap data-icon="inline-start" />
                  <span>{{ $t('quiz.tabLearn') }}</span>
                </Button>
                <Button
                  size="sm"
                  variant="default"
                  class="h-8 min-w-[92px] shrink-0 touch-manipulation px-3 text-xs"
                  :disabled="isInstalling(row.id)"
                  data-testid="hub-card-play"
                  @click="installAndPlay(row)"
                >
                  <Spinner v-if="isStarting(row.id)" data-icon="inline-start" />
                  <Play v-else data-icon="inline-start" />
                  <span>{{ $t('quiz.playSolo') }}</span>
                </Button>
              </div>
            </template>
          </OperonVxeCard>
        </template>

        <template #empty>
          <EmptyState
            :description="
              isFiltered ? $t('quiz.hubFilterEmptyDesc') : undefined
            "
            :title="
              isFiltered ? $t('quiz.hubFilterEmptyTitle') : $t('quiz.hubEmpty')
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
            <Button
              v-else-if="error"
              size="sm"
              variant="outline"
              @click="handleRefresh"
            >
              <RefreshCw data-icon="inline-start" />
              <span>{{ $t('common.refresh') }}</span>
            </Button>
          </EmptyState>
        </template>

        <template #footer>
          <HubTableMetrics
            :download-period="downloadPeriod"
            :initial-loading="initialLoading"
            :installed-map="installed"
            :loaded="loadedCount"
            :loading="loadingMore"
            :packs="packs"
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

    <HubPackPreviewDialog
      v-model:open="previewOpen"
      :action-label="previewSummary ? actionLabel(previewSummary) : ''"
      :detail="previewDetail"
      :error="previewError"
      :installed-version="
        previewSummary ? installed[previewSummary.id]?.version : undefined
      "
      :installing="previewSummary ? isInstalling(previewSummary.id) : false"
      :is-installed="
        previewSummary ? Boolean(installed[previewSummary.id]) : false
      "
      :loading="previewLoading"
      :logo="previewSummary ? (logoMap.get(previewSummary.id) ?? null) : null"
      :pack-state="previewSummary ? packState(previewSummary) : 'available'"
      :starting="previewSummary ? isStarting(previewSummary.id) : false"
      :summary="previewSummary"
      @install="
        (summary) => {
          void install(summary).then((ok) => {
            if (ok) previewOpen = false;
          });
        }
      "
      @play="
        (summary) => {
          void installAndPlay(summary).then((ok) => {
            if (ok) previewOpen = false;
          });
        }
      "
      @share="openShareDialog"
    />

    <QuizShareDialog
      v-model:open="shareOpen"
      :title="shareTarget.title"
      :url="shareTarget.url"
    />
  </template>
</template>
