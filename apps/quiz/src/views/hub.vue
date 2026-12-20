<script lang="ts" setup>
import type { PackRow } from '../db';
import type { HubPackSummary } from '../quiz-repo';

import { onMounted, ref } from 'vue';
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
  Spinner,
} from '@operon-core/shadcn-ui';

import { ArrowLeft, CloudDownload, RefreshCw, XCircle } from '@lucide/vue';

import { fetchHubCatalog, fetchHubPack, isHubConfigured } from '../hub-client';
import { $t } from '../locales';
import { useQuizStore } from '../stores/quiz';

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

      <div
        v-else
        class="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3"
      >
        <Card
          v-for="item in packs"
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

          <CardContent class="text-xs text-muted-foreground">
            {{ $t('quiz.hubQuestions', { count: item.questionCount }) }}
          </CardContent>

          <CardFooter class="justify-end">
            <Button
              size="sm"
              class="min-h-11 w-full touch-manipulation sm:min-h-9 sm:w-auto"
              :disabled="
                installingId !== null || (isInstalled(item) && !hasUpdate(item))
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
  </Page>
</template>
