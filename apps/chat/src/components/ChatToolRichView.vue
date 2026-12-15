<script setup lang="ts">
import { computed } from 'vue';

import {
  Badge,
  Button,
  InlineCitation,
  InlineCitationCard,
  InlineCitationCardBody,
  InlineCitationCardTrigger,
  InlineCitationSource,
  InlineCitationText,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  Plan,
  PlanAction,
  PlanContent,
  PlanDescription,
  PlanFooter,
  PlanHeader,
  PlanTitle,
  PlanTrigger,
  Queue,
  QueueItem,
  QueueItemContent,
  QueueItemDescription,
  QueueItemIndicator,
  QueueList,
  QueueSection,
  QueueSectionContent,
  QueueSectionLabel,
  QueueSectionTrigger,
  Source,
  Sources,
  SourcesContent,
  SourcesTrigger,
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
  TaskItem,
  TaskTrigger,
  Terminal,
  TerminalActions,
  TerminalContent,
  TerminalCopyButton,
  TerminalHeader,
  TerminalStatus,
  TerminalTitle,
  TestResults,
  TestResultsHeader,
  TestResultsProgress,
  TestResultsSummary,
} from '@operon-core/shadcn-ui';

import { Play } from '@lucide/vue';

import { $t } from '../locales';

const props = defineProps<{
  error?: string;
  parsedOutput?: unknown;
  rawContent: string;
  toolName: string;
}>();

const emit = defineEmits<{
  launchBrowser: [profileId: string];
  retryGateway: [];
}>();

const parsed = computed<null | Record<string, any>>(() => {
  if (
    props.parsedOutput &&
    typeof props.parsedOutput === 'object' &&
    !Array.isArray(props.parsedOutput)
  ) {
    return props.parsedOutput as Record<string, any>;
  }
  if (!props.rawContent) return null;
  try {
    return JSON.parse(props.rawContent) as Record<string, any>;
  } catch {
    return null;
  }
});

const browsersList = computed(() =>
  props.toolName === 'list_browser_profiles' &&
  Array.isArray(parsed.value?.profiles)
    ? (parsed.value.profiles as Array<Record<string, any>>)
    : [],
);

const tasksList = computed(() =>
  props.toolName === 'list_tasks' && Array.isArray(parsed.value?.tasks)
    ? (parsed.value.tasks as Array<Record<string, any>>)
    : [],
);

const ciFiles = computed(() =>
  props.toolName === 'inspect_ci_runs' && Array.isArray(parsed.value?.files)
    ? (parsed.value.files as Array<Record<string, any>>)
    : [],
);

const ciRunningCount = computed(() =>
  props.toolName === 'inspect_ci_runs' &&
  Array.isArray(parsed.value?.runningSuites)
    ? parsed.value.runningSuites.length
    : 0,
);

const gatewayUnreachable = computed(
  () =>
    props.toolName === 'inspect_gateway_health' &&
    parsed.value?.reachable === false,
);

const gatewayReachableTerminal = computed(() => {
  if (props.toolName !== 'inspect_gateway_health' || !parsed.value?.reachable) {
    return '';
  }
  const h = parsed.value.health ?? {};
  const m = parsed.value.metrics ?? {};
  return [
    `$ opn gateway status --port ${parsed.value.port ?? 8765}`,
    `status: ${h.status ?? 'ok'} | version: ${h.version ?? 'dev'}`,
    `active_runners: ${m.activeRunners ?? 0} | cpu: ${typeof m.cpuUsage === 'number' ? `${m.cpuUsage.toFixed(1)}%` : 'n/a'}`,
  ].join('\n');
});
</script>

