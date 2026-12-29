<script lang="ts" setup>
import type { HubPackInput, HubPackSummary } from '../../quiz-repo';
import type { HubPackState } from './columns';

import { computed } from 'vue';

import {
  Alert,
  AlertDescription,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Skeleton,
  Spinner,
} from '@operon-core/shadcn-ui';

import { CloudDownload, Play, QrCode, RefreshCw, XCircle } from '@lucide/vue';

import { $t } from '../../locales';
import InlineCodeText from '../InlineCodeText.vue';
import QuizCodeTraceBlock from '../play/QuizCodeTraceBlock.vue';
import { categoryLabel, difficultyLabel } from '../table/quiz-filter-helpers';
import { formatDownloadCount } from './columns';

const props = withDefaults(
  defineProps<{
    actionLabel: string;
    detail: HubPackInput | null;
    error: null | string;
    installedVersion?: number;
    installing: boolean;
    isInstalled: boolean;
    loading: boolean;
    logo: null | string;
    open: boolean;
    packState: HubPackState;
    starting?: boolean;
    summary: HubPackSummary | null;
  }>(),
  {
    installedVersion: undefined,
    starting: false,
  },
);

const emit = defineEmits<{
  install: [summary: HubPackSummary];
  play: [summary: HubPackSummary];
  share: [summary: HubPackSummary];
  'update:open': [value: boolean];
}>();

const previewLessons = computed(() => {
  const list = props.detail?.lessons;
  if (!Array.isArray(list)) return [];
  return list.filter(
    (item): item is { id?: string; title: string } =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof (item as { title?: unknown }).title === 'string' &&
      (item as { title: string }).title.trim().length > 0,
  );
});

const previewQuestions = computed(() => {
  const list = props.detail?.questions;
  if (!Array.isArray(list)) return [];
  return list.slice(0, 3) as {
    mediaContent?: string;
    mediaType?: string;
    options?: string[];
    question?: string;
  }[];
});
</script>

