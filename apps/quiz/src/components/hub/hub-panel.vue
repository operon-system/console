<script lang="ts" setup>
import type {
  OperonVxeGridExpose,
  TableRowActionGroup,
  VxeTableDefines,
} from '@operon/common-ui';

import type { PackRow } from '../../db';
import type { HubPackInput, HubPackSummary } from '../../quiz-repo';

import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import {
  createClientVxeFetcher,
  EmptyState,
  isInteractiveVxeCellTarget,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  useOperonVxeTable,
} from '@operon/common-ui';

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Skeleton,
  Spinner,
} from '@operon-core/shadcn-ui';

import {
  CloudDownload,
  Eye,
  GraduationCap,
  Play,
  QrCode,
  RefreshCw,
  X,
  XCircle,
} from '@lucide/vue';

import {
  fetchHubCatalog,
  fetchHubPack,
  isHubConfigured,
} from '../../hub-client';
import { $t } from '../../locales';
import { useQuizStore } from '../../stores/quiz';
import { resetDocumentSeo, setDocumentSeo } from '../../utils/seo';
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
  createHubFacetExtractors,
  createHubFilterFields,
  createHubGridOptions,
  createHubSortExtractors,
  createHubToggleColumns,
  DEFAULT_HUB_COLUMN_VISIBILITY,
  matchesHubKeyword,
  resolveHubPackState,
} from './columns';
import HubTableMetrics from './hub-table-metrics.vue';

interface QuizToastOptions {
  action?: {
    label: string;
    onClick: () => void;
  };
  description?: string;
  duration?: number;
}

defineOptions({ name: 'QuizHubPanel' });

const emit = defineEmits<{
  browseLibrary: [];
  notify: [
    severity: 'error' | 'info' | 'success',
    title: string,
    options?: QuizToastOptions,
  ];
}>();

const route = useRoute();
const router = useRouter();
const store = useQuizStore();
const isDesktopOrTablet = useIsDesktopOrTablet();
const gridRef = ref<null | OperonVxeGridExpose<HubPackSummary>>(null);

const configured = isHubConfigured();
const initialLoading = ref(true);
const loading = ref(false);
const installingIds = ref<string[]>([]);
const error = ref<null | string>(null);
const packs = ref<HubPackSummary[]>([]);
const installed = ref<Record<string, PackRow>>({});
const previewOpen = ref(false);
const previewLoading = ref(false);
const previewError = ref<null | string>(null);
const previewSummary = ref<HubPackSummary | null>(null);
const previewDetail = ref<HubPackInput | null>(null);
const shareOpen = ref(false);
const shareTarget = ref<{ title: string; url: string }>({ title: '', url: '' });

function openShareDialog(item: HubPackSummary) {
  shareTarget.value = { title: item.title, url: packShareUrl(item) };
  shareOpen.value = true;
}

const previewQuestions = computed(() => {
  const list = previewDetail.value?.questions;
  if (!Array.isArray(list)) return [];
  return list.slice(0, 3) as { options?: string[]; question?: string }[];
});

function packShareUrl(item: HubPackSummary): string {
  const origin =
    globalThis.window === undefined
      ? 'https://quiz.tuquet.com'
      : window.location.origin;
  return `${origin}/pack/${encodeURIComponent(item.slug || item.id)}`;
}

async function openPreview(item: HubPackSummary) {
  previewSummary.value = item;
  previewDetail.value = null;
  previewError.value = null;
  previewOpen.value = true;
  previewLoading.value = true;
  setDocumentSeo({
    description: item.description,
    title: `${item.title} – Operon Quiz`,
    url: packShareUrl(item),
  });
  try {
    previewDetail.value = await fetchHubPack(item.id);
  } catch (error_) {
    previewError.value =
      error_ instanceof Error ? error_.message : $t('quiz.previewFailed');
  } finally {
    previewLoading.value = false;
  }
}