<template>
  <div class="flex flex-col gap-2.5">
    <StackTrace v-if="error" :trace="error" :default-open="true">
      <StackTraceHeader>
        <StackTraceError>
          <StackTraceErrorType>
            {{ $t('chat.executionError') }}
          </StackTraceErrorType>
          <StackTraceErrorMessage>{{ error }}</StackTraceErrorMessage>
        </StackTraceError>
        <StackTraceActions>
          <StackTraceCopyButton />
          <StackTraceExpandButton />
        </StackTraceActions>
      </StackTraceHeader>
      <StackTraceContent>
        <StackTraceFrames />
      </StackTraceContent>
    </StackTrace>

    <!-- Gateway Unreachable Recovery Plan + Citations -->
    <template v-else-if="gatewayUnreachable">
      <Plan :default-open="true">
        <PlanHeader>
          <div class="flex flex-col gap-1">
            <PlanTitle>{{ $t('chat.gatewayRecoveryTitle') }}</PlanTitle>
            <PlanDescription>
              {{
                $t('chat.gatewayRecoveryDesc', {
                  port: parsed?.port ?? 8765,
                })
              }}
            </PlanDescription>
          </div>
          <PlanTrigger />
        </PlanHeader>
        <PlanContent>
          <Terminal
            :auto-scroll="false"
            :output="`opn gateway start --port ${parsed?.port ?? 8765}`"
          >
            <TerminalHeader>
              <TerminalTitle>opn gateway start</TerminalTitle>
              <TerminalActions>
                <TerminalCopyButton />
              </TerminalActions>
            </TerminalHeader>
            <TerminalContent />
          </Terminal>
        </PlanContent>
        <PlanFooter>
          <PlanAction>
            <Button type="button" size="sm" @click="emit('retryGateway')">
              {{ $t('chat.retryHealthProbe') }}
            </Button>
          </PlanAction>
        </PlanFooter>
      </Plan>

      <div
        class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
      >
        <InlineCitation>
          <InlineCitationText>
            {{ $t('chat.referenceEndpoint') }}
          </InlineCitationText>
          <InlineCitationCard>
            <InlineCitationCardTrigger
              :sources="['http://127.0.0.1:8765/api/v1/health']"
            />
            <InlineCitationCardBody>
              <InlineCitationSource
                :description="$t('chat.gatewayHealthEndpointDesc')"
                :title="$t('chat.gatewayGatewayTitle')"
                url="http://127.0.0.1:8765/api/v1/health"
              />
            </InlineCitationCardBody>
          </InlineCitationCard>
        </InlineCitation>
      </div>
    </template>

    <!-- Gateway Reachable Live Terminal -->
    <Terminal
      v-else-if="gatewayReachableTerminal"
      :auto-scroll="false"
      :output="gatewayReachableTerminal"
    >
      <TerminalHeader>
        <TerminalTitle>opn gateway status</TerminalTitle>
        <div class="flex items-center gap-2">
          <TerminalStatus />
          <TerminalActions>
            <TerminalCopyButton />
          </TerminalActions>
        </div>
      </TerminalHeader>
      <TerminalContent />
    </Terminal>

    <!-- Browser Profiles Tree & Quick Launch -->
    <template v-else-if="browsersList.length > 0">
      <ItemGroup class="rounded-lg border border-border/60 bg-card/50 p-1.5">
        <Item v-for="prof in browsersList.slice(0, 6)" :key="String(prof.id)">
          <ItemContent>
            <ItemTitle>{{ prof.name || prof.id }}</ItemTitle>
            <ItemDescription>
              {{ prof.id }} · {{ prof.status || 'idle' }}
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <Button
              type="button"
              size="sm"
              variant="outline"
              @click="emit('launchBrowser', String(prof.id))"
            >
              <Play data-icon="inline-start" />
              {{ $t('chat.startAction') }}
            </Button>
          </ItemActions>
        </Item>
      </ItemGroup>
    </template>

    <!-- Isolated Tasks Queue -->
    <Queue v-else-if="tasksList.length > 0">
      <QueueSection :default-open="true">
        <QueueSectionTrigger>
          <QueueSectionLabel
            :count="tasksList.length"
            :label="$t('chat.tasksQueueLabel')"
          />
        </QueueSectionTrigger>
        <QueueSectionContent>
          <QueueList>
            <QueueItem v-for="t in tasksList.slice(0, 6)" :key="String(t.id)">
              <QueueItemIndicator :completed="t.status === 'done'" />
              <QueueItemContent :completed="t.status === 'done'">
                {{ t.title || t.id }}
                <QueueItemDescription v-if="t.browserName">
                  {{ t.browserName }} · {{ t.status }}
                </QueueItemDescription>
              </QueueItemContent>
            </QueueItem>
          </QueueList>
        </QueueSectionContent>
      </QueueSection>
    </Queue>

    <!-- CI / Actions Logs & Test Results -->
    <template v-else-if="props.toolName === 'inspect_ci_runs'">
      <TestResults
        :summary="{
          duration: 0,
          failed: 0,
          passed: ciFiles.length,
          skipped: ciRunningCount,
          total: ciFiles.length + ciRunningCount,
        }"
      >
        <TestResultsHeader>
          <TestResultsSummary />
          <Badge variant="outline">
            {{ $t('chat.ciActiveCount', { count: ciRunningCount }) }}
          </Badge>
        </TestResultsHeader>
        <TestResultsProgress />
      </TestResults>

      <Task v-if="ciFiles.length > 0" :default-open="false">
        <TaskTrigger :title="$t('chat.archivedCiLogsTitle')" />
        <TaskContent>
          <TaskItem v-for="(file, idx) in ciFiles.slice(0, 6)" :key="idx">
            {{ file.name || file.path || JSON.stringify(file) }}
          </TaskItem>
        </TaskContent>
      </Task>

      <Sources v-if="ciFiles.length > 0">
        <SourcesTrigger :count="Math.min(ciFiles.length, 3)" />
        <SourcesContent>
          <Source
            href="http://127.0.0.1:8765/api/v1/system/ci-logs"
            :title="$t('chat.gatewayCiLogsTitle')"
          />
        </SourcesContent>
      </Sources>
    </template>
  </div>
</template>
