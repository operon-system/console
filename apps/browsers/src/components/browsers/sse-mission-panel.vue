<script setup lang="ts">
import type { BrowserProfileRecord } from '../../api/browsers';
import type {
  BrowserSseEvent,
  BrowserSseStatus,
} from '../../stores/browser-events';

import { computed, ref } from 'vue';

import { EmptyState, SecondarySidebarSection } from '@operon/common-ui';

import {
  Badge,
  Button,
  Skeleton,
  Spinner,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { Activity, Eye, LocateFixed, Radio, Square, Trash2 } from '@lucide/vue';

import { $t } from '../../locales';
import { formatActivityDisplay } from './columns';

const props = defineProps<{
  events: BrowserSseEvent[];
  isMutating: (id: string) => boolean;
  lastEventAt: null | string;
  runningProfiles: BrowserProfileRecord[];
  sseStatus: BrowserSseStatus;
}>();

const emit = defineEmits<{
  clearEvents: [];
  focusProfile: [profile: BrowserProfileRecord];
  inspectProfile: [profile: BrowserProfileRecord];
  inspectTargetId: [id: string];
  stopProfile: [profile: BrowserProfileRecord];
}>();

type EventFilter = 'all' | 'driver' | 'session';
const filter = ref<EventFilter>('all');

const filteredEvents = computed(() => {
  if (filter.value === 'all') return props.events;
  return props.events.filter((e) => e.category === filter.value);
});

const sseDotClass = computed(() => {
  if (props.sseStatus === 'open') return 'bg-success animate-pulse';
  if (props.sseStatus === 'error') return 'bg-destructive';
  return 'bg-warning animate-pulse';
});

function formatTime(iso: string): string {
  try {
    const dt = new Date(iso);
    return dt.toLocaleTimeString([], {
      hour: '2-digit',
      hour12: false,
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '--:--:--';
  }
}

function severityDotClass(severity: BrowserSseEvent['severity']): string {
  if (severity === 'success') return 'bg-success';
  if (severity === 'error') return 'bg-destructive';
  if (severity === 'warning') return 'bg-warning';
  return 'bg-primary';
}

function resolveSessionSubtitle(profile: BrowserProfileRecord): string {
  const activity = formatActivityDisplay(profile).label;
  const endpoint = profile.debuggingPort
    ? `:${profile.debuggingPort}`
    : profile.id;
  return activity ? `${activity} · ${endpoint}` : endpoint;
}
</script>

<template>
  <div data-testid="browsers-live-panel" class="flex flex-col">
    <SecondarySidebarSection :title="$t('browsers.cmd_active_sessions')">
      <template #icon>
        <Activity class="text-success size-3.5 shrink-0" />
      </template>
      <template #actions>
        <Badge variant="secondary" class="h-4 px-1.5 text-[10px] tabular-nums">
          {{ runningProfiles.length }}
        </Badge>
      </template>

      <EmptyState
        v-if="runningProfiles.length === 0"
        class="px-3 py-4"
        description-class="text-xs"
        :description="$t('browsers.cmd_no_active_sessions')"
      />

      <div
        v-else
        class="flex max-h-52 flex-col gap-0.5 overflow-y-auto px-1.5 pb-2"
      >
        <div
          v-for="profile in runningProfiles"
          :key="profile.id"
          class="hover:bg-sidebar-accent/70 group flex items-center justify-between gap-2 rounded-md px-2 py-1.5 transition-colors"
        >
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5">
              <span class="bg-success size-1.5 shrink-0 rounded-full"></span>
              <span class="text-xs font-medium text-foreground truncate">
                {{ profile.name }}
              </span>
            </div>
            <p class="text-[11px] text-muted-foreground truncate pl-3">
              {{ resolveSessionSubtitle(profile) }}
            </p>
          </div>

          <div class="flex shrink-0 items-center gap-0.5">
            <Button
              size="icon-xs"
              variant="ghost"
              :aria-label="$t('browsers.action_focus_window')"
              :title="$t('browsers.action_focus_window')"
              @click="emit('focusProfile', profile)"
            >
              <LocateFixed />
            </Button>
            <Button
              size="icon-xs"
              variant="ghost"
              :aria-label="$t('browsers.action_inspect')"
              :title="$t('browsers.action_inspect')"
              @click="emit('inspectProfile', profile)"
            >
              <Eye />
            </Button>
            <Button
              size="icon-xs"
              variant="ghost"
              class="text-destructive hover:text-destructive"
              :disabled="isMutating(profile.id)"
              :aria-label="$t('browsers.action_stop')"
              :title="$t('browsers.action_stop')"
              @click="emit('stopProfile', profile)"
            >
              <Spinner v-if="isMutating(profile.id)" />
              <Square v-else />
            </Button>
          </div>
        </div>
      </div>
    </SecondarySidebarSection>

    <SecondarySidebarSection :title="$t('browsers.cmd_sse_stream')">
      <template #icon>
        <span :class="cn('size-2 shrink-0 rounded-full', sseDotClass)"></span>
      </template>
      <template #actions>
        <span
          v-if="lastEventAt"
          class="text-[10px] font-normal text-muted-foreground/80 tabular-nums"
        >
          {{ formatTime(lastEventAt) }}
        </span>
        <Button
          v-if="events.length > 0"
          size="icon-xs"
          variant="ghost"
          :aria-label="$t('common.reset')"
          :title="$t('common.reset')"
          @click="emit('clearEvents')"
        >
          <Trash2 />
        </Button>
      </template>

      <div class="px-3 pt-1 pb-2">
        <ToggleGroup
          :model-value="filter"
          type="single"
          size="sm"
          variant="outline"
          class="grid w-full grid-cols-3"
          @update:model-value="(val) => val && (filter = val as EventFilter)"
        >
          <ToggleGroupItem
            v-for="tabKey in ['all', 'session', 'driver'] as const"
            :key="tabKey"
            :value="tabKey"
            class="h-7 px-2 text-xs"
          >
            {{
              tabKey === 'all'
                ? $t('browsers.cmd_filter_all')
                : tabKey === 'session'
                  ? $t('browsers.cmd_filter_sessions')
                  : $t('browsers.cmd_filter_drivers')
            }}
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      <div
        v-if="sseStatus === 'connecting' && events.length === 0"
        class="flex flex-col gap-2 px-3 py-2"
        data-testid="sse-events-skeleton"
      >
        <div v-for="idx in 3" :key="idx" class="flex items-start gap-2 py-1">
          <Skeleton class="mt-1 size-1.5 shrink-0 rounded-full" />
          <div class="flex min-w-0 flex-1 flex-col gap-1.5">
            <Skeleton class="h-3 w-4/5 rounded-sm" />
            <Skeleton class="h-2.5 w-1/2 rounded-sm" />
          </div>
        </div>
      </div>

      <EmptyState
        v-else-if="filteredEvents.length === 0"
        class="px-3 py-6"
        description-class="text-xs"
        :description="$t('browsers.cmd_sse_empty')"
        :icon="Radio"
      />

      <div
        v-else
        class="divide-sidebar-border/40 flex max-h-72 flex-col divide-y overflow-y-auto px-1.5 pb-2"
      >
        <button
          v-for="evt in filteredEvents"
          :key="evt.id"
          type="button"
          class="hover:bg-sidebar-accent/70 flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left transition-colors"
          :disabled="evt.category !== 'session' || !evt.targetId"
          @click="
            evt.category === 'session' &&
            evt.targetId &&
            emit('inspectTargetId', evt.targetId)
          "
        >
          <span
            :class="
              cn(
                'mt-1.5 size-1.5 shrink-0 rounded-full',
                severityDotClass(evt.severity),
              )
            "
          ></span>
          <div class="min-w-0 flex-1">
            <p class="text-xs leading-snug text-foreground truncate">
              {{ evt.message }}
            </p>
            <p class="text-[11px] text-muted-foreground tabular-nums truncate">
              {{ formatTime(evt.timestamp) }} · {{ evt.type }}
            </p>
          </div>
        </button>
      </div>
    </SecondarySidebarSection>
  </div>
</template>
