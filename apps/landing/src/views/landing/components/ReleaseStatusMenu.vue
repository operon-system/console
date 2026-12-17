<script setup lang="ts">
import type { SupportedLanguagesType } from '@operon/locales';

import type {
  OverallBuildState,
  WorkflowStatusKind,
} from '#/composables/useReleaseFeed';

import { computed } from 'vue';

import {
  Badge,
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Separator,
} from '@operon-core/shadcn-ui';

import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  Terminal,
  XCircle,
} from '@lucide/vue';

import {
  formatRelativeTime,
  GITHUB_RELEASES_URL,
  RELEASE_FEED_URL,
  useReleaseFeed,
} from '#/composables/useReleaseFeed';
import { $t } from '#/locales';

defineOptions({ name: 'ReleaseStatusMenu' });

const props = defineProps<{
  currentLocale: SupportedLanguagesType;
}>();

const { loading, overallState, refresh, snapshot, versionLabel } =
  useReleaseFeed();

const dotClassMap: Record<OverallBuildState, string> = {
  building: 'bg-amber-500',
  failed: 'bg-rose-500',
  loading: 'bg-muted-foreground/50',
  success: 'bg-emerald-500',
};

const headlineKeyMap: Record<OverallBuildState, string> = {
  building: 'landing.releaseStateBuilding',
  failed: 'landing.releaseStateFailed',
  loading: 'landing.releaseStateLoading',
  success: 'landing.releaseStateSuccess',
};

const workflowLabelMap: Record<WorkflowStatusKind, string> = {
  building: 'landing.releaseStatusBuilding',
  failed: 'landing.releaseStatusFailed',
  success: 'landing.releaseStatusSuccess',
  unknown: 'landing.releaseStatusUnknown',
};

const triggerPillText = computed(
  () => versionLabel.value || $t('landing.releaseMenuFallback'),
);

function badgeClassForStatus(status: WorkflowStatusKind): string {
  if (status === 'success') {
    return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400';
  }
  if (status === 'building') {
    return 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400';
  }
  if (status === 'failed') {
    return 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400';
  }
  return 'border-border bg-muted text-muted-foreground';
}
</script>