function isInstalling(id: string): boolean {
  return installingIds.value.includes(id);
}

function packState(item: HubPackSummary) {
  return resolveHubPackState(item, installed.value);
}

function actionLabel(item: HubPackSummary): string {
  const st = packState(item);
  if (st === 'available') return $t('quiz.hubInstall');
  if (st === 'update') return $t('quiz.hubUpdate');
  return $t('quiz.hubInstalled');
}

function playInstalled(item: HubPackSummary) {
  const row = installed.value[item.id];
  if (!row) return;
  void router.push({ name: 'QuizPlay', params: { id: row.quizId } });
}

const filterFields = computed(() => createHubFilterFields(packs.value));
const toggleColumns = computed(() => createHubToggleColumns());

const fetchPage = createClientVxeFetcher<HubPackSummary>({
  facetExtractors: createHubFacetExtractors(() => installed.value),
  getSource: () => packs.value,
  matchesKeyword: matchesHubKeyword,
  sortExtractors: createHubSortExtractors(() => installed.value),
});

async function install(
  item: HubPackSummary,
  options?: { silent?: boolean },
): Promise<boolean> {
  if (isInstalling(item.id)) return false;
  installingIds.value = [...installingIds.value, item.id];
  error.value = null;
  try {
    const pack = await fetchHubPack(item.id);
    const result = await store.installPack(pack);
    installed.value = {
      ...installed.value,
      [item.id]: {
        id: item.id,
        installedAt: new Date().toISOString(),
        quizId: result.quizId,
        version: result.version,
      },
    };
    if (!options?.silent) {
      emit(
        'notify',
        'success',
        $t('quiz.hubInstalledMsg', { title: item.title }),
        {
          action: {
            label: $t('quiz.startNow'),
            onClick: () => {
              void router.push({
                name: 'QuizPlay',
                params: { id: result.quizId },
              });
            },
          },
          description: $t('quiz.hubInstalledHint'),
          duration: 6000,
        },
      );
    }
    return true;
  } catch (error_) {
    error.value = error_ instanceof Error ? error_.message : String(error_);
    return false;
  } finally {
    installingIds.value = installingIds.value.filter((id) => id !== item.id);
  }
}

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
} = useOperonVxeTable<HubPackSummary>({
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
              void Promise.allSettled(
                downloadable.map((p) => install(p, { silent: true })),
              ).then((results) => {
                const count = results.filter(
                  (r) => r.status === 'fulfilled' && r.value,
                ).length;
                if (count > 0) {
                  emit(
                    'notify',
                    'success',
                    $t('quiz.bulkInstalledMsg', { count }),
                    {
                      action: {
                        label: $t('quiz.viewMyQuizzes'),
                        onClick: () => emit('browseLibrary'),
                      },
                      duration: 6000,
                    },
                  );
                }
                clearSel();
              });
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
  resolveRowActions: ({ row }) => {
    const st = packState(row);
    const items: TableRowActionGroup['items'] = [
      {
        icon: Eye,
        id: 'preview',
        label: $t('quiz.previewQuiz'),
        onSelect: () => {
          void openPreview(row);
        },
      },
      {
        icon: QrCode,
        id: 'share-qr',
        label: $t('quiz.shareQrBtn'),
        onSelect: () => {
          openShareDialog(row);
        },
      },
    ];
    if (st !== 'installed') {
      items.push({
        disabled: isInstalling(row.id),
        icon: CloudDownload,
        id: 'install',
        label: actionLabel(row),
        onSelect: () => void install(row),
      });
    }
    if (installed.value[row.id]) {
      items.push({
        icon: Play,
        id: 'play',
        label: $t('quiz.playSolo'),
        onSelect: () => playInstalled(row),
      });
    }
    return items.length > 0 ? [{ id: 'hub-row', items }] : [];
  },
  rowKey: 'id',
  storageKey: 'operon:quiz:hub:table:vxe',
});

