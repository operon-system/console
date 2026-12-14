<script lang="ts" setup>
import type { BrowserProfileRecord, BrowserTabItem } from '../../api/browsers';

import { computed, ref, watch } from 'vue';

import { useAsyncAction } from '@operon/common-ui';

import {
  Badge,
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Input,
  Spinner,
} from '@operon-core/shadcn-ui';

import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Globe,
  LocateFixed,
  Plus,
  RefreshCw,
  RotateCw,
  X,
} from '@lucide/vue';

import { isCdpSessionReady } from '../../api/browsers';
import { $t } from '../../locales';
import { useBrowsersStore } from '../../stores/browsers';

defineOptions({ name: 'BrowserLiveTabsPanel' });

const props = defineProps<{
  profile: BrowserProfileRecord;
}>();

const store = useBrowsersStore();
const { execute: executeFetch, isLoading: loadingTabs } = useAsyncAction();
const { execute: executeOp, isLoading: operating } = useAsyncAction();

const sectionOpen = ref(true);
const tabs = ref<BrowserTabItem[]>([]);
const urlInput = ref('');
const hasCdp = computed(() => isCdpSessionReady(props.profile));

async function fetchTabs() {
  if (!hasCdp.value) {
    tabs.value = [];
    return;
  }
  const result = await executeFetch(
    () => store.listProfileTabs(props.profile.id),
    {
      errorFallback: $t('browsers.browser_action_failed'),
      showErrorToast: false,
      tracking: { action: 'listTabs', view: 'BrowserLiveTabsPanel' },
    },
  );
  if (result.ok) {
    tabs.value = Array.isArray(result.data?.tabs) ? result.data.tabs : [];
  }
}

watch(
  [() => props.profile.id, () => props.profile.isRunning, hasCdp],
  () => {
    void fetchTabs();
  },
  { immediate: true },
);

async function runTabAction(
  action: 'back' | 'forward' | 'goto' | 'new_tab' | 'reload',
  targetId?: string,
) {
  const url = urlInput.value.trim();
  if ((action === 'goto' || action === 'new_tab') && !url) return;

  const result = await executeOp(
    () =>
      store.operateProfileTab(props.profile.id, {
        action,
        ...(targetId ? { targetId } : {}),
        ...(url ? { url } : {}),
      }),
    {
      errorFallback: $t('browsers.browser_action_failed'),
      tracking: { action: `tab:${action}`, view: 'BrowserLiveTabsPanel' },
    },
  );
  if (result.ok) {
    if (action === 'new_tab') {
      urlInput.value = '';
    }
    await fetchTabs();
  }
}

async function handleActivateTab(targetId: string) {
  const result = await executeOp(
    () => store.activateProfileTab(props.profile.id, targetId),
    {
      errorFallback: $t('browsers.browser_action_failed'),
      tracking: { action: 'activateTab', view: 'BrowserLiveTabsPanel' },
    },
  );
  if (result.ok) {
    await fetchTabs();
  }
}

async function handleCloseTab(targetId: string) {
  const result = await executeOp(
    () => store.closeProfileTab(props.profile.id, targetId),
    {
      errorFallback: $t('browsers.browser_action_failed'),
      tracking: { action: 'closeTab', view: 'BrowserLiveTabsPanel' },
    },
  );
  if (result.ok) {
    tabs.value = tabs.value.filter((t) => t.id !== targetId);
  }
}
</script>

