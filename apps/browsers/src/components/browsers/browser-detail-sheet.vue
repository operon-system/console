<script lang="ts" setup>
import type { BrowserProfileRecord } from '../../api/browsers';

import { watch } from 'vue';

import { SchemaSheet, useAsyncAction } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import {
  Badge,
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Spinner,
  toast,
} from '@operon-core/shadcn-ui';

import {
  Copy,
  Globe,
  History,
  Play,
  RefreshCw,
  ShieldCheck,
  Square,
  Trash2,
} from '@lucide/vue';

import { $t } from '../../locales';
import { useBrowsersStore } from '../../stores/browsers';
import { createBrowserDetailSchema } from './browser-detail-schema';

defineOptions({ name: 'BrowserDetailSheet' });

const props = defineProps<{
  profile: BrowserProfileRecord | null;
}>();

const emit = defineEmits<{
  edit: [profile: BrowserProfileRecord];
}>();

const open = defineModel<boolean>('open', { default: false });

const kernel = useKernel();
const store = useBrowsersStore();

const { execute: executeAction } = useAsyncAction();
const { execute: executeMove, isLoading: moving } = useAsyncAction();
const { execute: executeSaveExts, isLoading: savingExts } = useAsyncAction();

const schema = createBrowserDetailSchema({
  getDetailLoading: () => store.detailLoading,
  getMoving: () => moving.value,
  getMutating: (id) => store.isMutating(id),
  getSavingExts: () => savingExts.value,
  getWorkspaces: () => kernel.workspace.items,
  onClone: async (profile) => {
    await executeAction(() => store.cloneProfile(profile.id), {
      errorFallback: $t('browsers.browser_action_failed'),
      success: (cloned) => $t('browsers.cloned_success', { name: cloned.name }),
      tracking: { action: 'cloneProfile', view: 'BrowserDetailSheet' },
    });
  },
  onCopy: () => toast.success($t('common.copied')),
  onEdit: (profile) => emit('edit', profile),
  onMoveWorkspace: async (profile, workspaceId) => {
    if (!workspaceId || workspaceId === profile.workspaceId) return;
    await executeMove(
      () => store.moveProfileToWorkspace(profile.id, workspaceId),
      {
        errorFallback: $t('browsers.browser_action_failed'),
        success: $t('browsers.moved_success'),
        tracking: { action: 'moveWorkspace', view: 'BrowserDetailSheet' },
      },
    );
  },
  onSaveExtensions: async (profile, extensions) => {
    await executeSaveExts(
      () => store.updateExtensions(profile.id, extensions),
      {
        errorFallback: $t('browsers.browser_action_failed'),
        success: $t('browsers.updated_success', { name: profile.name }),
        tracking: { action: 'updateExtensions', view: 'BrowserDetailSheet' },
      },
    );
  },
  onSetDefault: async (profile) => {
    await executeAction(() => store.makeDefaultProfile(profile.id), {
      errorFallback: $t('browsers.browser_action_failed'),
      success: $t('browsers.default_set_success', { name: profile.name }),
      tracking: { action: 'setDefault', view: 'BrowserDetailSheet' },
    });
  },
  onToggleRun: async (profile) => {
    await (profile.isOnline
      ? executeAction(() => store.stopProfile(profile.id), {
          errorFallback: $t('browsers.browser_action_failed'),
          success: $t('browsers.browser_stopped_profile', {
            name: profile.name,
          }),
          tracking: { action: 'stopProfile', view: 'BrowserDetailSheet' },
        })
      : executeAction(() => store.launchProfile(profile.id), {
          errorFallback: $t('browsers.browser_action_failed'),
          success: $t('browsers.browser_started_profile', {
            name: profile.name,
          }),
          tracking: { action: 'launchProfile', view: 'BrowserDetailSheet' },
        }));
  },
});

const { execute: executeClearActivity, isLoading: clearingActivity } =
  useAsyncAction();

watch(
  () => [open.value, props.profile?.id] as const,
  ([isOpen, profileId]) => {
    if (isOpen && profileId) {
      void store.fetchBrowserActivity(profileId);
    }
  },
  { immediate: true },
);

function eventTypeLabel(eventType: string): string {
  switch (eventType) {
    case 'page_visit': {
      return $t('browsers.activity_event_page_visit');
    }
    case 'session_start': {
      return $t('browsers.activity_event_session_start');
    }
    case 'session_stop': {
      return $t('browsers.activity_event_session_stop');
    }
    case 'stealth_check': {
      return $t('browsers.activity_event_stealth_check');
    }
    default: {
      return eventType;
    }
  }
}

