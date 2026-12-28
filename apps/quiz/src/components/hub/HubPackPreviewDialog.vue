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

const previewQuestions = computed(() => {
  const list = props.detail?.questions;
  if (!Array.isArray(list)) return [];
  return list.slice(0, 3) as { options?: string[]; question?: string }[];
});
</script>

<template>
  <Dialog :open="open" @update:open="(val) => emit('update:open', val)">
    <DialogContent class="max-h-[85vh] gap-4 overflow-y-auto sm:max-w-lg">
      <DialogHeader v-if="summary" class="pr-8 text-left">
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
        <p
          v-if="summary.description"
          class="pt-2 text-xs leading-relaxed text-muted-foreground"
        >
          {{ summary.description }}
        </p>
        <Alert
          v-if="packState === 'update' && installedVersion !== undefined"
          class="mt-2 border-primary/30 bg-primary/10 py-2 text-primary"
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
      </DialogHeader>

      <div v-if="loading" class="flex flex-col gap-2">
        <Skeleton v-for="i in 3" :key="i" class="h-16 w-full rounded-lg" />
      </div>
      <Alert v-else-if="error" variant="destructive">
        <XCircle />
        <AlertDescription>{{ error }}</AlertDescription>
      </Alert>
      <div
        v-else-if="previewQuestions.length > 0"
        class="flex flex-col gap-2.5"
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
        v-if="summary"
        class="flex-row flex-wrap items-center justify-between gap-2"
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
