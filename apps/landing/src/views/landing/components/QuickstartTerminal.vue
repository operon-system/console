<script setup lang="ts">
import type { ClientOs } from '#/utils/platform';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import {
  Badge,
  Button,
  CardContent,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';

import { AlertCircle, Check, Copy, Terminal } from '@lucide/vue';

import SpotlightCard from '#/components/SpotlightCard.vue';
import { $t } from '#/locales';
import { detectClientOs } from '#/utils/platform';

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
  resolvedOs.value === 'windows' || !props.commands.unix ? 'windows' : 'unix',
);
const activeCommand = computed(() => props.commands[activeTab.value]);
const typedCommand = ref(activeCommand.value);
const copiedSubCmd = ref<null | string>(null);
let typingTimer: ReturnType<typeof setInterval> | undefined;
let subCmdTimer: ReturnType<typeof setTimeout> | undefined;

const platformTabs = computed(() => {
  const unixLabel =
    resolvedOs.value === 'linux'
      ? $t('landing.tabLinuxFirst')
      : $t('landing.tabUnix');
  const winTab = {
    badge: $t('landing.termShellBadgeWindows'),
    hint: $t('landing.termShellHintWindows'),
    key: 'windows' as const,
    label: $t('landing.tabWindows'),
    prompt: 'PS>',
  };
  const unixTab = {
    badge: $t('landing.termShellBadgeUnix'),
    hint: $t('landing.termShellHintUnix'),
    key: 'unix' as const,
    label: unixLabel,
    prompt: '$',
  };
  return props.commands.unix && resolvedOs.value !== 'windows'
    ? [unixTab, winTab]
    : [winTab, unixTab];
});

const activeTabMeta = computed(
  () =>
    platformTabs.value.find((tab) => tab.key === activeTab.value) ??
    platformTabs.value[0],
);

function clearTypingTimer() {
  if (typingTimer) {
    clearInterval(typingTimer);
    typingTimer = undefined;
  }
}

function startTypewriter(fullText: string) {
  clearTypingTimer();
  if (
    !fullText ||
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

watch(
  () => props.clientOs,
  (nextOs) => {
    if (!nextOs) return;
    activeTab.value =
      nextOs === 'windows' || !props.commands.unix ? 'windows' : 'unix';
  },
);

watch(activeCommand, (nextCommand) => {
  startTypewriter(nextCommand);
});

onBeforeUnmount(() => {
  clearTypingTimer();
  if (subCmdTimer) {
    clearTimeout(subCmdTimer);
  }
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
  { cmd: 'opn setup', comment: $t('landing.termLine1') },
  { cmd: 'opn doctor', comment: $t('landing.termLine2') },
  { cmd: 'opn web', comment: $t('landing.termLine3') },
  { cmd: 'opn desk', comment: $t('landing.termLine4') },
]);

function copyQuickCommand(cmd: string) {
  emit('copy', cmd);
  copiedSubCmd.value = cmd;
  if (subCmdTimer) {
    clearTimeout(subCmdTimer);
  }
  subCmdTimer = setTimeout(() => {
    copiedSubCmd.value = null;
  }, 1600);
}
</script>

<template>
  <SpotlightCard
    id="quickstart-cli"
    data-testid="quickstart-terminal"
    class="landing-terminal-frame min-w-0 scroll-mt-24 gap-0 bg-card/85 py-0 text-left backdrop-blur-md"
    glow-color="neutral"
    outer-glow
  >
    <CardContent class="flex min-w-0 flex-col gap-3 p-3.5 sm:p-4">
      <Tabs v-model="activeTab" class="flex min-w-0 flex-col gap-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2.5">
            <TabsList class="inline-flex h-auto min-h-8 w-auto p-0.5">
              <TabsTrigger
                v-for="tab in platformTabs"
                :key="tab.key"
                :value="tab.key"
                :data-testid="`quickstart-tab-${tab.key}`"
                class="h-7 px-3 text-xs whitespace-nowrap"
              >
                {{ tab.label }}
              </TabsTrigger>
            </TabsList>

            <Badge
              v-if="activeTabMeta"
              variant="outline"
              class="hidden gap-1.5 font-mono text-[11px] font-normal text-muted-foreground sm:inline-flex"
            >
              <Terminal class="size-3 text-primary" />
              <span>{{ activeTabMeta.badge }}</span>
            </Badge>
          </div>

          <Button
            v-if="activeCommand"
            size="sm"
            variant="secondary"
            data-testid="quickstart-copy-btn"
            :aria-label="$t('landing.copyAria')"
            class="h-8 text-xs"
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

        <div class="grid min-w-0 grid-cols-1">
          <TabsContent
            v-for="tab in platformTabs"
            :key="tab.key"
            :value="tab.key"
            :data-testid="`quickstart-panel-${tab.key}`"
            force-mount
            :inert="activeTab !== tab.key || undefined"
            class="landing-tab-stack col-start-1 row-start-1 mt-0 min-w-0 transition-opacity duration-200 data-[state=active]:z-10 data-[state=active]:opacity-100 data-[state=inactive]:pointer-events-none data-[state=inactive]:invisible data-[state=inactive]:opacity-0"
          >
            <div
              v-if="props.commands[tab.key]"
              class="flex min-w-0 flex-col gap-2"
            >
              <button
                type="button"
                :data-testid="`quickstart-command-btn-${tab.key}`"
                :aria-label="$t('landing.copyAria')"
                class="flex w-full min-w-0 max-w-full cursor-pointer items-center gap-2 overflow-x-auto rounded-lg border border-border/70 bg-muted/60 px-3.5 py-2.5 text-left font-mono text-xs text-foreground transition-colors hover:border-primary/40 hover:bg-muted/80"
                @click="emit('copy', props.commands[tab.key])"
              >
                <span class="shrink-0 text-primary">{{ tab.prompt }}</span>
                <code class="whitespace-nowrap">
                  {{ typedCommand
                  }}<span class="landing-terminal-cursor"></span>
                </code>
              </button>
              <p class="px-1 text-[11px] leading-relaxed text-muted-foreground">
                {{ tab.hint }}
              </p>
            </div>
            <div
              v-else
              class="rounded-lg border border-dashed border-border/70 bg-muted/30 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground"
            >
              {{ tab.hint }}
            </div>
          </TabsContent>
        </div>
      </Tabs>

      <div
        class="grid min-w-0 grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-4"
      >
        <button
          v-for="(item, idx) in quickCommands"
          :key="item.cmd"
          type="button"
          :data-testid="`quickstart-quick-cmd-${idx + 1}`"
          :title="item.comment"
          :style="{ animationDelay: `${220 + idx * 80}ms` }"
          class="landing-interactive-row landing-terminal-line group flex min-w-0 flex-col gap-0.5 overflow-hidden rounded-lg border border-border/50 bg-background/50 px-2.5 py-2 text-left transition-colors hover:border-primary/40 hover:bg-muted/50"
          @click="copyQuickCommand(item.cmd)"
        >
          <div
            class="flex min-w-0 items-center justify-between gap-1.5 font-mono text-[11px]"
          >
            <span class="truncate text-foreground">$ {{ item.cmd }}</span>
            <Check
              v-if="copiedSubCmd === item.cmd"
              class="size-3 shrink-0 text-primary"
            />
            <Copy
              v-else
              class="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
            />
          </div>
          <span class="truncate text-[11px] text-muted-foreground">
            {{ item.comment }}
          </span>
        </button>
      </div>
    </CardContent>
  </SpotlightCard>
</template>
