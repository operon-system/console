<script lang="ts" setup>
import type {
  CiLineSeverity,
  CiLogLine,
  CiLogRun,
  CiStepBlock,
} from '../utils/ci-log-parser';

import { computed, ref } from 'vue';

import {
  Badge,
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Separator,
  Shimmer,
  StackTrace,
  StackTraceActions,
  StackTraceContent,
  StackTraceCopyButton,
  StackTraceError,
  StackTraceErrorMessage,
  StackTraceErrorType,
  StackTraceExpandButton,
  StackTraceFrames,
  StackTraceHeader,
  Task,
  TaskContent,
  TaskTrigger,
  Terminal,
  TerminalActions,
  TerminalContent,
  TerminalCopyButton,
  TerminalHeader,
  TerminalStatus,
  TerminalTitle,
} from '@operon-core/shadcn-ui';

import {
  ChevronDown,
  Maximize2,
  Minimize2,
  Terminal as TerminalIcon,
} from '@lucide/vue';

import { $t } from '../locales';
import { displayStepDuration } from '../utils/ci-formatters';
import {
  extractErrorTrace,
  splitHighlightSegments,
} from '../utils/ci-log-parser';
import RunStatusIcon from './RunStatusIcon.vue';

defineOptions({ name: 'RunStepList' });

const props = defineProps<{
  activeJob: CiLogRun;
  hasActiveFilter: boolean;
  nowMs: number;
  searchMatcher: null | RegExp;
  steps: Array<{ filteredLines: CiLogLine[]; step: CiStepBlock }>;
}>();

const STACK_FRAME_LINE_RE = /\bat\s+/m;
const MAX_FILTERED_LINES = 500;

const openSteps = ref<Record<string, boolean>>({});
const expandedTerminals = ref<Record<string, boolean>>({});
const expandedFilteredSteps = ref<Record<string, boolean>>({});

function isStepOpen(stepName: string, status: CiStepBlock['status']) {
  if (props.hasActiveFilter) return true;
  if (stepName in openSteps.value) {
    return Boolean(openSteps.value[stepName]);
  }
  return status === 'fail' || status === 'running';
}

function setStepOpen(stepName: string, open: boolean) {
  openSteps.value = { ...openSteps.value, [stepName]: open };
}

function lineSeverityClass(severity: CiLineSeverity): string {
  switch (severity) {
    case 'error': {
      return 'bg-destructive/15 text-destructive';
    }
    case 'pass': {
      return 'text-success';
    }
    case 'warn': {
      return 'bg-warning/15 text-warning';
    }
    default: {
      return 'text-zinc-200';
    }
  }
}

const preparedSteps = computed(() =>
  props.steps.map(({ filteredLines, step }) => {
    const errorTrace =
      step.status === 'fail' ? extractErrorTrace(step.lines) : '';
    return {
      errorTrace,
      filteredLines,
      hasFrames:
        Boolean(errorTrace) && STACK_FRAME_LINE_RE.test(errorTrace),
      outputText: filteredLines.map((line) => line.text).join('\n'),
      step,
    };
  }),
);

function visibleFilteredLines(
  stepName: string,
  lines: CiLogLine[],
): CiLogLine[] {
  if (
    expandedFilteredSteps.value[stepName] ||
    lines.length <= MAX_FILTERED_LINES
  ) {
    return lines;
  }
  return lines.slice(-MAX_FILTERED_LINES);
}
</script>

