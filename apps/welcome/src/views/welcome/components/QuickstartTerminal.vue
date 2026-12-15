<script setup lang="ts">
import { computed, ref } from 'vue';

import {
  Badge,
  Button,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';

import { AlertCircle, Check, Copy, Terminal } from '@lucide/vue';

import { $t } from '#/locales';

export type InstallPlatform = 'unix' | 'windows';
export type CopyStatus = 'copied' | 'failed' | 'idle';

const props = defineProps<{
  commands: Record<InstallPlatform, string>;
  copyStatus: CopyStatus;
}>();

const emit = defineEmits<{
  copy: [command: string];
}>();

const isWindowsHost =
  typeof navigator !== 'undefined' &&
  navigator.userAgent.toLowerCase().includes('windows');

const activeTab = ref<InstallPlatform>(isWindowsHost ? 'windows' : 'unix');
const activeCommand = computed(() => props.commands[activeTab.value]);

const copyButtonLabel = computed(() => {
  if (props.copyStatus === 'copied') {
    return $t('welcome.copiedLabel');
  }
  if (props.copyStatus === 'failed') {
    return $t('welcome.copyFailedLabel');
  }
  return $t('welcome.copyLabel');
});
</script>

<template>
  <div id="quickstart-cli" class="welcome-terminal-frame">
    <div
      class="relative flex flex-col gap-4 rounded-2xl border border-border/80 bg-card/95 p-5 backdrop-blur-md"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <div class="flex items-center gap-1.5">
            <span class="size-2.5 rounded-full bg-border"></span>
            <span class="size-2.5 rounded-full bg-border"></span>
            <span class="size-2.5 rounded-full bg-border"></span>
          </div>
          <span class="text-xs font-medium text-muted-foreground">
            {{ $t('welcome.terminalTitle') }}
          </span>
        </div>

        <Badge
          variant="outline"
          class="gap-1.5 rounded-full border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary"
        >
          <span class="size-1.5 rounded-full bg-primary"></span>
          <span>{{ $t('welcome.terminalCallout') }}</span>
        </Badge>
      </div>

      <Tabs v-model="activeTab" class="w-full">
        <div class="flex items-center justify-between gap-2">
          <TabsList class="grid w-full max-w-[230px] grid-cols-2">
            <TabsTrigger value="windows">
              {{ $t('welcome.tabWindows') }}
            </TabsTrigger>
            <TabsTrigger value="unix">
              {{ $t('welcome.tabUnix') }}
            </TabsTrigger>
          </TabsList>

          <Button
            size="sm"
            variant="secondary"
            :aria-label="$t('welcome.copyAria')"
            class="h-8 gap-1.5 px-3 text-xs font-medium"
            @click="emit('copy', activeCommand)"
          >
            <Check
              v-if="props.copyStatus === 'copied'"
              class="size-3.5 text-primary"
            />
            <AlertCircle
              v-else-if="props.copyStatus === 'failed'"
              class="size-3.5 text-destructive"
            />
            <Copy v-else class="size-3.5" />
            <span>{{ copyButtonLabel }}</span>
          </Button>
        </div>

        <TabsContent value="windows" class="mt-3">
          <div
            class="flex items-center gap-2 overflow-x-auto rounded-lg border border-border/70 bg-muted/50 px-3.5 py-3 font-mono text-xs leading-relaxed text-foreground"
          >
            <Terminal class="size-3.5 shrink-0 text-primary" />
            <code class="whitespace-nowrap">{{ props.commands.windows }}</code>
          </div>
        </TabsContent>

        <TabsContent value="unix" class="mt-3">
          <div
            class="flex items-center gap-2 overflow-x-auto rounded-lg border border-border/70 bg-muted/50 px-3.5 py-3 font-mono text-xs leading-relaxed text-foreground"
          >
            <Terminal class="size-3.5 shrink-0 text-primary" />
            <code class="whitespace-nowrap">{{ props.commands.unix }}</code>
          </div>
        </TabsContent>
      </Tabs>

      <div
        class="flex flex-col gap-2 rounded-lg border border-border/60 bg-muted/25 p-3.5 font-mono text-xs leading-relaxed"
      >
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <span class="text-foreground">$ opn web</span>
          <span class="text-[11px] text-muted-foreground">
            # {{ $t('welcome.termLine1') }}
          </span>
        </div>
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <span class="text-foreground">$ opn desk</span>
          <span class="text-[11px] text-muted-foreground">
            # {{ $t('welcome.termLine2') }}
          </span>
        </div>
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <span class="text-foreground">$ opn mcp</span>
          <span class="text-[11px] text-muted-foreground">
            # {{ $t('welcome.termLine3') }}
          </span>
        </div>
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <span class="text-foreground">$ opn browser launch work</span>
          <span class="text-[11px] text-muted-foreground">
            # {{ $t('welcome.termLine4') }}
          </span>
        </div>
      </div>

      <p class="text-xs text-muted-foreground">
        {{ $t('welcome.termFootnote') }}
      </p>
    </div>
  </div>
</template>
