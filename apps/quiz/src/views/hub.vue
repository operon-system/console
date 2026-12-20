<script lang="ts" setup>
import type { VxeGridProps } from '@operon/common-ui';

import type { PackRow } from '../db';
import type { HubPackSummary } from '../quiz-repo';

import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';

import { EmptyState, OperonVxeGrid, Page } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Input,
  Skeleton,
  Spinner,
} from '@operon-core/shadcn-ui';

import {
  ArrowLeft,
  CloudDownload,
  RefreshCw,
  Search,
  Tag,
  X,
  XCircle,
} from '@lucide/vue';

import QuizMenuDrawer from '../components/QuizMenuDrawer.vue';
import { fetchHubCatalog, fetchHubPack, isHubConfigured } from '../hub-client';
import { $t } from '../locales';
import { useQuizStore } from '../stores/quiz';
import {
  collectHubTags,
  filterHubPacks,
  KNOWN_CATEGORY_I18N_KEYS,
  KNOWN_TAG_I18N_KEYS,
} from '../utils/hub-filter';

defineOptions({ name: 'QuizHubView' });

const router = useRouter();
const store = useQuizStore();
const kernel = useKernel();

const configured = isHubConfigured();
const loading = ref(false);
const installingId = ref<null | string>(null);
const error = ref<null | string>(null);
const packs = ref<HubPackSummary[]>([]);
const installed = ref<Record<string, PackRow>>({});
const search = ref('');
const selectedDifficulty = ref<'all' | 'easy' | 'hard' | 'medium'>('all');
const selectedTags = ref<string[]>([]);

const DIFFICULTY_OPTIONS: {
  labelKey: string;
  value: 'all' | 'easy' | 'hard' | 'medium';
}[] = [
  { labelKey: 'quiz.hubFilterAll', value: 'all' },
  { labelKey: 'quiz.aiEasy', value: 'easy' },
  { labelKey: 'quiz.aiMedium', value: 'medium' },
  { labelKey: 'quiz.aiHard', value: 'hard' },
];

function tagLabel(tag: string): string {
  const key = KNOWN_TAG_I18N_KEYS[tag];
  return key ? $t(key) : tag;
}

function categoryLabel(category: string): string {
  const key = KNOWN_CATEGORY_I18N_KEYS[category];
  return key ? $t(key) : category.replaceAll('-', ' ');
}

function difficultyLabel(difficulty: string): string {
  if (difficulty === 'easy') return $t('quiz.aiEasy');
  if (difficulty === 'medium') return $t('quiz.aiMedium');
  if (difficulty === 'hard') return $t('quiz.aiHard');
  return difficulty;
}

const availableTags = computed(() => collectHubTags(packs.value));

const filteredPacks = computed(() =>
  filterHubPacks(packs.value, {
    difficulty: selectedDifficulty.value,
    search: search.value,
    selectedTags: selectedTags.value,
    tagLabel,
  }),
);

const hasActiveFilters = computed(
  () =>
    search.value.trim().length > 0 ||
    selectedDifficulty.value !== 'all' ||
    selectedTags.value.length > 0,
);

function toggleTag(tag: string) {
  selectedTags.value = selectedTags.value.includes(tag)
    ? selectedTags.value.filter((item) => item !== tag)
    : [...selectedTags.value, tag];
}

function clearFilters() {
  search.value = '';
  selectedDifficulty.value = 'all';
  selectedTags.value = [];
}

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

function isInstalled(item: HubPackSummary): boolean {
  return Boolean(installed.value[item.id]);
}

function hasUpdate(item: HubPackSummary): boolean {
  const row = installed.value[item.id];
  return Boolean(row && row.version < item.version);
}

function actionLabel(item: HubPackSummary): string {
  if (!isInstalled(item)) return $t('quiz.hubInstall');
  if (hasUpdate(item)) return $t('quiz.hubUpdate');
  return $t('quiz.hubInstalled');
}