function eventTypeIcon(eventType: string) {
  switch (eventType) {
    case 'session_start': {
      return Play;
    }
    case 'session_stop': {
      return Square;
    }
    case 'stealth_check': {
      return ShieldCheck;
    }
    default: {
      return Globe;
    }
  }
}

function eventBadgeVariant(
  eventType: string,
): 'default' | 'outline' | 'secondary' {
  switch (eventType) {
    case 'page_visit': {
      return 'secondary';
    }
    case 'session_start': {
      return 'default';
    }
    default: {
      return 'outline';
    }
  }
}

function formatActivityTime(raw: string): string {
  const normalized = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    return raw;
  }
  return parsed.toLocaleString();
}

async function copyActivityUrl(url: string) {
  try {
    await navigator.clipboard.writeText(url);
    toast.success($t('common.copied'));
  } catch {
    toast.error($t('common.copyFailedLabel', { label: url }));
  }
}

async function handleClearActivity() {
  const profileId = props.profile?.id;
  if (!profileId) return;
  await executeClearActivity(() => store.clearBrowserActivity(profileId), {
    errorFallback: $t('browsers.browser_action_failed'),
    tracking: { action: 'clearBrowserActivity', view: 'BrowserDetailSheet' },
  });
}
</script>

<template>
  <SchemaSheet
    v-model:open="open"
    mode="view"
    :close-label="$t('common.close')"
    :record="props.profile"
    :schema="schema"
    @copied="toast.success($t('common.copied'))"
  >
    <template #activity-panel="{ record }">
      <div class="flex flex-col gap-3">
        <div class="flex items-center justify-between gap-2">
          <Badge variant="secondary" class="tabular-nums">
            {{
              $t('browsers.detail_activity_count', {
                count: store.activityLogs.length,
              })
            }}
          </Badge>
          <div class="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="xs"
              :disabled="!record || store.activityLoading"
              @click="record && store.fetchBrowserActivity(record.id)"
            >
              <Spinner v-if="store.activityLoading" data-icon="inline-start" />
              <RefreshCw v-else data-icon="inline-start" />
              <span>{{ $t('common.refresh') }}</span>
            </Button>
            <Button
              v-if="store.activityLogs.length > 0"
              type="button"
              variant="ghost"
              size="xs"
              :disabled="clearingActivity"
              @click="handleClearActivity"
            >
              <Trash2 data-icon="inline-start" />
              <span>{{ $t('browsers.detail_activity_clear') }}</span>
            </Button>
          </div>
        </div>

        <div
          v-if="store.activityLoading && store.activityLogs.length === 0"
          class="flex items-center justify-center py-8"
        >
          <Spinner />
        </div>

        <Empty
          v-else-if="store.activityLogs.length === 0"
          class="border-border rounded-lg border py-8"
        >
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <History />
            </EmptyMedia>
            <EmptyTitle>{{ $t('browsers.detail_activity_empty') }}</EmptyTitle>
            <EmptyDescription>
              {{ $t('browsers.detail_activity_empty_desc') }}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>

        <div v-else class="flex flex-col gap-2">
          <div
            v-for="item in store.activityLogs"
            :key="item.id"
            class="border-border bg-card flex flex-col gap-1.5 rounded-lg border p-3"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex min-w-0 items-center gap-1.5">
                <Badge
                  :variant="eventBadgeVariant(item.eventType)"
                  class="gap-1 shrink-0"
                >
                  <component :is="eventTypeIcon(item.eventType)" />
                  <span>{{ eventTypeLabel(item.eventType) }}</span>
                </Badge>
                <Badge
                  v-if="item.tabCount && item.tabCount > 1"
                  variant="outline"
                  class="shrink-0 tabular-nums"
                >
                  {{
                    $t('browsers.activity_tabs_count', { count: item.tabCount })
                  }}
                </Badge>
              </div>
              <span
                class="text-muted-foreground shrink-0 text-[11px] tabular-nums"
              >
                {{ formatActivityTime(item.createdAt) }}
              </span>
            </div>

            <div
              v-if="item.title"
              :title="item.title"
              class="text-foreground truncate text-xs font-medium"
            >
              {{ item.title }}
            </div>

            <div
              v-if="item.url"
              class="flex items-center justify-between gap-1.5"
            >
              <span
                :title="item.url"
                class="text-muted-foreground min-w-0 truncate font-mono text-[11px]"
              >
                {{ item.url }}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                :aria-label="$t('common.copy')"
                :title="$t('common.copy')"
                @click="copyActivityUrl(item.url)"
              >
                <Copy />
              </Button>
            </div>

            <div v-if="item.detail" class="text-muted-foreground text-[11px]">
              {{ item.detail }}
            </div>
          </div>
        </div>
      </div>
    </template>
  </SchemaSheet>
</template>
