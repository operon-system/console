<script lang="ts" setup>
import type { WorkflowSchema } from '../api/ci-logs';

import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Separator,
  Task,
  TaskContent,
  TaskTrigger,
} from '@operon-core/shadcn-ui';

import { ChevronDown, CirclePlay, Play } from '@lucide/vue';

import { $t } from '../locales';

defineOptions({ name: 'WorkflowSchemaDialog' });

defineProps<{
  canRun?: boolean;
  disabled?: boolean;
  workflow: null | WorkflowSchema;
}>();

const emit = defineEmits<{
  runJob: [payload: { jobId: string; workflowId: string }];
}>();

const open = defineModel<boolean>('open', { default: false });

function isJobRunnable(job: WorkflowSchema['jobs'][number]): boolean {
  return Boolean(job.localSuite || job.steps.some((s) => s.localRunnable));
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
      <template v-if="workflow">
        <DialogHeader>
          <div class="flex flex-wrap items-center gap-2">
            <DialogTitle>{{ workflow.name }}</DialogTitle>
            <Badge variant="outline" class="uppercase">
              {{ workflow.category }}
            </Badge>
          </div>
          <DialogDescription class="flex flex-wrap items-center gap-2">
            <span class="font-mono text-xs">{{ workflow.file }}</span>
            <Badge
              v-for="trigger in workflow.triggers"
              :key="trigger"
              variant="secondary"
            >
              {{ trigger }}
            </Badge>
          </DialogDescription>
        </DialogHeader>

        <div class="flex flex-col gap-3">
          <Task v-for="job in workflow.jobs" :key="job.id" default-open>
            <div class="rounded-lg border bg-card">
              <div
                class="flex w-full items-center justify-between gap-3 px-4 py-2.5"
              >
                <TaskTrigger
                  :title="job.name"
                  class="flex min-w-0 flex-1 items-center text-left"
                >
                  <button
                    type="button"
                    class="group flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                  >
                    <CirclePlay class="size-4 shrink-0 text-primary" />
                    <span class="truncate text-sm font-medium">
                      {{ job.name }}
                    </span>
                    <Badge variant="outline" class="shrink-0 font-mono">
                      {{ job.runsOn }}
                    </Badge>
                    <Badge
                      v-if="job.workingDirectory"
                      variant="secondary"
                      class="hidden shrink-0 font-mono sm:inline-flex"
                    >
                      cwd: {{ job.workingDirectory }}
                    </Badge>
                    <ChevronDown
                      class="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180"
                    />
                  </button>
                </TaskTrigger>

                <Button
                  v-if="canRun && isJobRunnable(job)"
                  size="sm"
                  variant="outline"
                  :disabled="disabled"
                  @click.stop="
                    emit('runJob', {
                      jobId: job.id,
                      workflowId: workflow.id,
                    })
                  "
                >
                  <Play data-icon="inline-start" />
                  <span>{{ $t('actions.run_job_btn') }}</span>
                </Button>
              </div>

              <TaskContent class="px-4 pb-3">
                <Separator class="mb-2.5" />
                <div class="flex flex-col gap-2">
                  <div
                    v-for="wfStep in job.steps"
                    :key="wfStep.id"
                    class="flex flex-col gap-1 rounded-md border bg-muted/30 px-3 py-2"
                  >
                    <div
                      class="flex flex-wrap items-center justify-between gap-2"
                    >
                      <span class="text-xs font-medium">
                        {{ wfStep.name }}
                      </span>
                      <Badge
                        :variant="
                          wfStep.localRunnable ? 'secondary' : 'outline'
                        "
                      >
                        {{
                          wfStep.localRunnable
                            ? $t('actions.runnable_badge')
                            : $t('actions.ci_only_badge')
                        }}
                      </Badge>
                    </div>
                    <pre
                      v-if="wfStep.run"
                      class="overflow-x-auto font-mono text-xs whitespace-pre-wrap text-foreground/90"
                      >{{ wfStep.run }}</pre>
                    <p
                      v-else-if="wfStep.uses"
                      class="font-mono text-xs text-muted-foreground"
                    >
                      uses: {{ wfStep.uses }}
                    </p>
                  </div>
                </div>
              </TaskContent>
            </div>
          </Task>
        </div>
      </template>
    </DialogContent>
  </Dialog>
</template>