const gridOptions = computed<VxeGridProps<HubPackSummary>>(() => ({
  columns: [
    {
      field: 'title',
      minWidth: 220,
      slots: { default: 'quiz' },
      sortable: true,
      title: $t('quiz.hubColQuiz'),
    },
    {
      align: 'right',
      className: 'hidden sm:table-cell',
      field: 'questionCount',
      headerAlign: 'right',
      headerClassName: 'hidden sm:table-cell',
      slots: { default: 'questions' },
      sortable: true,
      title: $t('quiz.hubColQuestions'),
      width: 110,
    },
    {
      className: 'hidden md:table-cell',
      field: 'version',
      headerClassName: 'hidden md:table-cell',
      slots: { default: 'status' },
      title: $t('quiz.hubColStatus'),
      width: 150,
    },
    {
      align: 'right',
      field: 'actions',
      headerAlign: 'right',
      slots: { default: 'actions' },
      title: $t('quiz.hubColAction'),
      width: 150,
    },
  ],
  data: filteredPacks.value,
  height: 'auto',
  loading: loading.value,
  rowClassName: 'group/row',
  rowConfig: {
    isHover: true,
    keyField: 'id',
  },
  size: 'medium',
}));

async function load() {
  if (!configured) return;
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
  } catch (error_) {
    error.value = error_ instanceof Error ? error_.message : String(error_);
  } finally {
    loading.value = false;
  }
}

async function install(item: HubPackSummary) {
  installingId.value = item.id;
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
    notify('success', $t('quiz.hubInstalledMsg', { title: item.title }));
  } catch (error_) {
    error.value = error_ instanceof Error ? error_.message : String(error_);
  } finally {
    installingId.value = null;
  }
}

onMounted(() => {
  void load();
});
</script>

