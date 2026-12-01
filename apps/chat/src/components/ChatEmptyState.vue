<script setup lang="ts">
import { computed } from 'vue';

import {
  Badge,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Suggestion,
  Suggestions,
} from '@operon-core/shadcn-ui';

import {
  Activity,
  Bot,
  FlaskConical,
  Play,
  ShieldCheck,
  Terminal,
  Zap,
} from '@lucide/vue';

import { $t } from '../locales';

const props = defineProps<{
  daemonHealthy: boolean;
  daemonChecking: boolean;
  workspaceName: string;
}>();

const emit = defineEmits<{
  select: [prompt: string];
}>();

const quickPrompts = computed(() => [
  {
    icon: Activity,
    label: $t('chat.quickDaemon'),
    prompt: '/daemon',
  },
  {
    icon: Zap,
    label: $t('chat.quickBrowsers'),
    prompt: '/browsers',
  },
  {
    icon: FlaskConical,
    label: $t('chat.quickTasks'),
    prompt: '/tasks',
  },
  {
    icon: Play,
    label: $t('chat.quickCi'),
    prompt: '/ci',
  },
  {
    icon: Bot,
    label: $t('chat.quickSubagent'),
    prompt: '/subagent',
  },
  {
    icon: ShieldCheck,
    label: $t('chat.quickStopBrowsers'),
    prompt: '/stop-browsers',
  },
]);
</script>

<template>
  <div class="flex size-full flex-col items-center justify-center p-4 sm:p-8">
    <Empty class="max-w-2xl border-none bg-transparent py-6">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Terminal />
        </EmptyMedia>
        <div class="flex items-center justify-center gap-2 pb-1">
          <Badge variant="outline" class="gap-1.5 rounded-full">
            <span
              class="size-1.5 rounded-full"
              :class="
                daemonChecking
                  ? 'bg-muted-foreground animate-pulse'
                  : daemonHealthy
                    ? 'bg-success'
                    : 'bg-warning'
              "
            ></span>
            <span>
              {{
                daemonChecking
                  ? $t('chat.daemonChecking')
                  : daemonHealthy
                    ? $t('chat.daemonOnline')
                    : $t('chat.daemonOffline')
              }}
            </span>
          </Badge>
          <Badge variant="secondary" class="rounded-full">
            {{ props.workspaceName }}
          </Badge>
        </div>
        <EmptyTitle class="text-xl tracking-tight sm:text-2xl">
          {{ $t('chat.heroTitle') }}
        </EmptyTitle>
        <EmptyDescription class="max-w-lg text-sm">
          {{ $t('chat.heroSubtitle') }}
        </EmptyDescription>
      </EmptyHeader>

      <EmptyContent class="w-full max-w-xl pt-2">
        <Suggestions class="justify-center">
          <Suggestion
            v-for="item in quickPrompts"
            :key="item.prompt"
            :suggestion="item.prompt"
            @click="emit('select', item.prompt)"
          >
            <component :is="item.icon" data-icon="inline-start" />
            <span>{{ item.label }}</span>
          </Suggestion>
        </Suggestions>
      </EmptyContent>
    </Empty>
  </div>
</template>
