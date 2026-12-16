<script lang="ts" setup>
import type { AutomationRunDto } from '@operon/sdk';

import { ref } from 'vue';

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@operon-core/shadcn-ui';

import { CheckCircle2, ShieldAlert, XCircle } from '@lucide/vue';

import { $t } from '../locales';
import { useWorkflowsStore } from '../stores/workflows';

defineOptions({ name: 'WorkflowRunsPanel' });

const store = useWorkflowsStore();
const busyGateRunId = ref<null | string>(null);

function statusVariant(status: string) {
  switch (status) {
    case 'awaiting_approval': {
      return 'destructive';
    }
    case 'completed': {
      return 'default';
    }
    case 'failed': {
      return 'destructive';
    }
    default: {
      return 'secondary';
    }
  }
}

async function handleSelectRun(run: AutomationRunDto) {
  try {
    await store.inspectRun(run.id);
  } catch (error) {
    store.notify(
      'error',
      error instanceof Error ? error.message : String(error),
    );
  }
}

async function handleGateDecision(runId: string, decision: 'allow' | 'block') {
  busyGateRunId.value = runId;
  try {
    await store.approveRun(runId, decision);
    store.notify(
      decision === 'allow' ? 'success' : 'warning',
      decision === 'allow'
        ? $t('workflows.gateAllowedToast', { id: runId })
        : $t('workflows.gateBlockedToast', { id: runId }),
    );
  } catch (error) {
    store.notify(
      'error',
      error instanceof Error ? error.message : String(error),
    );
  } finally {
    busyGateRunId.value = null;
  }
}
</script>

<template>
  <div class="grid gap-4 lg:grid-cols-2">
    <Card class="border-border shadow-none">
      <CardHeader>
        <CardTitle class="text-base">
          {{ $t('workflows.runsTitle') }}
        </CardTitle>
        <CardDescription>
          {{ $t('workflows.runsDesc') }}
        </CardDescription>
      </CardHeader>
      <CardContent class="flex flex-col gap-2.5">
        <p v-if="store.runs.length === 0" class="text-muted-foreground text-sm">
          {{ $t('workflows.emptyRuns') }}
        </p>

        <div
          v-for="run in store.runs"
          :key="run.id"
          class="border-border hover:bg-muted/30 flex cursor-pointer flex-col gap-2 rounded-lg border p-3 transition-colors"
          @click="handleSelectRun(run)"
        >
          <div class="flex items-center justify-between gap-2">
            <div>
              <div class="text-sm font-medium">{{ run.name }}</div>
              <div class="text-muted-foreground font-mono text-xs">
                {{ run.id }}
              </div>
            </div>
            <Badge :variant="statusVariant(run.status)">
              {{ run.status }}
            </Badge>
          </div>

          <div
            v-if="run.status === 'awaiting_approval' && run.pendingGate"
            class="border-destructive/40 bg-destructive/10 flex flex-col gap-2 rounded border p-2.5 text-xs"
            @click.stop
          >
            <div class="flex items-center gap-1.5 font-semibold">
              <ShieldAlert class="text-destructive size-3.5" />
              {{ $t('workflows.pendingGateTitle') }}
            </div>
            <div>
              {{ run.pendingGate.stepLabel }} ·
              <span class="font-mono">{{ run.pendingGate.targetPreview }}</span>
            </div>
            <div class="flex gap-2">
              <Button
                :disabled="busyGateRunId === run.id"
                size="sm"
                @click="handleGateDecision(run.id, 'allow')"
              >
                <CheckCircle2 class="mr-1 size-3.5" />
                {{ $t('workflows.allowOnce') }}
              </Button>
              <Button
                :disabled="busyGateRunId === run.id"
                size="sm"
                variant="destructive"
                @click="handleGateDecision(run.id, 'block')"
              >
                <XCircle class="mr-1 size-3.5" />
                {{ $t('workflows.blockRun') }}
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>

    <Card class="border-border shadow-none">
      <CardHeader>
        <CardTitle class="text-base">
          {{ $t('workflows.logsTitle') }}
        </CardTitle>
        <CardDescription>
          {{ store.selectedRun?.id || $t('workflows.vaultHint') }}
        </CardDescription>
      </CardHeader>
      <CardContent class="flex flex-col gap-2">
        <p
          v-if="!store.selectedRun?.logs || store.selectedRun.logs.length === 0"
          class="text-muted-foreground text-sm"
        >
          {{ $t('workflows.noLogs') }}
        </p>
        <div
          v-for="entry in store.selectedRun?.logs ?? []"
          :key="entry.id"
          class="border-border bg-muted/20 flex items-start justify-between gap-2 rounded border px-2.5 py-1.5 font-mono text-xs"
        >
          <span>[{{ entry.logType }}] {{ entry.message }}</span>
        </div>
      </CardContent>
    </Card>
  </div>
</template>