<template>
  <div v-if="preparedSteps.length > 0" class="flex flex-col gap-3">
    <Task
      v-for="{ step, filteredLines, outputText, errorTrace, hasFrames } in preparedSteps"
      :key="step.name"
      :open="isStepOpen(step.name, step.status)"
      @update:open="(open) => setStepOpen(step.name, open)"
    >
      <div class="rounded-lg border bg-card">
        <TaskTrigger
          :title="step.name"
          class="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
        >
          <button
            type="button"
            class="group flex w-full cursor-pointer items-center justify-between gap-3 text-left"
          >
            <div class="flex min-w-0 items-center gap-2.5">
              <RunStatusIcon :status="step.status" />
              <span class="truncate text-sm font-medium">
                {{ step.name }}
              </span>
              <span
                class="hidden truncate font-mono text-xs text-muted-foreground md:inline"
              >
                {{ step.command }}
              </span>
            </div>

            <div class="flex shrink-0 items-center gap-2">
              <Badge
                v-if="step.errorCount > 0"
                variant="destructive"
                class="tabular-nums"
              >
                {{ $t('actions.step_err', { count: step.errorCount }) }}
              </Badge>
              <Badge
                v-if="step.warnCount > 0"
                variant="secondary"
                class="tabular-nums"
              >
                {{ $t('actions.step_warn', { count: step.warnCount }) }}
              </Badge>
              <span
                class="text-xs text-muted-foreground tabular-nums"
                :class="[
                  step.status === 'running' && 'font-medium text-primary',
                ]"
              >
                {{ displayStepDuration(step, activeJob, nowMs) }}
              </span>
              <ChevronDown
                class="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180"
              />
            </div>
          </button>
        </TaskTrigger>

        <TaskContent class="px-4 pb-4">
          <Separator class="mb-3" />
          <div class="flex flex-col gap-3">
            <StackTrace
              v-if="errorTrace"
              :trace="errorTrace"
              default-open
            >
              <StackTraceHeader>
                <StackTraceError>
                  <StackTraceErrorType />
                  <StackTraceErrorMessage />
                </StackTraceError>
                <StackTraceActions>
                  <StackTraceCopyButton />
                  <StackTraceExpandButton />
                </StackTraceActions>
              </StackTraceHeader>
              <StackTraceContent :max-height="260">
                <StackTraceFrames v-if="hasFrames" />
                <pre
                  v-else
                  class="p-3 text-xs leading-5 break-words whitespace-pre-wrap text-foreground/90"
                  >{{ errorTrace }}</pre>
              </StackTraceContent>
            </StackTrace>

            <Terminal
              v-if="filteredLines.length > 0"
              :output="outputText"
              :is-streaming="step.status === 'running'"
              :auto-scroll="step.status === 'running'"
            >
              <TerminalHeader>
                <TerminalTitle class="min-w-0 truncate text-xs">
                  <span class="truncate">{{ step.command }}</span>
                </TerminalTitle>
                <div class="flex shrink-0 items-center gap-1.5">
                  <TerminalStatus>
                    <Shimmer class="text-xs text-zinc-400">
                      {{ $t('actions.live_streaming') }}
                    </Shimmer>
                  </TerminalStatus>
                  <TerminalActions>
                    <Button
                      size="icon"
                      variant="ghost"
                      class="size-7 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                      :aria-label="
                        expandedTerminals[step.name]
                          ? $t('actions.collapse_output')
                          : $t('actions.expand_output')
                      "
                      @click="
                        expandedTerminals[step.name] =
                          !expandedTerminals[step.name]
                      "
                    >
                      <Minimize2 v-if="expandedTerminals[step.name]" />
                      <Maximize2 v-else />
                    </Button>
                    <TerminalCopyButton />
                  </TerminalActions>
                </div>
              </TerminalHeader>

              <TerminalContent
                v-if="searchMatcher || hasActiveFilter"
                class="p-3 font-mono text-xs leading-5"
                :class="[
                  expandedTerminals[step.name]
                    ? 'max-h-none'
                    : 'max-h-[42rem]',
                ]"
              >
                <div
                  v-if="
                    !expandedFilteredSteps[step.name] &&
                    filteredLines.length > MAX_FILTERED_LINES
                  "
                  class="mb-2 flex items-center justify-between gap-2 rounded border border-zinc-800 bg-zinc-900/80 px-2.5 py-1 text-xs text-zinc-400"
                >
                  <span class="tabular-nums">
                    {{
                      $t('actions.truncated_lines_hint', {
                        shown: MAX_FILTERED_LINES,
                        total: filteredLines.length,
                      })
                    }}
                  </span>
                  <Button
                    type="button"
                    variant="link"
                    size="xs"
                    class="h-auto p-0 text-zinc-200"
                    @click="expandedFilteredSteps[step.name] = true"
                  >
                    {{ $t('actions.show_all_lines') }}
                  </Button>
                </div>
                <div class="flex flex-col">
                  <div
                    v-for="line in visibleFilteredLines(
                      step.name,
                      filteredLines,
                    )"
                    :key="line.lineNo"
                    class="grid grid-cols-[48px_minmax(0,1fr)] gap-2 rounded px-1.5 py-0.5 hover:bg-zinc-900"
                    :class="[lineSeverityClass(line.severity)]"
                  >
                    <span
                      class="text-right text-zinc-500 select-none tabular-nums"
                    >
                      {{ line.lineNo }}
                    </span>
                    <span class="min-w-0 break-words whitespace-pre-wrap">
                      <template
                        v-for="(seg, sIdx) in splitHighlightSegments(
                          line.text,
                          searchMatcher,
                        )"
                        :key="sIdx"
                      >
                        <mark
                          v-if="seg.match"
                          class="rounded bg-primary/40 px-0.5 text-zinc-50"
                          >{{ seg.text }}</mark
                        >
                        <template v-else>{{ seg.text }}</template>
                      </template>
                    </span>
                  </div>
                </div>
              </TerminalContent>
              <TerminalContent
                v-else
                class="p-3 font-mono text-xs leading-5"
                :class="[
                  expandedTerminals[step.name]
                    ? 'max-h-none'
                    : 'max-h-[42rem]',
                ]"
              />
            </Terminal>

            <div
              v-else-if="step.status === 'running' && !hasActiveFilter"
              class="flex items-center justify-center rounded-md border border-dashed px-3 py-4"
            >
              <Shimmer class="text-xs text-muted-foreground">
                {{ $t('actions.waiting_step_output') }}
              </Shimmer>
            </div>

            <p
              v-else
              class="rounded-md border border-dashed px-3 py-4 text-center text-xs text-muted-foreground"
            >
              {{ $t('actions.no_matching_lines') }}
            </p>
          </div>
        </TaskContent>
      </div>
    </Task>
  </div>

  <Empty v-else class="border">
    <EmptyHeader>
      <EmptyMedia variant="icon">
        <TerminalIcon />
      </EmptyMedia>
      <EmptyTitle>{{ $t('actions.empty_title') }}</EmptyTitle>
      <EmptyDescription>
        {{ $t('actions.empty_desc') }}
      </EmptyDescription>
    </EmptyHeader>
  </Empty>
</template>
