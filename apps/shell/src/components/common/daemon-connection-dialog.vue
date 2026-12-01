<script lang="ts" setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';

import { useDaemonHeartbeat } from '@operon/kernel';

import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Separator,
  Shimmer,
  toast,
} from '@operon-core/shadcn-ui';

import {
  Check,
  CheckCircle2,
  Copy,
  Laptop,
  Loader2,
  RefreshCw,
  Server,
  Terminal,
  WifiOff,
} from '@lucide/vue';

import { $t } from '#/locales';

defineOptions({ name: 'DaemonConnectionDialog' });

const emit = defineEmits<{
  dismiss: [];
  openSetup: [];
}>();

const open = defineModel<boolean>('open', { default: false });

const daemon = useDaemonHeartbeat({ autoStart: false });
const nowMs = ref(Date.now());
const copied = ref(false);
let countdownTimer: null | ReturnType<typeof setInterval> = null;

const START_COMMAND = 'opn daemon start';

watch(
  open,
  (isOpen) => {
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
    if (isOpen) {
      nowMs.value = Date.now();
      countdownTimer = setInterval(() => {
        nowMs.value = Date.now();
      }, 1000);
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
});

const nextRetrySeconds = computed<null | number>(() => {
  const target = daemon.nextRetryAt.value;
  if (!target || daemon.isProbing.value) return null;
  return Math.max(0, Math.ceil((target - nowMs.value) / 1000));
});

async function copyStartCommand() {
  try {
    await navigator.clipboard.writeText(START_COMMAND);
    copied.value = true;
    toast.success($t('page.overview.installCopied'));
    setTimeout(() => {
      copied.value = false;
    }, 1500);
  } catch {
    toast.error($t('page.overview.installCopyFailed'));
  }
}

function handleRetryNow() {
  void daemon.checkNow(true);
}

function handleDismiss() {
  open.value = false;
  emit('dismiss');
}

function handleOpenSetup() {
  open.value = false;
  emit('openSetup');
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <div class="flex items-center justify-between gap-2 pr-6">
          <DialogTitle class="flex items-center gap-2 text-base">
            <span>{{ $t('page.daemon.disconnectTitle') }}</span>
          </DialogTitle>
          <Badge
            :variant="daemon.isHealthy.value ? 'default' : 'destructive'"
            class="shrink-0"
          >
            {{
              daemon.isHealthy.value
                ? $t('page.overview.daemonHealthy')
                : $t('page.overview.daemonOffline')
            }}
          </Badge>
        </div>
        <DialogDescription>
          {{ $t('page.daemon.disconnectDescription') }}
        </DialogDescription>
      </DialogHeader>

      <!-- Workstation <-> Local Daemon Visual Topology -->
      <div
        class="flex items-center justify-between gap-3 rounded-xl border bg-muted/30 px-4 py-4"
      >
        <div class="flex flex-col items-center gap-1.5">
          <div
            class="flex size-10 items-center justify-center rounded-lg border bg-card"
          >
            <Laptop class="size-5 text-foreground" />
          </div>
          <span class="text-xs font-medium text-muted-foreground">
            {{ $t('page.daemon.workstationLabel') }}
          </span>
        </div>

        <div class="flex flex-1 flex-col items-center gap-1">
          <div class="flex w-full items-center gap-2">
            <Separator class="flex-1 border-dashed" />
            <CheckCircle2
              v-if="daemon.isHealthy.value"
              class="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
            />
            <Loader2
              v-else-if="daemon.isProbing.value"
              class="size-4 shrink-0 animate-spin text-primary"
            />
            <WifiOff v-else class="size-4 shrink-0 text-destructive" />
            <Separator class="flex-1 border-dashed" />
          </div>
          <span class="font-mono text-ui-caption text-muted-foreground">
            127.0.0.1:{{ daemon.port }}
          </span>
        </div>

        <div class="flex flex-col items-center gap-1.5">
          <div
            class="flex size-10 items-center justify-center rounded-lg border bg-card"
            :class="[
              daemon.isHealthy.value
                ? 'border-emerald-500/40'
                : 'border-destructive/40',
            ]"
          >
            <Server
              class="size-5"
              :class="[
                daemon.isHealthy.value
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-muted-foreground',
              ]"
            />
          </div>
          <span class="text-xs font-medium text-muted-foreground">
            Daemon
          </span>
        </div>
      </div>

      <!-- Background Query Retry Telemetry -->
      <div class="flex flex-col gap-2 rounded-lg border bg-card p-3">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">
            {{ $t('page.daemon.retryStatusLabel') }}
          </span>
          <Badge variant="secondary" class="font-mono tabular-nums">
            {{
              $t('page.daemon.retryAttempt', {
                count: daemon.retryCount.value,
              })
            }}
          </Badge>
        </div>

        <div class="flex items-center justify-between gap-2 text-xs">
          <Shimmer v-if="daemon.isProbing.value" class="text-primary">
            {{ $t('page.daemon.probingNow') }}
          </Shimmer>
          <span
            v-else-if="nextRetrySeconds !== null"
            class="text-muted-foreground tabular-nums"
          >
            {{
              $t('page.daemon.retryingIn', {
                seconds: nextRetrySeconds,
              })
            }}
          </span>
          <span v-else class="text-muted-foreground">
            {{ $t('page.daemon.waitingRetry') }}
          </span>

          <span
            v-if="daemon.error.value"
            class="truncate font-mono text-destructive"
          >
            {{ daemon.error.value }}
          </span>
        </div>
      </div>

      <!-- Quick Start Command -->
      <div class="flex flex-col gap-1.5">
        <span class="text-xs font-medium text-muted-foreground">
          {{ $t('page.daemon.startHint') }}
        </span>
        <div
          class="flex items-center justify-between gap-2 rounded-lg border bg-zinc-950 px-3 py-2 text-zinc-100"
        >
          <div class="flex min-w-0 items-center gap-2 font-mono text-xs">
            <Terminal class="size-3.5 shrink-0 text-zinc-400" />
            <code class="truncate">{{ START_COMMAND }}</code>
          </div>
          <Button
            size="icon-xs"
            variant="ghost"
            class="text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            :aria-label="$t('page.overview.installCopy')"
            @click="copyStartCommand()"
          >
            <Check v-if="copied" class="text-emerald-400" />
            <Copy v-else />
          </Button>
        </div>
      </div>

      <DialogFooter class="flex-wrap justify-between gap-2 sm:justify-between">
        <div class="flex items-center gap-2">
          <Button size="sm" variant="ghost" @click="handleDismiss()">
            {{ $t('page.daemon.disconnectStay') }}
          </Button>
          <Button size="sm" variant="outline" @click="handleOpenSetup()">
            {{ $t('page.daemon.disconnectOpenSetup') }}
          </Button>
        </div>
        <Button
          size="sm"
          :disabled="daemon.isProbing.value"
          @click="handleRetryNow()"
        >
          <RefreshCw
            data-icon="inline-start"
            :class="[daemon.isProbing.value && 'animate-spin']"
          />
          <span>{{ $t('page.overview.retryCheck') }}</span>
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
