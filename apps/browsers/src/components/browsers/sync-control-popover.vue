<script lang="ts" setup>
import type { BrowserSyncOptions } from '../../api/browsers';

import { computed, reactive, ref, watch } from 'vue';

import { useAsyncAction } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import {
  Badge,
  Button,
  Checkbox,
  Label,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  Switch,
} from '@operon-core/shadcn-ui';

import { Radio, Repeat, Square } from '@lucide/vue';

import { isCdpSessionReady } from '../../api/browsers';
import { pushBrowserNotification } from '../../composables/batch-runner';
import { $t } from '../../locales';
import { useBrowsersStore } from '../../stores/browsers';

defineOptions({ name: 'SyncControlPopover' });

const props = withDefaults(
  defineProps<{
    selectedIds?: readonly string[];
  }>(),
  {
    selectedIds: () => [],
  },
);

const store = useBrowsersStore();
const kernel = useKernel();
const { execute: executeSync, isLoading: busy } = useAsyncAction();

const open = ref(false);
const masterId = ref('');
const slaveIds = ref<string[]>([]);
const options = reactive<BrowserSyncOptions>({
  mirrorKeyboard: true,
  mirrorMouse: true,
  mirrorNavigation: false,
  mirrorScroll: true,
});

const runningCdpProfiles = computed(() =>
  store.items.filter((b) => isCdpSessionReady(b)),
);

const candidateFollowers = computed(() =>
  runningCdpProfiles.value.filter((b) => b.id !== masterId.value),
);

function syncSelectionsFromState() {
  if (store.syncState.active && store.syncState.masterId) {
    masterId.value = store.syncState.masterId;
    slaveIds.value = [...store.syncState.slaveIds];
    options.mirrorMouse = store.syncState.options.mirrorMouse;
    options.mirrorScroll = store.syncState.options.mirrorScroll;
    options.mirrorKeyboard = store.syncState.options.mirrorKeyboard;
    options.mirrorNavigation = store.syncState.options.mirrorNavigation;
    return;
  }

  const cdpIds = new Set(runningCdpProfiles.value.map((p) => p.id));
  const selectedCdp = props.selectedIds.filter((id) => cdpIds.has(id));
  const pool =
    selectedCdp.length >= 2
      ? selectedCdp
      : runningCdpProfiles.value.map((p) => p.id);

  if (!masterId.value || !cdpIds.has(masterId.value)) {
    masterId.value = pool[0] ?? '';
  }
  slaveIds.value = pool.filter((id) => id !== masterId.value);
}

watch(open, (isOpen) => {
  if (isOpen) {
    void store
      .fetchSyncStatus()
      .catch(() => {})
      .finally(() => syncSelectionsFromState());
  }
});

watch(masterId, (nextMaster) => {
  if (nextMaster) {
    slaveIds.value = slaveIds.value.filter((id) => id !== nextMaster);
  }
});

function toggleFollower(id: string) {
  slaveIds.value = slaveIds.value.includes(id)
    ? slaveIds.value.filter((item) => item !== id)
    : [...slaveIds.value, id];
}

function selectAllFollowers() {
  slaveIds.value = candidateFollowers.value.map((p) => p.id);
}

async function handleStartSync() {
  if (!masterId.value || slaveIds.value.length === 0) return;
  const result = await executeSync(
    () =>
      store.startSync({
        masterId: masterId.value,
        options: { ...options },
        slaveIds: slaveIds.value,
      }),
    {
      errorFallback: $t('browsers.browser_action_failed'),
      showErrorToast: false,
      tracking: { action: 'startSync', view: 'SyncControlPopover' },
    },
  );
  if (result.ok) {
    pushBrowserNotification(
      kernel,
      'success',
      $t('browsers.sync_started_msg', { count: result.data.slaveIds.length }),
    );
  } else {
    pushBrowserNotification(
      kernel,
      'error',
      result.error?.message || $t('browsers.browser_action_failed'),
    );
  }
}

