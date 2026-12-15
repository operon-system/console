<script setup lang="ts">
import type { ClientOs } from '#/utils/platform';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  Separator,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';

import { AlertCircle, Check, Copy, Terminal } from '@lucide/vue';

import { $t } from '#/locales';
import { detectClientOs } from '#/utils/platform';
import { handleSpotlightMove } from '#/utils/spotlight';

export type InstallPlatform = 'unix' | 'windows';
export type CopyStatus = 'copied' | 'failed' | 'idle';

const props = defineProps<{
  clientOs?: ClientOs;
  commands: Record<InstallPlatform, string>;
  copyStatus: CopyStatus;
}>();

const emit = defineEmits<{
  copy: [command: string];
}>();

const resolvedOs = computed<ClientOs>(() => props.clientOs ?? detectClientOs());

const activeTab = ref<InstallPlatform>(
  resolvedOs.value === 'windows' ? 'windows' : 'unix',
);
const activeCommand = computed(() => props.commands[activeTab.value]);
const typedCommand = ref(activeCommand.value);
let typingTimer: ReturnType<typeof setInterval> | undefined;

const platformTabs = computed(() => {
  const unixLabel =
    resolvedOs.value === 'linux'
      ? $t('landing.tabLinuxFirst')
      : $t('landing.tabUnix');
  const winTab = {
    key: 'windows' as const,
    label: $t('landing.tabWindows'),
    prompt: '>',
  };
  const unixTab = {
    key: 'unix' as const,
    label: unixLabel,
    prompt: '$',
  };
  return resolvedOs.value === 'windows' ? [winTab, unixTab] : [unixTab, winTab];
});

function clearTypingTimer() {
  if (typingTimer) {
    clearInterval(typingTimer);
    typingTimer = undefined;
  }
}

function startTypewriter(fullText: string) {
  clearTypingTimer();
  if (
    typeof window === 'undefined' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    typedCommand.value = fullText;
    return;
  }

  let index = 0;
  typedCommand.value = '';
  typingTimer = setInterval(() => {
    index += 1;
    typedCommand.value = fullText.slice(0, index);
    if (index >= fullText.length) {
      clearTypingTimer();
    }
  }, 16);
}

onMounted(() => {
  startTypewriter(activeCommand.value);
});

watch(activeCommand, (nextCommand) => {
  startTypewriter(nextCommand);
});

onBeforeUnmount(() => {
  clearTypingTimer();
});

const copyButtonLabel = computed(() => {
  if (props.copyStatus === 'copied') {
    return $t('landing.copiedLabel');
  }
  if (props.copyStatus === 'failed') {
    return $t('landing.copyFailedLabel');
  }
  return $t('landing.copyLabel');
});

const quickCommands = computed(() => [
  { cmd: '$ opn web', comment: $t('landing.termLine1') },
  { cmd: '$ opn desk', comment: $t('landing.termLine2') },
  { cmd: '$ opn mcp', comment: $t('landing.termLine3') },
  { cmd: '$ opn browser launch work', comment: $t('landing.termLine4') },
]);
</script>

<template>
  <Card
    id="quickstart-cli"
    class="landing-terminal-frame landing-spotlight-card scroll-mt-24"
    @mousemove="handleSpotlightMove"
  >
    <CardHeader class="flex flex-row items-center justify-between gap-2 pb-3">
      <CardTitle class="flex items-center gap-2 text-xs font-medium">
        <Terminal class="size-4 text-primary" />
        <span>{{ $t('landing.terminalTitle') }}</span>
      </CardTitle>
      <Badge variant="secondary">{{ $t('landing.terminalCallout') }}</Badge>
    </CardHeader>

    <CardContent class="flex flex-col gap-4">
      <Tabs v-model="activeTab" class="flex flex-col gap-3">
        <div class="flex items-center justify-between gap-2">
          <TabsList class="grid w-full max-w-[230px] grid-cols-2">
            <TabsTrigger
              v-for="tab in platformTabs"
              :key="tab.key"
              :value="tab.key"
            >
              {{ tab.label }}
            </TabsTrigger>
          </TabsList>

          <Button
            size="sm"
            variant="secondary"
            :aria-label="$t('landing.copyAria')"
            @click="emit('copy', activeCommand)"
          >
            <Check
              v-if="props.copyStatus === 'copied'"
              data-icon="inline-start"
            />
            <AlertCircle
              v-else-if="props.copyStatus === 'failed'"
              data-icon="inline-start"
            />
            <Copy v-else data-icon="inline-start" />
            <span>{{ copyButtonLabel }}</span>
          </Button>
        </div>

        <TabsContent
          v-for="tab in platformTabs"
          :key="tab.key"
          :value="tab.key"
        >
          <button
            type="button"
            :aria-label="$t('landing.copyAria')"
            class="flex w-full cursor-pointer items-center gap-2 overflow-x-auto rounded-lg bg-muted/60 px-3.5 py-3 text-left font-mono text-xs text-foreground transition-colors hover:bg-muted/80"
            @click="emit('copy', props.commands[tab.key])"
          >
            <span class="shrink-0 text-primary">{{ tab.prompt }}</span>
            <code class="whitespace-nowrap">
              {{ typedCommand }}<span class="landing-terminal-cursor"></span>
            </code>
          </button>
        </TabsContent>
      </Tabs>

      <Separator />

      <div class="flex flex-col gap-1 font-mono text-xs">
        <div
          v-for="(item, idx) in quickCommands"
          :key="item.cmd"
          class="landing-interactive-row landing-terminal-line flex flex-wrap items-baseline justify-between gap-2 px-2 py-1.5"
          :style="{ animationDelay: `${260 + idx * 110}ms` }"
        >
          <span class="text-foreground">{{ item.cmd }}</span>
          <span class="text-[11px] text-muted-foreground">
            # {{ item.comment }}
          </span>
        </div>
      </div>
    </CardContent>

    <CardFooter class="pt-0">
      <p class="text-xs text-muted-foreground">
        {{ $t('landing.termFootnote') }}
      </p>
    </CardFooter>
  </Card>
</template>