<template>
  <Page
    content-class="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col gap-4"
  >
    <template #header-left>
      <QuizMenuDrawer current="hub" @refresh="load" />
      <Button
        size="sm"
        variant="ghost"
        class="hidden sm:inline-flex"
        @click="router.push({ name: 'QuizIndex' })"
      >
        <ArrowLeft data-icon="inline-start" />
        <span>{{ $t('quiz.backToLibrary') }}</span>
      </Button>
      <span class="truncate text-sm font-semibold">
        {{ $t('quiz.hubTitle') }}
      </span>
    </template>

    <template #header-right>
      <Button
        variant="outline"
        size="sm"
        :disabled="loading || !configured"
        @click="load"
      >
        <RefreshCw
          data-icon="inline-start"
          :class="{ 'animate-spin': loading }"
        />
        <span class="hidden sm:inline">{{ $t('quiz.refresh') }}</span>
      </Button>
    </template>

    <EmptyState
      v-if="!configured"
      :title="$t('quiz.hubUnavailable')"
      :description="$t('quiz.hubDesc')"
    />

    <template v-else>
      <Alert v-if="error" variant="destructive">
        <XCircle />
        <AlertTitle>{{ $t('quiz.hubErrorTitle') }}</AlertTitle>
        <AlertDescription>{{ error }}</AlertDescription>
      </Alert>

      <div
        v-if="loading && packs.length === 0"
        class="flex flex-col gap-3 rounded-xl border border-border/70 bg-card p-4"
      >
        <Skeleton class="h-10 w-full max-w-md" />
        <Skeleton class="h-14 w-full" />
        <Skeleton class="h-14 w-full" />
        <Skeleton class="h-14 w-full" />
      </div>

      <div
        v-else-if="!loading && packs.length === 0"
        class="flex flex-1 items-center justify-center rounded-xl border border-border/70 bg-card p-6"
      >
        <EmptyState :title="$t('quiz.hubEmpty')" />
      </div>

      <template v-else-if="packs.length > 0">
        <div
          class="flex flex-col gap-3 rounded-xl border border-border/70 bg-card p-3 sm:p-4"
        >
          <div
            class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
          >
            <div class="relative flex-1 sm:max-w-md">
              <Search
                class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                v-model="search"
                class="pl-9"
                :placeholder="$t('quiz.hubSearchPlaceholder')"
              />
            </div>

            <div class="flex flex-wrap items-center gap-1.5">
              <Button
                v-for="opt in DIFFICULTY_OPTIONS"
                :key="opt.value"
                type="button"
                size="sm"
                :variant="
                  selectedDifficulty === opt.value ? 'default' : 'outline'
                "
                class="min-h-9 px-2.5 text-xs sm:min-h-8"
                @click="selectedDifficulty = opt.value"
              >
                {{ $t(opt.labelKey) }}
              </Button>
              <Button
                v-if="hasActiveFilters"
                type="button"
                size="sm"
                variant="ghost"
                class="min-h-9 px-2 text-xs text-muted-foreground sm:min-h-8"
                @click="clearFilters"
              >
                <X data-icon="inline-start" />
                <span>{{ $t('quiz.hubFilterClear') }}</span>
              </Button>
            </div>
          </div>

          <div
            v-if="availableTags.length > 0"
            class="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
          >
            <Tag class="mr-0.5 size-3.5 shrink-0 text-muted-foreground" />
            <Button
              type="button"
              size="sm"
              :variant="selectedTags.length === 0 ? 'secondary' : 'outline'"
              class="min-h-9 shrink-0 rounded-full px-2.5 text-xs sm:min-h-7"
              @click="selectedTags = []"
            >
              {{ $t('quiz.hubFilterAll') }}
            </Button>
            <Button
              v-for="entry in availableTags"
              :key="entry.tag"
              type="button"
              size="sm"
              :variant="
                selectedTags.includes(entry.tag) ? 'default' : 'outline'
              "
              class="min-h-9 shrink-0 rounded-full px-2.5 text-xs sm:min-h-7"
              @click="toggleTag(entry.tag)"
            >
              <span>{{ tagLabel(entry.tag) }}</span>
              <span class="ml-1 opacity-70">{{ entry.count }}</span>
            </Button>
          </div>

          <div class="text-xs text-muted-foreground">
            {{
              $t('quiz.hubFilterCount', {
                shown: filteredPacks.length,
                total: packs.length,
              })
            }}
          </div>
        </div>

        <div
          v-if="filteredPacks.length === 0"
          class="flex flex-1 items-center justify-center rounded-xl border border-border/70 bg-card p-6"
        >
          <EmptyState
            :title="$t('quiz.hubFilterEmptyTitle')"
            :description="$t('quiz.hubFilterEmptyDesc')"
          >
            <Button size="sm" variant="outline" @click="clearFilters">
              <X data-icon="inline-start" />
              <span>{{ $t('quiz.hubFilterClear') }}</span>
            </Button>
          </EmptyState>
        </div>

        <div
          v-else
          class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-border/70 bg-card p-2 sm:p-3"
        >
          <OperonVxeGrid class="min-h-0 flex-1" :options="gridOptions">
            <template #quiz="{ row }">
              <div class="flex min-w-0 flex-col gap-1.5 py-1">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="text-sm leading-tight font-semibold">
                    {{ row.title }}
                  </span>
                  <Badge variant="outline" class="text-[11px] font-normal">
                    {{ categoryLabel(row.category) }}
                  </Badge>
                  <Badge variant="secondary" class="text-[11px] font-normal">
                    {{ difficultyLabel(row.difficulty) }}
                  </Badge>
                </div>
                <p
                  v-if="row.description"
                  class="line-clamp-2 text-xs text-muted-foreground"
                >
                  {{ row.description }}
                </p>
                <div class="flex flex-wrap items-center gap-1">
                  <Badge
                    v-for="tag in row.tags.slice(0, 3)"
                    :key="tag"
                    variant="outline"
                    class="text-[11px] font-normal text-muted-foreground"
                  >
                    #{{ tagLabel(tag) }}
                  </Badge>
                  <Badge
                    v-if="row.tags.length > 3"
                    variant="outline"
                    class="text-[11px] font-normal"
                  >
                    +{{ row.tags.length - 3 }}
                  </Badge>
                  <span class="text-[11px] text-muted-foreground sm:hidden">
                    {{ $t('quiz.hubQuestions', { count: row.questionCount }) }}
                    ·
                    {{ $t('quiz.hubVersion', { version: row.version }) }}
                  </span>
                </div>
              </div>
            </template>

            <template #questions="{ row }">
              <span class="text-sm tabular-nums">{{ row.questionCount }}</span>
            </template>

            <template #status="{ row }">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-xs text-muted-foreground">
                  {{ $t('quiz.hubVersion', { version: row.version }) }}
                </span>
                <Badge
                  v-if="isInstalled(row)"
                  variant="secondary"
                  class="text-[11px] font-normal"
                >
                  {{ $t('quiz.hubInstalled') }}
                </Badge>
              </div>
            </template>

            <template #actions="{ row }">
              <Button
                size="sm"
                class="min-h-11 w-full touch-manipulation sm:min-h-9 sm:w-auto"
                :disabled="
                  installingId !== null || (isInstalled(row) && !hasUpdate(row))
                "
                :variant="hasUpdate(row) ? 'default' : 'outline'"
                @click="install(row)"
              >
                <Spinner
                  v-if="installingId === row.id"
                  data-icon="inline-start"
                />
                <CloudDownload v-else data-icon="inline-start" />
                <span>{{ actionLabel(row) }}</span>
              </Button>
            </template>
          </OperonVxeGrid>
        </div>
      </template>
    </template>
  </Page>
</template>
