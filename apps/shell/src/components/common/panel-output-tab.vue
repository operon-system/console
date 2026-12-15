<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

import { subscribeGatewayEvents, useKernel } from '@operon/kernel';

import {
  Terminal,
  TerminalActions,
  TerminalClearButton,
  TerminalContent,
  TerminalCopyButton,
  TerminalHeader,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';

import { $t } from '#/locales';

defineOptions({ name: 'PanelOutputTab' });

type OutputChannel = 'all' | 'browser' | 'driver' | 'process';

interface OutputEntry {
  channel: Exclude<OutputChannel, 'all'>;
  line: string;
}

const MAX_OUTPUT_ENTRIES = 500;
const kernel = useKernel();

const selectedChannel = ref<OutputChannel>('all');
const entries = ref<OutputEntry[]>([]);
let unsubscribe: (() => void) | null = null;

function classifyEventChannel(type: string): Exclude<OutputChannel, 'all'> {
  if (type.startsWith('driver')) return 'driver';
  if (type.startsWith('process')) return 'process';
  return 'browser';
}

function formatEventLine(
  rawType: string,
  payload: Record<string, unknown>,
): string {
  const ts = new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  let detail: string;
  if (typeof payload.message === 'string') {
    detail = payload.message;
  } else if (typeof payload.text === 'string') {
    detail = payload.text;
  } else {
    detail = JSON.stringify(payload);
  }
  return `[${ts}] [${rawType}] ${detail}`;
}

const filteredOutput = computed(() => {
  const list =
    selectedChannel.value === 'all'
      ? entries.value
      : entries.value.filter((item) => item.channel === selectedChannel.value);

  if (list.length === 0) {
    return $t('page.backgroundTasks.outputEmpty');
  }
  return list.map((item) => item.line).join('\n');
});

function clearOutput() {
  entries.value = [];
}

onMounted(() => {
  unsubscribe = subscribeGatewayEvents(kernel.api.gatewayPort || 8765, {
    onEvent: (event) => {
      const payload = event as Record<string, unknown>;
      const type = String(payload.type || 'event');
      const channel = classifyEventChannel(type);
      const next = [
        ...entries.value,
        { channel, line: formatEventLine(type, payload) },
      ];
      entries.value =
        next.length > MAX_OUTPUT_ENTRIES
          ? next.slice(-MAX_OUTPUT_ENTRIES)
          : next;
    },
  });
});

onBeforeUnmount(() => {
  unsubscribe?.();
  unsubscribe = null;
});
</script>

<template>
  <div
    class="flex min-h-0 flex-1 flex-col overflow-hidden"
    data-testid="panel-output-tab"
  >
    <Terminal
      :output="filteredOutput"
      class="min-h-0 flex-1 rounded-none border-0 bg-background text-foreground"
      @clear="clearOutput"
    >
      <TerminalHeader
        class="h-8 border-b border-border/60 bg-sidebar/50 px-2 py-0 text-foreground"
      >
        <ToggleGroup
          :model-value="selectedChannel"
          type="single"
          size="sm"
          class="gap-1"
          @update:model-value="
            (val) => {
              if (val) selectedChannel = val as OutputChannel;
            }
          "
        >
          <ToggleGroupItem value="all" class="h-6 px-2 text-xs">
            {{ $t('page.backgroundTasks.outputChannelAll') }}
          </ToggleGroupItem>
          <ToggleGroupItem value="browser" class="h-6 px-2 text-xs">
            {{ $t('page.backgroundTasks.outputChannelBrowser') }}
          </ToggleGroupItem>
          <ToggleGroupItem value="driver" class="h-6 px-2 text-xs">
            {{ $t('page.backgroundTasks.outputChannelDriver') }}
          </ToggleGroupItem>
          <ToggleGroupItem value="process" class="h-6 px-2 text-xs">
            {{ $t('page.backgroundTasks.outputChannelProcess') }}
          </ToggleGroupItem>
        </ToggleGroup>

        <TerminalActions>
          <TerminalCopyButton />
          <TerminalClearButton />
        </TerminalActions>
      </TerminalHeader>

      <TerminalContent
        class="max-h-none min-h-0 flex-1 p-3 text-xs leading-relaxed text-foreground"
      />
    </Terminal>
  </div>
</template>