<template>
  <Collapsible
    v-model:open="sectionOpen"
    class="rounded-lg border border-border/70 bg-muted/20"
    data-testid="browser-live-tabs-panel"
  >
    <CollapsibleTrigger
      class="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium"
    >
      <div class="flex items-center gap-2">
        <Globe class="text-primary size-3.5 shrink-0" />
        <span>{{ $t('browsers.live_tabs_title') }}</span>
        <Badge variant="secondary" class="h-4 px-1.5 text-[10px] tabular-nums">
          {{ tabs.length }}
        </Badge>
      </div>
      <ChevronDown
        class="text-muted-foreground size-3.5 transition-transform duration-150"
        :class="sectionOpen ? 'rotate-180' : ''"
      />
    </CollapsibleTrigger>

    <CollapsibleContent class="flex flex-col gap-2.5 px-3 pb-3 pt-1">
      <div class="flex flex-wrap items-center gap-1.5">
        <div class="flex items-center gap-1">
          <Button
            type="button"
            size="icon-xs"
            variant="outline"
            :disabled="!hasCdp || operating"
            :aria-label="$t('browsers.live_tabs_back')"
            :title="$t('browsers.live_tabs_back')"
            @click="void runTabAction('back')"
          >
            <ArrowLeft class="size-3.5" />
          </Button>
          <Button
            type="button"
            size="icon-xs"
            variant="outline"
            :disabled="!hasCdp || operating"
            :aria-label="$t('browsers.live_tabs_forward')"
            :title="$t('browsers.live_tabs_forward')"
            @click="void runTabAction('forward')"
          >
            <ArrowRight class="size-3.5" />
          </Button>
          <Button
            type="button"
            size="icon-xs"
            variant="outline"
            :disabled="!hasCdp || operating"
            :aria-label="$t('browsers.live_tabs_reload')"
            :title="$t('browsers.live_tabs_reload')"
            @click="void runTabAction('reload')"
          >
            <RotateCw class="size-3.5" />
          </Button>
        </div>

        <Input
          v-model="urlInput"
          class="h-7 min-w-[160px] flex-1 font-mono text-xs"
          :disabled="!hasCdp || operating"
          :placeholder="$t('browsers.live_tabs_url_ph')"
          @keydown.enter.prevent="void runTabAction('goto')"
        />

        <div class="flex items-center gap-1">
          <Button
            type="button"
            size="xs"
            variant="secondary"
            :disabled="!hasCdp || operating || !urlInput.trim()"
            @click="void runTabAction('goto')"
          >
            {{ $t('browsers.live_tabs_go') }}
          </Button>
          <Button
            type="button"
            size="xs"
            variant="outline"
            :disabled="!hasCdp || operating || !urlInput.trim()"
            @click="void runTabAction('new_tab')"
          >
            <Plus class="size-3" />
            <span>{{ $t('browsers.live_tabs_new_tab') }}</span>
          </Button>
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            :disabled="!hasCdp || loadingTabs"
            :aria-label="$t('common.refresh')"
            :title="$t('common.refresh')"
            @click="void fetchTabs()"
          >
            <Spinner v-if="loadingTabs" class="size-3.5" />
            <RefreshCw v-else class="size-3.5" />
          </Button>
        </div>
      </div>

      <div
        v-if="tabs.length === 0"
        class="text-muted-foreground py-2 text-center text-xs"
      >
        {{ $t('browsers.live_tabs_empty') }}
      </div>

      <div
        v-else
        class="divide-border/50 flex max-h-44 flex-col divide-y overflow-y-auto rounded-md border border-border/60 bg-background/60"
      >
        <div
          v-for="tab in tabs"
          :key="tab.id"
          class="flex items-center justify-between gap-2 px-2.5 py-1.5"
        >
          <div class="min-w-0 flex-1">
            <p class="truncate text-xs font-medium text-foreground">
              {{ tab.title || tab.url || tab.id }}
            </p>
            <p class="truncate font-mono text-[11px] text-muted-foreground">
              {{ tab.url }}
            </p>
          </div>
          <div class="flex shrink-0 items-center gap-0.5">
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              :disabled="operating"
              :aria-label="$t('browsers.live_tabs_activate')"
              :title="$t('browsers.live_tabs_activate')"
              @click="void handleActivateTab(tab.id)"
            >
              <LocateFixed class="size-3.5" />
            </Button>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              class="text-muted-foreground hover:text-destructive"
              :disabled="operating || tabs.length <= 1"
              :aria-label="$t('browsers.live_tabs_close')"
              :title="$t('browsers.live_tabs_close')"
              @click="void handleCloseTab(tab.id)"
            >
              <X class="size-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </CollapsibleContent>
  </Collapsible>
</template>
