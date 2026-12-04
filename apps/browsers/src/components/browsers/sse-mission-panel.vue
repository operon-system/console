<script setup lang="ts">
import type { BrowserProfileRecord } from '../../api/browsers';
import type { BrowserSseEvent, BrowserSseStatus } from '../../stores/browsers';

import { computed, ref } from 'vue';

import {
  Badge,
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { Activity, Eye, Loader2, Radio, Square, Trash2 } from '@lucide/vue';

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
  <div data-testid="browsers-live-panel" class="flex min-h-0 flex-1 flex-col">
    <!-- Active Sessions Section -->
    <section class="border-sidebar-border/60 flex flex-col border-b">
      <div
        class="flex items-center justify-between gap-2 px-3 py-2 text-[11px] font-semibold tracking-wider uppercase text-muted-foreground"
      >
        <div class="flex min-w-0 items-center gap-1.5">
          <Activity class="text-success size-3.5 shrink-0" />
          <span class="truncate">{{ $t('browsers.cmd_active_sessions') }}</span>
        </div>
        <Badge variant="secondary" class="h-4 px-1.5 text-[10px] tabular-nums">
          {{ runningProfiles.length }}
        </Badge>
      </div>

      <Empty v-if="runningProfiles.length === 0" class="px-3 py-4">
        <EmptyHeader>
          <EmptyDescription class="text-xs">
            {{ $t('browsers.cmd_no_active_sessions') }}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>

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
              <Loader2 v-if="isMutating(profile.id)" class="animate-spin" />
              <Square v-else />
            </Button>
          </div>
        </div>
      </div>
    </section>

    <!-- Live SSE Event Stream Section -->
    <section class="flex min-h-0 flex-1 flex-col">
      <div
        class="flex items-center justify-between gap-2 px-3 py-2 text-[11px] font-semibold tracking-wider uppercase text-muted-foreground"
      >
        <div class="flex min-w-0 items-center gap-1.5">
          <span :class="cn('size-2 shrink-0 rounded-full', sseDotClass)"></span>
          <span class="truncate">{{ $t('browsers.cmd_sse_stream') }}</span>
        </div>

        <div class="flex shrink-0 items-center gap-1">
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
        </div>
      </div>

      <div class="px-3 pb-2">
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

      <Empty v-if="filteredEvents.length === 0" class="flex-1 px-3 py-6">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Radio />
          </EmptyMedia>
          <EmptyDescription class="text-xs">
            {{ $t('browsers.cmd_sse_empty') }}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>

      <div
        v-else
        class="divide-sidebar-border/40 flex min-h-0 flex-1 flex-col divide-y overflow-y-auto px-1.5 pb-2"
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
    </section>
  </div>
</template>