const displayedRows = computed(() => gridOptions.value.data ?? []);

const mergedGridOptions = computed(() => ({
  ...gridOptions.value,
  loading: loading.value && !initialLoading.value,
}));

function handleCellDblclick(
  params: VxeTableDefines.CellDblclickEventParams<HubPackSummary>,
) {
  if (isInteractiveVxeCellTarget(params)) return;
  if (installed.value[params.row.id]) {
    playInstalled(params.row);
  }
}

async function load() {
  if (!configured) {
    initialLoading.value = false;
    return;
  }
  loading.value = true;
  error.value = null;
  try {
    const [catalog, installedRows] = await Promise.all([
      fetchHubCatalog(),
      store.loadInstalledPacks(),
    ]);
    packs.value = catalog;
    installed.value = Object.fromEntries(
      installedRows.map((row) => [row.id, row]),
    );
    await silentRefresh();
    let sharedKey = '';
    if (typeof route.params.slug === 'string') {
      sharedKey = route.params.slug.trim();
    } else if (typeof route.query.pack === 'string') {
      sharedKey = route.query.pack.trim();
    }
    if (sharedKey && !previewOpen.value) {
      const target = catalog.find(
        (p) => p.slug === sharedKey || p.id === sharedKey,
      );
      if (target) void openPreview(target);
    }
  } catch (error_) {
    error.value = error_ instanceof Error ? error_.message : String(error_);
  } finally {
    loading.value = false;
    initialLoading.value = false;
  }
}

watch(installed, () => {
  queueMicrotask(() => {
    void silentRefresh();
  });
});

watch(previewOpen, (open) => {
  if (!open) resetDocumentSeo();
});

onMounted(() => {
  void load();
});
</script>