<template>
  <Popover>
    <PopoverTrigger as-child>
      <Button
        size="sm"
        variant="outline"
        data-testid="release-status-trigger"
        :aria-label="$t('landing.releaseMenuAria')"
        class="h-7 gap-1.5 rounded-full border-border/70 bg-muted/40 px-2.5 font-mono text-[11px] font-medium text-foreground/90 hover:bg-muted/80"
      >
        <span class="relative flex size-2 shrink-0">
          <span
            v-if="overallState === 'building'"
            class="absolute inline-flex size-full animate-ping rounded-full bg-amber-500 opacity-75"
          ></span>
          <span
            class="relative inline-flex size-2 rounded-full"
            :class="dotClassMap[overallState]"
          ></span>
        </span>
        <span>{{ triggerPillText }}</span>
      </Button>
    </PopoverTrigger>

    <PopoverContent align="start" class="w-80 p-0 sm:w-96">
      <div class="flex items-center justify-between gap-2 px-3.5 py-2.5">
        <div class="flex items-center gap-2 text-xs font-semibold">
          <span
            class="size-2 shrink-0 rounded-full"
            :class="dotClassMap[overallState]"
          ></span>
          <span>{{ $t(headlineKeyMap[overallState]) }}</span>
        </div>

        <Button
          size="icon"
          variant="ghost"
          class="size-7"
          :disabled="loading"
          :aria-label="$t('landing.releaseRefreshAria')"
          @click="refresh(true)"
        >
          <RefreshCw class="size-3.5" :class="{ 'animate-spin': loading }" />
        </Button>
      </div>

      <Separator />

      <div class="grid grid-cols-2 gap-2 p-3">
        <a
          :href="snapshot?.desktop?.url || GITHUB_RELEASES_URL"
          target="_blank"
          rel="noopener noreferrer"
          class="group flex flex-col gap-1 rounded-lg border border-border/70 bg-muted/25 p-2.5 transition-colors hover:border-border hover:bg-muted/50"
        >
          <div class="flex items-center justify-between text-[11px]">
            <span class="text-muted-foreground">
              {{ $t('landing.releaseDesktopLabel') }}
            </span>
            <ExternalLink
              class="size-3 text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100"
            />
          </div>
          <span class="font-mono text-xs font-semibold text-foreground">
            {{ snapshot?.desktop?.tag || 'console-v...' }}
          </span>
          <span
            v-if="snapshot?.desktop?.publishedAt"
            class="text-[10px] text-muted-foreground"
          >
            {{
              formatRelativeTime(
                snapshot.desktop.publishedAt,
                props.currentLocale,
              )
            }}
          </span>
        </a>

        <a
          :href="snapshot?.cli?.url || GITHUB_RELEASES_URL"
          target="_blank"
          rel="noopener noreferrer"
          class="group flex flex-col gap-1 rounded-lg border border-border/70 bg-muted/25 p-2.5 transition-colors hover:border-border hover:bg-muted/50"
        >
          <div class="flex items-center justify-between text-[11px]">
            <span class="flex items-center gap-1 text-muted-foreground">
              <Terminal class="size-3" />
              <span>{{ $t('landing.releaseCliLabel') }}</span>
            </span>
            <ExternalLink
              class="size-3 text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100"
            />
          </div>
          <span class="font-mono text-xs font-semibold text-foreground">
            {{ snapshot?.cli?.tag || 'core-v...' }}
          </span>
          <span
            v-if="snapshot?.cli?.publishedAt"
            class="text-[10px] text-muted-foreground"
          >
            {{
              formatRelativeTime(snapshot.cli.publishedAt, props.currentLocale)
            }}
          </span>
        </a>
      </div>

      <Separator />

      <div class="flex flex-col gap-1.5 p-3">
        <div
          class="flex items-center justify-between text-[11px] font-medium text-muted-foreground"
        >
          <span>{{ $t('landing.releasePipelinesTitle') }}</span>
          <span class="font-mono">operon-system/operon</span>
        </div>

        <div
          v-if="snapshot?.workflows.length"
          class="flex flex-col divide-y divide-border/50 rounded-lg border border-border/60 bg-background"
        >
          <a
            v-for="wf in snapshot.workflows"
            :key="wf.name"
            :href="wf.url"
            target="_blank"
            rel="noopener noreferrer"
            class="flex items-center justify-between gap-2 px-2.5 py-2 text-xs transition-colors hover:bg-muted/40"
          >
            <div class="flex min-w-0 items-center gap-2">
              <Loader2
                v-if="wf.status === 'building'"
                class="size-3.5 shrink-0 animate-spin text-amber-500"
              />
              <XCircle
                v-else-if="wf.status === 'failed'"
                class="size-3.5 shrink-0 text-rose-500"
              />
              <CheckCircle2 v-else class="size-3.5 shrink-0 text-emerald-500" />

              <div class="min-w-0">
                <div class="truncate font-medium text-foreground">
                  {{ $t(wf.labelKey) }}
                </div>
                <div class="truncate text-[10px] text-muted-foreground">
                  {{ wf.title }}
                  <template v-if="wf.updatedAt">
                    ·
                    {{ formatRelativeTime(wf.updatedAt, props.currentLocale) }}
                  </template>
                </div>
              </div>
            </div>

            <Badge
              variant="outline"
              class="shrink-0 px-1.5 py-0 text-[10px] font-medium"
              :class="badgeClassForStatus(wf.status)"
            >
              {{ $t(workflowLabelMap[wf.status]) }}
            </Badge>
          </a>
        </div>

        <div
          v-else
          class="rounded-lg border border-dashed border-border/70 px-3 py-2.5 text-center text-xs text-muted-foreground"
        >
          {{
            loading
              ? $t('landing.releaseStateLoading')
              : $t('landing.releasePipelinesEmpty')
          }}
        </div>
      </div>

      <Separator />

      <div
        class="flex items-center justify-between bg-muted/20 px-3.5 py-2 text-[11px]"
      >
        <a
          :href="GITHUB_RELEASES_URL"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1 font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <span>{{ $t('landing.navReleases') }}</span>
          <ExternalLink class="size-3" />
        </a>

        <a
          :href="RELEASE_FEED_URL"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1 font-mono font-medium text-primary transition-opacity hover:opacity-80"
        >
          <span>release.tuquet.com</span>
          <ExternalLink class="size-3" />
        </a>
      </div>
    </PopoverContent>
  </Popover>
</template>