async function handleStopSync() {
  const result = await executeSync(() => store.stopSync(), {
    errorFallback: $t('browsers.browser_action_failed'),
    showErrorToast: false,
    tracking: { action: 'stopSync', view: 'SyncControlPopover' },
  });
  if (result.ok) {
    pushBrowserNotification(kernel, 'info', $t('browsers.sync_stopped_msg'));
  }
}
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <Button
        type="button"
        size="sm"
        variant="outline"
        class="shrink-0 gap-1.5 px-2.5 text-xs font-normal shadow-none"
        :aria-label="
          store.syncState.active
            ? $t('browsers.sync_active_badge', {
                count: store.syncState.slaveIds.length,
              })
            : $t('browsers.sync_trigger')
        "
        :title="
          store.syncState.active
            ? $t('browsers.sync_active_badge', {
                count: store.syncState.slaveIds.length,
              })
            : $t('browsers.sync_trigger')
        "
        data-testid="sync-control-trigger"
      >
        <Radio
          v-if="store.syncState.active"
          class="text-success size-3.5 animate-pulse"
        />
        <Repeat v-else class="size-3.5" />
        <span class="hidden sm:inline">
          {{
            store.syncState.active
              ? $t('browsers.sync_active_badge', {
                  count: store.syncState.slaveIds.length,
                })
              : $t('browsers.sync_trigger')
          }}
        </span>
      </Button>
    </PopoverTrigger>

    <PopoverContent align="start" class="w-80 p-3">
      <div class="flex flex-col gap-3">
        <div class="flex items-start justify-between gap-2">
          <div>
            <h4 class="text-xs font-semibold text-foreground">
              {{ $t('browsers.sync_title') }}
            </h4>
            <p class="mt-0.5 text-[11px] leading-snug text-muted-foreground">
              {{ $t('browsers.sync_desc') }}
            </p>
          </div>
          <Badge
            v-if="store.syncState.active"
            variant="success"
            class="shrink-0 text-[10px]"
          >
            LIVE
          </Badge>
        </div>

        <p
          v-if="runningCdpProfiles.length < 2 && !store.syncState.active"
          class="rounded-md border border-border/60 bg-muted/30 px-2.5 py-2 text-xs text-muted-foreground"
        >
          {{ $t('browsers.sync_need_two') }}
        </p>

        <template v-else>
          <div class="flex flex-col gap-1">
            <Label class="text-xs font-medium text-foreground">
              {{ $t('browsers.sync_leader_label') }}
            </Label>
            <Select v-model="masterId" :disabled="store.syncState.active">
              <SelectTrigger class="h-8 text-xs">
                <SelectValue :placeholder="$t('browsers.sync_leader_ph')" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem
                    v-for="p in runningCdpProfiles"
                    :key="p.id"
                    :value="p.id"
                  >
                    {{ p.name }} ({{
                      p.debuggingPort ? `:${p.debuggingPort}` : p.id
                    }})
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <div class="flex flex-col gap-1.5">
            <div class="flex items-center justify-between">
              <span class="text-xs font-medium text-foreground">
                {{
                  $t('browsers.sync_followers_label', {
                    count: slaveIds.length,
                  })
                }}
              </span>
              <Button
                v-if="!store.syncState.active && candidateFollowers.length > 0"
                type="button"
                variant="link"
                size="sm"
                class="h-auto p-0 text-[11px]"
                @click="selectAllFollowers"
              >
                {{ $t('browsers.sync_select_all_followers') }}
              </Button>
            </div>
            <div
              class="flex max-h-28 flex-col gap-1 overflow-y-auto rounded-md border border-border/60 bg-muted/15 p-1.5"
            >
              <Label
                v-for="p in candidateFollowers"
                :key="p.id"
                class="hover:bg-accent/50 flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs font-normal"
              >
                <Checkbox
                  :disabled="store.syncState.active"
                  :model-value="slaveIds.includes(p.id)"
                  @update:model-value="toggleFollower(p.id)"
                />
                <span class="truncate">{{ p.name }}</span>
              </Label>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2 pt-0.5">
            <Label
              class="flex items-center justify-between gap-2 text-xs font-normal"
            >
              <span class="text-muted-foreground">
                {{ $t('browsers.sync_opt_mouse') }}
              </span>
              <Switch
                v-model="options.mirrorMouse"
                :disabled="store.syncState.active"
              />
            </Label>
            <Label
              class="flex items-center justify-between gap-2 text-xs font-normal"
            >
              <span class="text-muted-foreground">
                {{ $t('browsers.sync_opt_scroll') }}
              </span>
              <Switch
                v-model="options.mirrorScroll"
                :disabled="store.syncState.active"
              />
            </Label>
            <Label
              class="flex items-center justify-between gap-2 text-xs font-normal"
            >
              <span class="text-muted-foreground">
                {{ $t('browsers.sync_opt_keyboard') }}
              </span>
              <Switch
                v-model="options.mirrorKeyboard"
                :disabled="store.syncState.active"
              />
            </Label>
            <Label
              class="flex items-center justify-between gap-2 text-xs font-normal"
            >
              <span class="text-muted-foreground">
                {{ $t('browsers.sync_opt_nav') }}
              </span>
              <Switch
                v-model="options.mirrorNavigation"
                :disabled="store.syncState.active"
              />
            </Label>
          </div>

          <div
            class="rounded-md border border-border/60 bg-muted/25 px-2.5 py-1.5 text-[11px] leading-snug text-muted-foreground"
          >
            {{ $t('browsers.sync_single_tab_rule') }}
          </div>

          <div
            v-if="store.syncState.multiTabWarning"
            class="border-warning/40 bg-warning/10 text-warning rounded-md border px-2.5 py-1.5 text-[11px] leading-snug"
          >
            {{ store.syncState.multiTabWarning }}
          </div>

          <div class="flex items-center justify-end gap-2 pt-1">
            <Button
              v-if="store.syncState.active"
              type="button"
              size="sm"
              variant="destructive"
              class="h-8 w-full text-xs"
              :disabled="busy"
              @click="void handleStopSync()"
            >
              <Spinner v-if="busy" data-icon="inline-start" />
              <Square v-else data-icon="inline-start" />
              <span>{{ $t('browsers.sync_stop_btn') }}</span>
            </Button>
            <Button
              v-else
              type="button"
              size="sm"
              class="h-8 w-full text-xs"
              :disabled="busy || !masterId || slaveIds.length === 0"
              @click="void handleStartSync()"
            >
              <Spinner v-if="busy" data-icon="inline-start" />
              <Repeat v-else data-icon="inline-start" />
              <span>{{ $t('browsers.sync_start_btn') }}</span>
            </Button>
          </div>
        </template>
      </div>
    </PopoverContent>
  </Popover>
</template>
