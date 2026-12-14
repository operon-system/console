<script lang="ts" setup>
import type { CiSuiteTarget } from '../api/ci-logs';
import type { CiLogRun } from '../utils/ci-log-parser';

import {
  Badge,
  Queue,
  QueueItem,
  QueueItemContent,
  QueueItemDescription,
  QueueList,
  QueueSection,
  QueueSectionContent,
  QueueSectionLabel,
  QueueSectionTrigger,
} from '@operon-core/shadcn-ui';

import { CircleDashed, LayoutList } from '@lucide/vue';

import { $t } from '../locales';
import LiveElapsedText from './LiveElapsedText.vue';
import RunStatusIcon from './RunStatusIcon.vue';

defineOptions({ name: 'RunJobsSidebar' });

defineProps<{
  activeJobKey: string;
  ciOnlyJobs: ReadonlyArray<{ id: string; name: string }>;
  jobs: ReadonlyArray<CiLogRun>;
  summaryTabKey: string;
}>();

const emit = defineEmits<{
  'update:activeJobKey': [value: CiSuiteTarget | string];
}>();
</script>

<template>
  <Queue class="gap-1.5 p-2 shadow-none">
    <QueueList class="pr-0">
      <QueueItem
        class="w-full py-1.5"
        :class="[
          activeJobKey === summaryTabKey
            ? 'bg-accent text-accent-foreground hover:bg-accent'
            : '',
        ]"
      >
        <button
          type="button"
          class="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
          @click="emit('update:activeJobKey', summaryTabKey)"
        >
          <div class="flex items-center gap-2">
            <LayoutList class="text-primary size-4 shrink-0" />
            <QueueItemContent class="font-medium">
              {{ $t('actions.summary_nav') }}
            </QueueItemContent>
          </div>
          <Badge variant="secondary" class="tabular-nums">
            {{ jobs.length }}
          </Badge>
        </button>
      </QueueItem>
    </QueueList>

    <QueueSection default-open>
      <QueueSectionTrigger class="px-2.5 py-1.5">
        <QueueSectionLabel
          :count="jobs.length"
          :label="$t('actions.jobs_nav')"
        />
      </QueueSectionTrigger>
      <QueueSectionContent>
        <QueueList class="mt-1 pr-0">
          <QueueItem
            v-for="job in jobs"
            :key="job.suite"
            class="w-full py-1.5"
            :class="[
              activeJobKey === job.suite
                ? 'bg-accent text-accent-foreground hover:bg-accent'
                : '',
            ]"
          >
            <button
              type="button"
              class="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
              @click="emit('update:activeJobKey', job.suite)"
            >
              <div class="flex min-w-0 items-center gap-2">
                <RunStatusIcon :status="job.status" />
                <div class="flex min-w-0 flex-col">
                  <QueueItemContent class="truncate font-medium capitalize">
                    {{ job.suite }}
                  </QueueItemContent>
                  <QueueItemDescription class="text-xs tabular-nums">
                    {{ $t('actions.steps_count', { count: job.steps.length }) }}
                  </QueueItemDescription>
                </div>
              </div>
              <span class="text-muted-foreground shrink-0 text-xs tabular-nums">
                <LiveElapsedText
                  :running="job.status === 'running'"
                  :seconds="job.totalSeconds"
                  :started-at="job.timestamp"
                />
              </span>
            </button>
          </QueueItem>

          <QueueItem
            v-for="skippedJob in ciOnlyJobs"
            :key="skippedJob.id"
            class="w-full py-1.5 opacity-60"
          >
            <div class="flex w-full items-center justify-between gap-2">
              <div class="flex min-w-0 items-center gap-2">
                <CircleDashed class="text-muted-foreground size-4 shrink-0" />
                <QueueItemContent class="truncate text-xs">
                  {{ skippedJob.name }}
                </QueueItemContent>
              </div>
              <Badge variant="outline" class="shrink-0 text-xs">
                {{ $t('actions.ci_only_badge') }}
              </Badge>
            </div>
          </QueueItem>
        </QueueList>
      </QueueSectionContent>
    </QueueSection>
  </Queue>
</template>
