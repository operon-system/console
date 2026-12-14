<script lang="ts" setup>
import type { BrowserProfileRecord } from '../../api/browsers';

import { computed, ref, watch } from 'vue';

import { EmptyState } from '@operon/common-ui';

import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Spinner,
} from '@operon-core/shadcn-ui';

import { Camera, LocateFixed, RefreshCw, RotateCw } from '@lucide/vue';

import { isCdpSessionReady } from '../../api/browsers';
import { $t } from '../../locales';
import { useBrowsersStore } from '../../stores/browsers';

defineOptions({ name: 'LiveSnapshotDialog' });

const props = defineProps<{
  targets: BrowserProfileRecord[];
}>();

const emit = defineEmits<{
  focusProfile: [profile: BrowserProfileRecord];
}>();

const open = defineModel<boolean>('open', { default: false });

interface SnapshotTile {
  capturedAt?: string;
  dataUrl?: string;
  error?: string;
  height?: number;
  loading: boolean;
  profile: BrowserProfileRecord;
  width?: number;
}

const store = useBrowsersStore();
const tiles = ref<Record<string, SnapshotTile>>({});
const captureSeq: Record<string, number> = {};

const runningTargets = computed(() =>
  props.targets
    .map((p) => store.items.find((item) => item.id === p.id) ?? p)
    .filter((p) => isCdpSessionReady(p)),
);

function formatShotTime(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      hour12: false,
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

async function captureTile(profile: BrowserProfileRecord) {
  const seq = (captureSeq[profile.id] ?? 0) + 1;
  captureSeq[profile.id] = seq;

  tiles.value = {
    ...tiles.value,
    [profile.id]: {
      ...tiles.value[profile.id],
      error: undefined,
      loading: true,
      profile,
    },
  };
  try {
    const res = await store.captureProfileScreenshot(profile.id, {
      format: 'jpeg',
      quality: 75,
    });
    if (captureSeq[profile.id] !== seq) return;
    tiles.value = {
      ...tiles.value,
      [profile.id]: {
        capturedAt: res.capturedAt,
        dataUrl: res.dataUrl,
        height: res.height ?? undefined,
        loading: false,
        profile,
        width: res.width ?? undefined,
      },
    };
  } catch (error) {
    if (captureSeq[profile.id] !== seq) return;
    tiles.value = {
      ...tiles.value,
      [profile.id]: {
        ...tiles.value[profile.id],
        error:
          error instanceof Error
            ? error.message
            : $t('browsers.snapshot_capture_failed'),
        loading: false,
        profile,
      },
    };
  }
}

async function captureAll() {
  await Promise.allSettled(runningTargets.value.map((p) => captureTile(p)));
}

async function reloadAndCapture(profile: BrowserProfileRecord) {
  try {
    await store.operateProfileTab(profile.id, { action: 'reload' });
    await new Promise((resolve) => setTimeout(resolve, 350));
  } catch {
    // Capture regardless so the user sees the current tab state.
  }
  await captureTile(profile);
}

watch(
  open,
  (isOpen) => {
    tiles.value = {};
    if (isOpen) {
      void captureAll();
    }
  },
  { immediate: true },
);
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      :class="
        runningTargets.length > 1
          ? 'flex max-h-[85vh] flex-col sm:max-w-[820px]'
          : 'flex max-h-[85vh] flex-col sm:max-w-[560px]'
      "
    >
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2">
          <Camera class="text-primary size-4" />
          <span>{{ $t('browsers.snapshot_title') }}</span>
        </DialogTitle>
        <DialogDescription>
          {{ $t('browsers.snapshot_desc') }}
        </DialogDescription>
      </DialogHeader>

      <div class="min-h-0 flex-1 overflow-y-auto py-2">
        <EmptyState
          v-if="runningTargets.length === 0"
          class="py-8"
          :description="$t('browsers.snapshot_empty')"
          :icon="Camera"
        />

        <div
          v-else
          :class="
            runningTargets.length > 1
              ? 'grid grid-cols-1 gap-3 sm:grid-cols-2'
              : 'grid grid-cols-1 gap-3'
          "
        >
          <div
            v-for="profile in runningTargets"
            :key="profile.id"
            class="flex flex-col overflow-hidden rounded-lg border border-border/70 bg-muted/20"
          >
            <div
              class="flex items-center justify-between gap-2 border-b border-border/50 px-3 py-1.5"
            >
              <div class="flex min-w-0 items-center gap-1.5">
                <span class="bg-success size-1.5 shrink-0 rounded-full"></span>
                <span class="truncate text-xs font-medium text-foreground">
                  {{ profile.name }}
                </span>
                <Badge
                  v-if="tiles[profile.id]?.width && tiles[profile.id]?.height"
                  variant="secondary"
                  class="h-4 px-1 text-[10px] font-mono tabular-nums"
                >
                  {{ tiles[profile.id]?.width }}x{{ tiles[profile.id]?.height }}
                </Badge>
                <span
                  v-if="tiles[profile.id]?.capturedAt"
                  class="text-[10px] font-mono text-muted-foreground tabular-nums"
                >
                  {{ formatShotTime(tiles[profile.id]?.capturedAt) }}
                </span>
              </div>
              <div class="flex shrink-0 items-center gap-0.5">
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  :aria-label="$t('browsers.action_focus_window')"
                  :title="$t('browsers.action_focus_window')"
                  @click="emit('focusProfile', profile)"
                >
                  <LocateFixed class="size-3.5" />
                </Button>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  :disabled="tiles[profile.id]?.loading"
                  :aria-label="$t('browsers.live_tabs_reload')"
                  :title="$t('browsers.live_tabs_reload')"
                  @click="void reloadAndCapture(profile)"
                >
                  <RotateCw class="size-3.5" />
                </Button>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  :disabled="tiles[profile.id]?.loading"
                  :aria-label="$t('common.refresh')"
                  :title="$t('common.refresh')"
                  @click="void captureTile(profile)"
                >
                  <Spinner v-if="tiles[profile.id]?.loading" class="size-3.5" />
                  <RefreshCw v-else class="size-3.5" />
                </Button>
              </div>
            </div>

            <div
              class="flex aspect-video w-full items-center justify-center bg-background/80 p-2"
            >
              <Spinner
                v-if="tiles[profile.id]?.loading && !tiles[profile.id]?.dataUrl"
                class="size-5"
              />
              <p
                v-else-if="tiles[profile.id]?.error"
                class="text-destructive px-3 text-center text-xs"
              >
                {{ tiles[profile.id]?.error }}
              </p>
              <img
                v-else-if="tiles[profile.id]?.dataUrl"
                :key="tiles[profile.id]?.capturedAt || profile.id"
                :alt="profile.name"
                :src="tiles[profile.id]?.dataUrl"
                class="max-h-full max-w-full rounded object-contain shadow-xs"
              />
            </div>
          </div>
        </div>
      </div>

      <DialogFooter class="gap-2">
        <Button
          v-if="runningTargets.length > 0"
          type="button"
          variant="outline"
          @click="void captureAll()"
        >
          <RefreshCw data-icon="inline-start" />
          <span>{{ $t('browsers.snapshot_refresh_all') }}</span>
        </Button>
        <Button type="button" @click="open = false">
          {{ $t('common.close') }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
