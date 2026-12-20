<script lang="ts" setup>
import type { PackRow } from '../db';
import type { HubPackSummary } from '../quiz-repo';

import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';

import { EmptyState, Page } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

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
  Input,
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

import { fetchHubCatalog, fetchHubPack, isHubConfigured } from '../hub-client';
import { $t } from '../locales';
import { useQuizStore } from '../stores/quiz';
import {
  collectHubTags,
  filterHubPacks,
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
    scrollable
  >
    <template #header-left>
      <Button
        size="sm"
        variant="ghost"
        @click="router.push({ name: 'QuizIndex' })"
      >
        <ArrowLeft data-icon="inline-start" />
        <span>{{ $t('quiz.backToLibrary') }}</span>
      </Button>
      <span class="text-sm font-semibold">{{ $t('quiz.hubTitle') }}</span>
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
        <span>{{ $t('quiz.refresh') }}</span>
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
        v-if="!loading && packs.length === 0"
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
                class="h-8 px-2.5 text-xs"
                @click="selectedDifficulty = opt.value"
              >
                {{ $t(opt.labelKey) }}
              </Button>
              <Button
                v-if="hasActiveFilters"
                type="button"
                size="sm"
                variant="ghost"
                class="h-8 gap-1 px-2 text-xs text-muted-foreground"
                @click="clearFilters"
              >
                <X class="size-3.5" />
                <span>{{ $t('quiz.hubFilterClear') }}</span>
              </Button>
            </div>
          </div>

          <div
            v-if="availableTags.length > 0"
            class="flex flex-wrap items-center gap-1.5"
          >
            <Tag class="mr-0.5 size-3.5 shrink-0 text-muted-foreground" />
            <Button
              type="button"
              size="sm"
              :variant="selectedTags.length === 0 ? 'secondary' : 'outline'"
              class="h-7 rounded-full px-2.5 text-xs"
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
              class="h-7 rounded-full px-2.5 text-xs"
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
          class="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3"
        >
          <Card
            v-for="item in filteredPacks"
            :key="item.id"
            class="flex flex-col justify-between"
          >
            <CardHeader class="gap-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <Badge variant="outline">{{ item.category }}</Badge>
                <div class="flex items-center gap-1.5">
                  <Badge variant="secondary">{{ item.difficulty }}</Badge>
                  <Badge variant="outline">
                    {{ $t('quiz.hubVersion', { version: item.version }) }}
                  </Badge>
                </div>
              </div>
              <CardTitle class="text-base">{{ item.title }}</CardTitle>
              <CardDescription
                v-if="item.description"
                class="line-clamp-2 text-xs"
              >
                {{ item.description }}
              </CardDescription>
            </CardHeader>

            <CardContent
              class="flex flex-col gap-2 text-xs text-muted-foreground"
            >
              <span>
                {{ $t('quiz.hubQuestions', { count: item.questionCount }) }}
              </span>
              <div
                v-if="item.tags.length > 0"
                class="flex flex-wrap items-center gap-1"
              >
                <button
                  v-for="tag in item.tags.slice(0, 5)"
                  :key="tag"
                  type="button"
                  class="cursor-pointer"
                  @click="toggleTag(tag)"
                >
                  <Badge
                    :variant="
                      selectedTags.includes(tag) ? 'default' : 'secondary'
                    "
                    class="text-[11px] font-normal"
                  >
                    #{{ tagLabel(tag) }}
                  </Badge>
                </button>
                <Badge
                  v-if="item.tags.length > 5"
                  variant="outline"
                  class="text-[11px]"
                >
                  +{{ item.tags.length - 5 }}
                </Badge>
              </div>
            </CardContent>

            <CardFooter class="justify-end">
              <Button
                size="sm"
                class="min-h-11 w-full touch-manipulation sm:min-h-9 sm:w-auto"
                :disabled="
                  installingId !== null ||
                  (isInstalled(item) && !hasUpdate(item))
                "
                :variant="hasUpdate(item) ? 'default' : 'outline'"
                @click="install(item)"
              >
                <Spinner
                  v-if="installingId === item.id"
                  data-icon="inline-start"
                />
                <CloudDownload v-else data-icon="inline-start" />
                <span>{{ actionLabel(item) }}</span>
              </Button>
            </CardFooter>
          </Card>
        </div>
      </template>
    </template>
  </Page>
</template>
