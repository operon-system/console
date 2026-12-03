<script lang="ts" setup>
import type { ProcessSummary } from '@operon/kernel';

import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { useAsyncAction } from '@operon/common-ui';
import { useBackgroundTasks, useDaemonHeartbeat } from '@operon/kernel';

import {
  Badge,
  Button,
  Card,
  CardContent,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@operon-core/shadcn-ui';

import {
  Activity,
  CheckCircle2,
  CirclePause,
  Cpu,
  ExternalLink,
  Globe,
  Loader2,
  RefreshCw,
  Server,
  Square,
  Trash2,
  XCircle,
} from '@lucide/vue';

import { $t } from '#/locales';

defineOptions({ name: 'BackgroundTasksSheet' });

const router = useRouter();
const daemon = useDaemonHeartbeat({ autoStart: false });
const tasks = useBackgroundTasks({ autoStart: false });
const { executeAction } = useAsyncAction();

const nowMs = ref(Date.now());
let ticker: null | ReturnType<typeof setInterval> = null;

watch(
  () => tasks.drawerOpen.value && tasks.runningCount.value > 0,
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

function formatMemoryUsage(): string {
  const m = tasks.metrics.value;
  if (!m || m.memoryTotal <= 0) return '—';
  const usedGb = (m.memoryTotal - m.memoryFree) / 1024 ** 3;
  const totalGb = m.memoryTotal / 1024 ** 3;
  return `${usedGb.toFixed(1)} / ${totalGb.toFixed(1)} GB`;
}

function inspectProcess(proc: ProcessSummary) {
  tasks.drawerOpen.value = false;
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
    tracking: { action: 'killProcess', view: 'BackgroundTasksSheet' },
  });
}

async function handleRemoveProcess(proc: ProcessSummary) {
  await executeAction(() => tasks.killProcess(proc.runId), {
    errorFallback: $t('page.backgroundTasks.clearFailed'),
    tracking: { action: 'removeProcess', view: 'BackgroundTasksSheet' },
  });
}

async function handleClearFinished() {
  await executeAction(() => tasks.clearFinished(), {
    errorFallback: $t('page.backgroundTasks.clearFailed'),
    tracking: { action: 'clearFinished', view: 'BackgroundTasksSheet' },
  });
}

async function handleKillBrowsers() {
  await executeAction(() => tasks.killAllBrowsers(), {
    errorFallback: $t('page.backgroundTasks.killFailed'),
    success: $t('page.backgroundTasks.browsersKilled'),
    tracking: { action: 'killAllBrowsers', view: 'BackgroundTasksSheet' },
  });
}
</script>

<template>
  <Sheet v-model:open="tasks.drawerOpen.value">
    <SheetContent
      side="right"
      class="flex w-full flex-col gap-0 p-0 sm:max-w-lg"
    >
      <SheetHeader class="border-b px-5 py-4 pr-12">
        <div class="flex items-center justify-between gap-2">
          <SheetTitle class="flex items-center gap-2">
            <Activity class="size-4 text-primary" />
            <span>{{ $t('page.backgroundTasks.title') }}</span>
          </SheetTitle>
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
        <SheetDescription>
          {{ $t('page.backgroundTasks.description') }}
        </SheetDescription>
      </SheetHeader>

      <div class="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
        <!-- Daemon & Background Services -->
        <div class="flex flex-col gap-2">
          <h3
            class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
          >
            {{ $t('page.backgroundTasks.servicesTitle') }}
          </h3>

          <Card class="gap-0 py-0 shadow-none">
            <CardContent class="flex flex-col gap-2.5 p-3">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <Server class="size-4 shrink-0 text-primary" />
                  <span class="text-sm font-medium">
                    {{ $t('page.backgroundTasks.daemonService') }}
                  </span>
                  <Badge
                    v-if="daemon.health.value?.version"
                    variant="outline"
                    class="font-mono"
                  >
                    v{{ daemon.health.value.version }}
                  </Badge>
                </div>
                <Badge
                  :variant="
                    daemon.status.value === 'healthy' ? 'default' : 'secondary'
                  "
                >
                  {{
                    daemon.status.value === 'healthy'
                      ? $t('page.overview.daemonHealthy')
                      : $t('page.overview.daemonOffline')
                  }}
                </Badge>
              </div>

              <div
                v-if="tasks.metrics.value"
                class="flex flex-wrap items-center gap-3 text-xs text-muted-foreground tabular-nums"
              >
                <span class="inline-flex items-center gap-1">
                  <Cpu class="size-3.5" />
                  CPU {{ tasks.metrics.value.cpuUsage.toFixed(0) }}%
                </span>
                <span>RAM {{ formatMemoryUsage() }}</span>
              </div>

              <Separator />

              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <Globe class="size-4 shrink-0 text-muted-foreground" />
                  <div class="flex flex-col">
                    <span class="text-sm font-medium">
                      {{ $t('page.backgroundTasks.browserService') }}
                    </span>
                    <span class="text-xs text-muted-foreground tabular-nums">
                      {{
                        $t('page.backgroundTasks.browserCount', {
                          count: tasks.activeRunners.value,
                        })
                      }}
                    </span>
                  </div>
                </div>
                <Button
                  v-if="tasks.activeRunners.value > 0"
                  size="xs"
                  variant="destructive"
                  :disabled="tasks.killingBrowsers.value"
                  @click="handleKillBrowsers()"
                >
                  <Square data-icon="inline-start" />
                  <span>{{ $t('page.backgroundTasks.killAll') }}</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        <Separator />

        <!-- Managed Background Processes -->
        <div class="flex flex-col gap-2">
          <div class="flex items-center justify-between gap-2">
            <h3
              class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
            >
              {{ $t('page.backgroundTasks.processesTitle') }}
            </h3>
            <div class="flex items-center gap-1.5">
              <Badge
                v-if="tasks.runningCount.value > 0"
                variant="secondary"
                class="tabular-nums"
              >
                {{ tasks.runningCount.value }}
                {{ $t('page.backgroundTasks.runningSuffix') }}
              </Badge>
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
            </div>
          </div>

          <div v-if="sortedProcesses.length > 0" class="flex flex-col gap-2">
            <Card
              v-for="proc in sortedProcesses"
              :key="proc.runId"
              class="gap-0 py-0 shadow-none"
            >
              <CardContent class="flex flex-col gap-2 p-3">
                <div class="flex items-start justify-between gap-2">
                  <div class="flex min-w-0 items-center gap-2">
                    <Loader2
                      v-if="proc.status === 'running'"
                      class="size-4 shrink-0 animate-spin text-primary"
                    />
                    <CheckCircle2
                      v-else-if="proc.status === 'succeeded'"
                      class="size-4 shrink-0 text-success"
                    />
                    <XCircle
                      v-else-if="proc.status === 'failed'"
                      class="size-4 shrink-0 text-destructive"
                    />
                    <CirclePause
                      v-else
                      class="size-4 shrink-0 text-warning"
                    />
                    <span class="truncate text-sm font-medium">
                      {{ proc.label }}
                    </span>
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

                  <div class="flex items-center gap-1.5">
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

          <Empty v-else class="border py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Activity />
              </EmptyMedia>
              <EmptyTitle>
                {{ $t('page.backgroundTasks.emptyTitle') }}
              </EmptyTitle>
              <EmptyDescription>
                {{ $t('page.backgroundTasks.emptyDesc') }}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </div>
      </div>
    </SheetContent>
  </Sheet>
</template>
