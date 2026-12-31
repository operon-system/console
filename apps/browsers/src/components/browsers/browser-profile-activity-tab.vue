<script lang="ts" setup>
import { computed, ref, watch } from 'vue';

import { EmptyState, useAsyncAction, useClipboard } from '@operon/common-ui';

import {
  Badge,
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Spinner,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import {
  Check,
  ChevronDown,
  Copy,
  History,
  RefreshCw,
  Trash2,
} from '@lucide/vue';

import { $t } from '../../locales';
import { useBrowserActivityStore } from '../../stores/browser-activity';
import { resolveActivityEventMeta } from './activity-columns';
import { formatBrowserTimestamp } from './columns';

defineOptions({ name: 'BrowserProfileActivityTab' });

const props = defineProps<{
  profileId: string;
}>();

const sectionOpen = defineModel<boolean>('open', { default: false });

const store = useBrowserActivityStore();
const { copyToClipboard, isCopied } = useClipboard();
const { execute: executeClearActivity, isLoading: clearingActivity } =
  useAsyncAction();

const activityFilter = ref<'all' | 'sessions' | 'visits'>('all');

watch(
  () => props.profileId,
  () => {
    activityFilter.value = 'all';
  },
);

const filteredActivityLogs = computed(() => {
  const logs = store.activityLogs;
  if (activityFilter.value === 'visits') {
    return logs.filter((item) => item.eventType === 'page_visit');
  }
  if (activityFilter.value === 'sessions') {
    return logs.filter((item) => item.eventType !== 'page_visit');
  }
  return logs;
});

function copyText(key: string, value?: null | string) {
  if (!value) return;
  void copyToClipboard(value, key);
}

async function handleClearActivity() {
  if (!props.profileId) return;
  await executeClearActivity(
    () => store.clearBrowserActivity(props.profileId),
    {
      errorFallback: $t('browsers.browser_action_failed'),
      tracking: {
        action: 'clearBrowserActivity',
        view: 'BrowserProfileActivityTab',
      },
    },
  );
}

function handleActivityFilterChange(value: unknown) {
  if (value === 'all' || value === 'visits' || value === 'sessions') {
    activityFilter.value = value;
  }
}

function eventTypeLabel(eventType: string): string {
  const { labelKey } = resolveActivityEventMeta(eventType);
  return labelKey ? $t(labelKey) : eventType;
}

function eventTypeIcon(eventType: string) {
  return resolveActivityEventMeta(eventType).icon;
}

function eventBadgeVariant(eventType: string) {
  return resolveActivityEventMeta(eventType).badgeVariant;
}
</script>

<template>
  <Collapsible v-model:open="sectionOpen">
    <div
      class="border-border bg-card flex flex-col overflow-hidden rounded-xl border"
    >
      <CollapsibleTrigger as-child>
        <button
          type="button"
          data-testid="section-collapse-activity"
          class="hover:bg-muted/40 flex h-10 w-full items-center justify-between px-4 text-left transition-colors"
        >
          <span class="flex items-center gap-1.5 text-sm font-medium">
            <span>{{ $t('browsers.detail_activity') }}</span>
            <Badge
              v-if="store.activityLogs.length > 0"
              variant="secondary"
              class="h-4 min-w-4 px-1 text-[10px] tabular-nums"
            >
              {{ store.activityLogs.length }}
            </Badge>
          </span>
          <ChevronDown
            :class="
              cn(
                'text-muted-foreground size-4 transition-transform duration-150',
                sectionOpen && 'rotate-180',
              )
            "
          />
        </button>
      </CollapsibleTrigger>

      <CollapsibleContent>
        <div class="border-border flex flex-col gap-3 border-t p-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              :model-value="activityFilter"
              @update:model-value="handleActivityFilterChange"
            >
              <ToggleGroupItem value="all">
                {{ $t('common.all') }}
              </ToggleGroupItem>
              <ToggleGroupItem value="visits">
                {{ $t('browsers.detail_filter_visits') }}
              </ToggleGroupItem>
              <ToggleGroupItem value="sessions">
                {{ $t('browsers.detail_filter_sessions') }}
              </ToggleGroupItem>
            </ToggleGroup>

            <div class="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                :disabled="store.activityLoading"
                @click="store.fetchBrowserActivity(profileId)"
              >
                <Spinner
                  v-if="store.activityLoading"
                  data-icon="inline-start"
                />
                <RefreshCw v-else data-icon="inline-start" />
                <span>{{ $t('common.refresh') }}</span>
              </Button>
              <Button
                v-if="store.activityLogs.length > 0"
                type="button"
                variant="ghost"
                size="sm"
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

          <EmptyState
            v-else-if="filteredActivityLogs.length === 0"
            class="border py-8"
            :description="
              activityFilter === 'all'
                ? $t('browsers.detail_activity_empty_desc')
                : $t('browsers.empty_filtered_desc')
            "
            :icon="History"
            :title="
              activityFilter === 'all'
                ? $t('browsers.detail_activity_empty')
                : $t('browsers.empty_filtered_title')
            "
          />

          <div
            v-else
            class="border-border relative ml-2.5 flex flex-col gap-4 border-l pl-5"
          >
            <div
              v-for="item in filteredActivityLogs"
              :key="item.id"
              class="relative flex flex-col gap-1"
            >
              <span
                class="border-border bg-background text-muted-foreground absolute top-0.5 -left-[29px] flex size-4 items-center justify-center rounded-full border"
                aria-hidden="true"
              >
                <component
                  :is="eventTypeIcon(item.eventType)"
                  class="size-2.5"
                />
              </span>

              <div class="flex items-center justify-between gap-2">
                <div class="flex min-w-0 items-center gap-1.5">
                  <Badge
                    :variant="eventBadgeVariant(item.eventType)"
                    class="shrink-0 gap-1"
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
                      $t('browsers.activity_tabs_count', {
                        count: item.tabCount,
                      })
                    }}
                  </Badge>
                </div>
                <span
                  class="text-muted-foreground shrink-0 text-xs tabular-nums"
                >
                  {{ formatBrowserTimestamp(item.createdAt) }}
                </span>
              </div>

              <div
                v-if="item.title"
                :title="item.title"
                class="text-foreground truncate text-sm font-medium"
              >
                {{ item.title }}
              </div>

              <div
                v-if="item.url"
                class="flex items-center justify-between gap-1.5"
              >
                <span
                  :title="item.url"
                  class="text-muted-foreground min-w-0 truncate font-mono text-xs"
                >
                  {{ item.url }}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  :aria-label="$t('common.copy')"
                  :title="$t('common.copy')"
                  @click="copyText(`act-${item.id}`, item.url)"
                >
                  <Check
                    v-if="isCopied(`act-${item.id}`)"
                    class="text-success"
                  />
                  <Copy v-else />
                </Button>
              </div>

              <div v-if="item.detail" class="text-muted-foreground text-xs">
                {{ item.detail }}
              </div>
            </div>
          </div>
        </div>
      </CollapsibleContent>
    </div>
  </Collapsible>
</template>
