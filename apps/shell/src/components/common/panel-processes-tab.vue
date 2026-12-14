<script lang="ts" setup>
import type { ProcessSummary } from '@operon/kernel';

import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { EmptyState, useAsyncAction } from '@operon/common-ui';
import { useBackgroundTasks } from '@operon/kernel';

import {
  Badge,
  Button,
  Card,
  CardContent,
  OperonScrollbar,
  Spinner,
} from '@operon-core/shadcn-ui';

import {
  Activity,
  CheckCircle2,
  CirclePause,
  ExternalLink,
  Globe,
  RefreshCw,
  Square,
  Trash2,
  XCircle,
} from '@lucide/vue';

import { $t } from '#/locales';

defineOptions({ name: 'PanelProcessesTab' });

const router = useRouter();
const tasks = useBackgroundTasks({ autoStart: false });
const { executeAction } = useAsyncAction();

const nowMs = ref(Date.now());
let ticker: null | ReturnType<typeof setInterval> = null;

watch(
  () => tasks.runningCount.value > 0,
  (active) => {
    if (ticker) {
      clearInterval(ticker);
      ticker = null;
    }
    if (active) {
      nowMs.value = Date.now();
      ticker = setInterval(() => {
        nowMs.value = Date.now();
      }, 1000);
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  if (ticker) {
    clearInterval(ticker);
    ticker = null;
  }
});

const finishedCount = computed(
  () => tasks.processes.value.length - tasks.runningCount.value,
);

const sortedProcesses = computed<ProcessSummary[]>(() =>
  [...tasks.processes.value].toSorted((a, b) => {
    if (a.status === 'running' && b.status !== 'running') return -1;
    if (a.status !== 'running' && b.status === 'running') return 1;
    return b.startedAt.localeCompare(a.startedAt);
  }),
);

function formatDuration(proc: ProcessSummary): string {
  const startMs = Date.parse(proc.startedAt);
  if (Number.isNaN(startMs)) return '—';
  const endMs = proc.finishedAt ? Date.parse(proc.finishedAt) : nowMs.value;
  if (Number.isNaN(endMs)) return '—';
  const sec = Math.max(0, (endMs - startMs) / 1000);
  if (sec >= 60) {
    const mins = Math.floor(sec / 60);
    const rem = Math.round(sec % 60);
    return `${mins}m ${rem}s`;
  }
  return `${sec.toFixed(1)}s`;
}

function inspectProcess(proc: ProcessSummary) {
  if (proc.kind === 'ci') {
    void router.push({
      name: 'ActionsRunDetail',
      params: { runId: proc.runId },
    });
  }
}

async function handleKillProcess(proc: ProcessSummary) {
  await executeAction(() => tasks.killProcess(proc.runId), {
    errorFallback: $t('page.backgroundTasks.killFailed'),
    success: proc.pid
      ? $t('page.backgroundTasks.killedWithPid', {
          label: proc.label,
          pid: proc.pid,
        })
      : $t('page.backgroundTasks.killedLabel', { label: proc.label }),
    tracking: { action: 'killProcess', view: 'PanelProcessesTab' },
  });
}

async function handleRemoveProcess(proc: ProcessSummary) {
  await executeAction(() => tasks.killProcess(proc.runId), {
    errorFallback: $t('page.backgroundTasks.clearFailed'),
    tracking: { action: 'removeProcess', view: 'PanelProcessesTab' },
  });
}

async function handleClearFinished() {
  await executeAction(() => tasks.clearFinished(), {
    errorFallback: $t('page.backgroundTasks.clearFailed'),
    tracking: { action: 'clearFinished', view: 'PanelProcessesTab' },
  });
}

async function handleKillBrowsers() {
  await executeAction(() => tasks.killAllBrowsers(), {
    errorFallback: $t('page.backgroundTasks.killFailed'),
    success: $t('page.backgroundTasks.browsersKilled'),
    tracking: { action: 'killAllBrowsers', view: 'PanelProcessesTab' },
  });
}
</script>

<template>
  <div
    class="flex min-h-0 flex-1 flex-col overflow-hidden bg-background"
    data-testid="panel-tasks-tab"
  >
    <div
      class="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-sidebar/50 px-3 py-1.5"
    >
      <div class="flex items-center gap-3 text-xs">
        <span class="inline-flex items-center gap-1.5 text-muted-foreground">
          <Globe class="size-3.5" />
          <span>
            {{
              $t('page.backgroundTasks.browserCount', {
                count: tasks.activeRunners.value,
              })
            }}
          </span>
        </span>
        <Badge
          v-if="tasks.runningCount.value > 0"
          variant="secondary"
          class="tabular-nums"
        >
          {{ tasks.runningCount.value }}
          {{ $t('page.backgroundTasks.runningSuffix') }}
        </Badge>
      </div>

      <div class="flex items-center gap-1.5">
        <Button
          v-if="tasks.activeRunners.value > 0"
          size="xs"
          variant="destructive"
          :disabled="tasks.killingBrowsers.value"
          @click="handleKillBrowsers"
        >
          <Square data-icon="inline-start" />
          <span>{{ $t('page.backgroundTasks.killAll') }}</span>
        </Button>
        <Button
          v-if="finishedCount > 0"
          size="xs"
          variant="ghost"
          :disabled="tasks.loading.value"
          @click="handleClearFinished"
        >
          <Trash2 data-icon="inline-start" />
          <span>{{ $t('page.backgroundTasks.clearFinished') }}</span>
        </Button>
        <Button
          size="icon-xs"
          variant="ghost"
          :aria-label="$t('page.backgroundTasks.refresh')"
          :disabled="tasks.loading.value"
          @click="tasks.refresh(true)"
        >
          <RefreshCw :class="[tasks.loading.value && 'animate-spin']" />
        </Button>
      </div>
    </div>

    <OperonScrollbar class="min-h-0 flex-1 p-3" shadow shadow-border>
      <div v-if="sortedProcesses.length > 0" class="flex flex-col gap-2">
        <Card
          v-for="proc in sortedProcesses"
          :key="proc.runId"
          class="gap-0 py-0 shadow-none"
        >
          <CardContent class="flex flex-col gap-1.5 p-2.5">
            <div class="flex items-start justify-between gap-2">
              <div class="flex min-w-0 items-center gap-2">
                <Spinner
                  v-if="proc.status === 'running'"
                  class="shrink-0 text-primary"
                />
                <CheckCircle2
                  v-else-if="proc.status === 'succeeded'"
                  class="size-4 shrink-0 text-success"
                />
                <XCircle
                  v-else-if="proc.status === 'failed'"
                  class="size-4 shrink-0 text-destructive"
                />
                <CirclePause v-else class="size-4 shrink-0 text-warning" />
                <span class="truncate text-xs font-medium">{{
                  proc.label
                }}</span>
              </div>

              <div class="flex shrink-0 items-center gap-1.5">
                <Badge variant="outline" class="uppercase">
                  {{ proc.kind }}
                </Badge>
                <Badge
                  v-if="proc.pid"
                  variant="secondary"
                  class="font-mono tabular-nums"
                >
                  PID {{ proc.pid }}
                </Badge>
              </div>
            </div>

            <p class="truncate font-mono text-xs text-muted-foreground">
              {{ proc.command }}
            </p>

            <div class="flex items-center justify-between gap-2">
              <span class="text-xs text-muted-foreground tabular-nums">
                {{ formatDuration(proc) }} · {{ proc.status }}
              </span>

              <div class="flex items-center gap-1">
                <Button
                  v-if="proc.kind === 'ci'"
                  size="xs"
                  variant="outline"
                  @click="inspectProcess(proc)"
                >
                  <ExternalLink data-icon="inline-start" />
                  <span>{{ $t('page.backgroundTasks.inspect') }}</span>
                </Button>
                <Button
                  v-if="proc.status === 'running'"
                  size="xs"
                  variant="destructive"
                  :disabled="tasks.killingId.value === proc.runId"
                  @click="handleKillProcess(proc)"
                >
                  <Square data-icon="inline-start" />
                  <span>{{ $t('page.backgroundTasks.kill') }}</span>
                </Button>
                <Button
                  v-else
                  size="icon-xs"
                  variant="ghost"
                  class="text-muted-foreground hover:text-destructive"
                  :aria-label="$t('page.backgroundTasks.removeProcess')"
                  :disabled="tasks.killingId.value === proc.runId"
                  @click="handleRemoveProcess(proc)"
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <EmptyState
        v-else
        class="border py-6"
        :description="$t('page.backgroundTasks.emptyDesc')"
        :icon="Activity"
        :title="$t('page.backgroundTasks.emptyTitle')"
      />
    </OperonScrollbar>
  </div>
</template>