<template>
  <Dialog :open="open" @update:open="(val) => emit('update:open', val)">
    <DialogContent
      class="flex max-h-[85dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
    >
      <DialogHeader
        v-if="summary"
        class="shrink-0 border-b border-border/60 px-6 pt-5 pr-12 pb-4 text-left"
      >
        <div class="flex items-start gap-3">
          <img
            v-if="logo"
            :src="logo"
            alt=""
            aria-hidden="true"
            referrerpolicy="no-referrer"
            class="mt-0.5 size-9 shrink-0 rounded-lg object-contain"
            @error="($event.target as HTMLImageElement).style.display = 'none'"
          />
          <div class="flex min-w-0 flex-1 flex-col gap-1">
            <DialogTitle class="break-words text-base leading-snug">
              {{ summary.title }}
            </DialogTitle>
            <DialogDescription class="text-xs">
              {{ $t('quiz.hubQuestions', { count: summary.questionCount }) }}
              · {{ difficultyLabel(summary.difficulty) }} ·
              {{ categoryLabel(summary.category) }}
              <template v-if="(summary.downloads?.total ?? 0) > 0">
                ·
                {{
                  $t('quiz.hubDownloadsCount', {
                    count: formatDownloadCount(summary.downloads?.total ?? 0),
                  })
                }}
              </template>
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div
        class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-4"
        data-testid="hub-preview-body"
      >
        <div
          v-if="
            summary?.description ||
            (summary &&
              packState === 'update' &&
              installedVersion !== undefined)
          "
          class="flex flex-col gap-2"
        >
          <p
            v-if="summary?.description"
            class="text-xs leading-relaxed text-muted-foreground"
          >
            {{ summary.description }}
          </p>
          <Alert
            v-if="
              summary &&
              packState === 'update' &&
              installedVersion !== undefined
            "
            class="border-primary/30 bg-primary/10 py-2 text-primary"
          >
            <AlertDescription class="text-xs text-primary">
              {{
                $t('quiz.updateKeepsProgress', {
                  new: summary.version,
                  old: installedVersion,
                })
              }}
            </AlertDescription>
          </Alert>
        </div>

        <div v-if="loading" class="flex flex-col gap-2">
          <Skeleton v-for="i in 3" :key="i" class="h-16 w-full rounded-lg" />
        </div>
        <Alert v-else-if="error" variant="destructive">
          <XCircle />
          <AlertDescription>{{ error }}</AlertDescription>
        </Alert>
        <template v-else>
          <div
            v-if="previewLessons.length > 0"
            class="flex flex-col gap-2"
            data-testid="hub-preview-lessons"
          >
            <div class="text-xs font-medium text-muted-foreground">
              {{
                $t('quiz.previewLessonsHeading', {
                  count: previewLessons.length,
                })
              }}
            </div>
            <ol
              class="divide-y divide-border/60 overflow-hidden rounded-lg border border-border/70 bg-muted/20"
            >
              <li
                v-for="(lesson, idx) in previewLessons"
                :key="lesson.id ?? idx"
                class="flex items-start gap-2.5 px-3 py-2 text-xs leading-snug"
              >
                <span
                  class="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums"
                >
                  {{ idx + 1 }}.
                </span>
                <span class="min-w-0 font-medium text-foreground">
                  <InlineCodeText :text="lesson.title" />
                </span>
              </li>
            </ol>
          </div>

          <div
            v-if="previewQuestions.length > 0"
            class="flex flex-col gap-2.5"
            data-testid="hub-preview-questions"
          >
            <div class="text-xs font-medium text-muted-foreground">
              {{
                $t('quiz.previewSampleHeading', {
                  shown: previewQuestions.length,
                  total: summary?.questionCount ?? previewQuestions.length,
                })
              }}
            </div>
            <div
              v-for="(item, idx) in previewQuestions"
              :key="idx"
              class="flex flex-col gap-2 rounded-lg border border-border/70 bg-muted/20 p-3 text-xs"
            >
              <div class="font-medium leading-snug">
                {{ idx + 1 }}. <InlineCodeText :text="item.question ?? ''" />
              </div>
              <QuizCodeTraceBlock
                v-if="item.mediaType === 'code' && item.mediaContent?.trim()"
                :code="item.mediaContent"
              />
              <ul
                v-if="Array.isArray(item.options)"
                class="flex flex-col gap-0.5 pl-4 text-muted-foreground"
              >
                <li
                  v-for="(opt, oIdx) in item.options.slice(0, 4)"
                  :key="oIdx"
                  class="list-disc"
                >
                  <InlineCodeText :text="opt" />
                </li>
              </ul>
            </div>
          </div>
        </template>
      </div>

      <DialogFooter
        v-if="summary"
        class="shrink-0 flex-row flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-background px-6 py-3.5"
      >
        <Button size="sm" variant="ghost" @click="emit('share', summary)">
          <QrCode data-icon="inline-start" />
          <span>{{ $t('quiz.shareQrBtn') }}</span>
        </Button>
        <div class="flex items-center gap-2">
          <Button
            v-if="packState !== 'installed'"
            size="sm"
            variant="outline"
            :disabled="installing"
            @click="emit('install', summary)"
          >
            <Spinner v-if="installing && !starting" data-icon="inline-start" />
            <RefreshCw
              v-else-if="packState === 'update'"
              data-icon="inline-start"
            />
            <CloudDownload v-else data-icon="inline-start" />
            <span>{{ actionLabel }}</span>
          </Button>
          <Button
            size="sm"
            variant="default"
            :disabled="installing"
            @click="emit('play', summary)"
          >
            <Spinner v-if="starting" data-icon="inline-start" />
            <Play v-else data-icon="inline-start" />
            <span>{{ $t('quiz.playSolo') }}</span>
          </Button>
        </div>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