<template>
  <EmptyState
    v-if="!configured"
    :title="$t('quiz.hubUnavailable')"
    :description="$t('quiz.hubDesc')"
  />

  <div v-else class="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
    <Alert v-if="error" variant="destructive" aria-live="polite">
      <XCircle />
      <AlertTitle>{{ $t('quiz.hubErrorTitle') }}</AlertTitle>
      <AlertDescription class="break-words">{{ error }}</AlertDescription>
    </Alert>

    <!-- Desktop / iPad (>= 640px): unified OperonVxeGrid matching Browser page -->
    <OperonVxeGrid
      v-if="isDesktopOrTablet"
      ref="gridRef"
      class="min-h-0 flex-1"
      :initial-loading="initialLoading"
      :maximized="maximized"
      :options="mergedGridOptions"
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
          :loading="loading && !initialLoading"
          :maximized="maximized"
          :on-clear-selection="clearSelection"
          :on-refresh="load"
          :on-toggle-context-menu="toggleContextMenu"
          :on-toggle-infinite-scroll="toggleInfiniteScroll"
          :on-toggle-maximize="toggleMaximize"
          :search-placeholder="$t('quiz.hubSearchPlaceholder')"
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
        />
      </template>

      <template #title="{ row }">
        <div class="flex min-w-0 items-center gap-2.5 py-0.5">
          <img
            v-if="resolvePackLogo(row)"
            :src="resolvePackLogo(row) || undefined"
            alt=""
            aria-hidden="true"
            loading="lazy"
            class="size-7 shrink-0 rounded-md object-contain"
          />
          <div class="flex min-w-0 flex-1 flex-col gap-0.5">
            <span :title="row.title" class="truncate text-sm font-semibold">
              {{ row.title }}
            </span>
            <div class="flex min-w-0 items-center gap-1.5">
              <span
                v-if="row.description"
                :title="row.description"
                class="truncate text-xs text-muted-foreground"
              >
                {{ row.description }}
              </span>
            </div>
          </div>
        </div>
      </template>

      <template #category="{ row }">
        <button
          type="button"
          class="inline-flex max-w-full cursor-pointer items-center"
          @click.stop="toggleFilter('category', row.category || 'general')"
        >
          <Badge variant="outline" class="max-w-full truncate font-normal">
            {{ categoryLabel(row.category) }}
          </Badge>
        </button>
      </template>

      <template #difficulty="{ row }">
        <button
          type="button"
          class="inline-flex max-w-full cursor-pointer items-center"
          @click.stop="toggleFilter('difficulty', row.difficulty || 'medium')"
        >
          <Badge
            :variant="difficultyVariant(row.difficulty)"
            class="font-normal"
          >
            {{ difficultyLabel(row.difficulty) }}
          </Badge>
        </button>
      </template>

      <template #questionCount="{ row }">
        <span class="tabular-nums">{{ row.questionCount }}</span>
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
          <button
            v-for="tag in row.tags.slice(0, 2)"
            :key="tag"
            type="button"
            class="inline-flex max-w-[96px] cursor-pointer items-center"
            @click.stop="toggleFilter('tags', tag.trim().toLowerCase())"
          >
            <Badge
              variant="outline"
              class="max-w-full truncate px-1.5 py-0 text-[11px] font-normal"
            >
              #{{ tagLabel(tag) }}
            </Badge>
          </button>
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
            v-if="packState(row) === 'installed'"
            size="sm"
            variant="secondary"
            class="h-7 px-2.5 text-xs"
            @click.stop="playInstalled(row)"
          >
            <Play data-icon="inline-start" />
            <span>{{ $t('quiz.playSolo') }}</span>
          </Button>
          <Button
            v-else
            size="sm"
            class="h-7 px-2.5 text-xs"
            :disabled="isInstalling(row.id)"
            :variant="packState(row) === 'update' ? 'default' : 'outline'"
            @click.stop="install(row)"
          >
            <Spinner v-if="isInstalling(row.id)" data-icon="inline-start" />
            <CloudDownload v-else data-icon="inline-start" />
            <span>{{ actionLabel(row) }}</span>
          </Button>
        </div>
      </template>

      <template #empty>
        <EmptyState
          class="min-h-[220px]"
          :description="isFiltered ? $t('quiz.hubFilterEmptyDesc') : undefined"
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
        </EmptyState>
      </template>

      <template #footer>
        <HubTableMetrics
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

    <!-- Mobile & iPad portrait (< 1024px): 1-col / 2-col Card grid sharing the same toolbar/filter state -->
    <div v-else class="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
      <div class="shrink-0">
        <OperonVxeToolbar
          :columns="[]"
          :facet-counts="facetCounts"
          :filter-fields="filterFields"
          :loading="loading && !initialLoading"
          :search-placeholder="$t('quiz.hubSearchPlaceholder')"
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
              :aria-label="$t('quiz.refresh')"
              :title="$t('quiz.refresh')"
              :disabled="loading"
              @click="load"
            >
              <RefreshCw :class="loading && 'animate-spin'" />
            </Button>
          </template>
        </OperonVxeToolbar>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto pb-1">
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
              <Skeleton class="h-10 w-full" />
            </CardContent>
          </Card>
        </div>

        <div
          v-else-if="displayedRows.length === 0"
          class="flex h-full min-h-[240px] items-center justify-center rounded-xl border border-border/70 bg-card p-5"
        >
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
          </EmptyState>
        </div>

        <div v-else class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Card
            v-for="row in displayedRows"
            :key="row.id"
            class="flex min-w-0 flex-col justify-between gap-3 overflow-hidden py-3.5"
          >
            <CardHeader class="min-w-0 gap-1.5 px-4">
              <div class="flex min-w-0 items-start gap-3">
                <img
                  v-if="resolvePackLogo(row)"
                  :src="resolvePackLogo(row) || undefined"
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  class="mt-0.5 size-9 shrink-0 rounded-lg object-contain"
                />
                <div class="flex min-w-0 flex-1 flex-col gap-1">
                  <CardTitle class="break-words text-base leading-snug">
                    {{ row.title }}
                  </CardTitle>
                  <div
                    class="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground"
                  >
                    <span class="tabular-nums">
                      {{
                        $t('quiz.hubQuestions', { count: row.questionCount })
                      }}
                    </span>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      class="cursor-pointer transition-colors hover:text-foreground hover:underline"
                      @click="
                        toggleFilter('difficulty', row.difficulty || 'medium')
                      "
                    >
                      {{ difficultyLabel(row.difficulty) }}
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      class="max-w-full cursor-pointer truncate transition-colors hover:text-foreground hover:underline"
                      @click="
                        toggleFilter('category', row.category || 'general')
                      "
                    >
                      {{ categoryLabel(row.category) }}
                    </button>
                    <Badge
                      v-if="row.hasLearning"
                      variant="secondary"
                      class="ml-0.5 gap-1 px-1.5 py-0 text-[10px] font-medium"
                    >
                      <GraduationCap class="size-3" />
                      <span>{{ $t('quiz.filterHasLessons') }}</span>
                    </Badge>
                  </div>
                </div>
              </div>
              <CardDescription
                v-if="row.description"
                class="line-clamp-2 break-words pt-0.5 text-xs"
              >
                {{ row.description }}
              </CardDescription>
            </CardHeader>

            <CardFooter class="flex min-w-0 items-center gap-2 px-4">
              <Button
                size="icon"
                variant="outline"
                class="size-11 shrink-0 touch-manipulation"
                :aria-label="$t('quiz.previewQuiz')"
                :title="$t('quiz.previewQuiz')"
                @click="openPreview(row)"
              >
                <Eye />
              </Button>
              <Button
                size="icon"
                variant="outline"
                class="size-11 shrink-0 touch-manipulation"
                :aria-label="$t('quiz.shareQrBtn')"
                :title="$t('quiz.shareQrBtn')"
                data-testid="hub-card-share-qr"
                @click="openShareDialog(row)"
              >
                <QrCode />
              </Button>
              <Button
                v-if="installed[row.id]"
                size="sm"
                variant="secondary"
                class="min-h-11 shrink-0 touch-manipulation"
                @click="playInstalled(row)"
              >
                <Play data-icon="inline-start" />
                <span>{{ $t('quiz.playSolo') }}</span>
              </Button>
              <Button
                size="sm"
                class="min-h-11 min-w-0 flex-1 touch-manipulation"
                :disabled="
                  isInstalling(row.id) || packState(row) === 'installed'
                "
                :variant="packState(row) === 'update' ? 'default' : 'outline'"
                @click="install(row)"
              >
                <Spinner v-if="isInstalling(row.id)" data-icon="inline-start" />
                <CloudDownload v-else data-icon="inline-start" />
                <span class="truncate">{{ actionLabel(row) }}</span>
              </Button>
            </CardFooter>
          </Card>
        </div>
      </div>

      <div
        class="flex shrink-0 flex-col gap-2 rounded-lg border border-border/70 bg-card px-3 py-2"
      >
        <HubTableMetrics
          :initial-loading="initialLoading"
          :installed-map="installed"
          :loaded="loadedCount"
          :loading="loadingMore"
          :packs="packs"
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

    <Dialog v-model:open="previewOpen">
      <DialogContent class="max-h-[85vh] gap-4 overflow-y-auto sm:max-w-lg">
        <DialogHeader v-if="previewSummary" class="pr-8 text-left">
          <div class="flex items-start gap-3">
            <img
              v-if="resolvePackLogo(previewSummary)"
              :src="resolvePackLogo(previewSummary) || undefined"
              alt=""
              aria-hidden="true"
              class="mt-0.5 size-9 shrink-0 rounded-lg object-contain"
            />
            <div class="flex min-w-0 flex-1 flex-col gap-1">
              <DialogTitle class="break-words text-base leading-snug">
                {{ previewSummary.title }}
              </DialogTitle>
              <DialogDescription class="text-xs">
                {{
                  $t('quiz.hubQuestions', {
                    count: previewSummary.questionCount,
                  })
                }}
                · {{ difficultyLabel(previewSummary.difficulty) }} ·
                {{ categoryLabel(previewSummary.category) }}
              </DialogDescription>
            </div>
          </div>
          <p
            v-if="previewSummary.description"
            class="pt-2 text-xs leading-relaxed text-muted-foreground"
          >
            {{ previewSummary.description }}
          </p>
          <Alert
            v-if="
              packState(previewSummary) === 'update' &&
              installed[previewSummary.id]
            "
            class="mt-2 border-primary/30 bg-primary/10 py-2 text-primary"
          >
            <AlertDescription class="text-xs text-primary">
              {{
                $t('quiz.updateKeepsProgress', {
                  new: previewSummary.version,
                  old: installed[previewSummary.id]?.version ?? 1,
                })
              }}
            </AlertDescription>
          </Alert>
        </DialogHeader>

        <div v-if="previewLoading" class="flex flex-col gap-2">
          <Skeleton v-for="i in 3" :key="i" class="h-16 w-full rounded-lg" />
        </div>
        <Alert v-else-if="previewError" variant="destructive">
          <XCircle />
          <AlertDescription>{{ previewError }}</AlertDescription>
        </Alert>
        <div
          v-else-if="previewQuestions.length > 0"
          class="flex flex-col gap-2.5"
        >
          <div class="text-xs font-medium text-muted-foreground">
            {{
              $t('quiz.previewSampleHeading', {
                shown: previewQuestions.length,
                total: previewSummary?.questionCount ?? previewQuestions.length,
              })
            }}
          </div>
          <div
            v-for="(item, idx) in previewQuestions"
            :key="idx"
            class="flex flex-col gap-1.5 rounded-lg border border-border/70 bg-muted/20 p-3 text-xs"
          >
            <div class="font-medium leading-snug">
              {{ idx + 1 }}. {{ item.question }}
            </div>
            <ul
              v-if="Array.isArray(item.options)"
              class="flex flex-col gap-0.5 pl-4 text-muted-foreground"
            >
              <li
                v-for="(opt, oIdx) in item.options.slice(0, 4)"
                :key="oIdx"
                class="list-disc"
              >
                {{ opt }}
              </li>
            </ul>
          </div>
        </div>

        <DialogFooter
          v-if="previewSummary"
          class="flex-row flex-wrap items-center justify-between gap-2"
        >
          <Button
            size="sm"
            variant="ghost"
            @click="openShareDialog(previewSummary)"
          >
            <QrCode data-icon="inline-start" />
            <span>{{ $t('quiz.shareQrBtn') }}</span>
          </Button>
          <div class="flex items-center gap-2">
            <Button
              v-if="installed[previewSummary.id]"
              size="sm"
              variant="secondary"
              @click="
                previewOpen = false;
                playInstalled(previewSummary);
              "
            >
              <Play data-icon="inline-start" />
              <span>{{ $t('quiz.playSolo') }}</span>
            </Button>
            <Button
              v-if="packState(previewSummary) !== 'installed'"
              size="sm"
              :disabled="isInstalling(previewSummary.id)"
              @click="
                void install(previewSummary).then((ok) => {
                  if (ok) previewOpen = false;
                })
              "
            >
              <Spinner
                v-if="isInstalling(previewSummary.id)"
                data-icon="inline-start"
              />
              <CloudDownload v-else data-icon="inline-start" />
              <span>{{ actionLabel(previewSummary) }}</span>
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <QuizShareDialog
      v-model:open="shareOpen"
      :title="shareTarget.title"
      :url="shareTarget.url"
    />
  </div>
</template>
